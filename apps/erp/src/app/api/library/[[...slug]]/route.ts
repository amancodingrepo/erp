import { Pool, type PoolClient } from "pg";
import { prisma } from "@/lib/db";
import { libraryConnectionString } from "@/lib/library-pool";
import { HttpError } from "@/lib/errors";
import { requireCampusUser } from "@/lib/school-world-bridge";
import { schoolWorldRole } from "@/lib/school-world-shape";
import { registerLibraryRoutes } from "@/lib/library-engine/libraryRoutes.js";

export const dynamic = "force-dynamic";

type LibraryUser = {
  id: string;
  role: string;
  name: string;
  email: string;
  person_id: string;
};

type FakeReq = {
  raw: Request;
  method: string;
  url: string;
  params: Record<string, string>;
  query: Record<string, string>;
  body: unknown;
  campusId?: string;
  user?: LibraryUser;
  platformUser?: { role: string };
  roleAccess?: { allowAll: boolean; library: Record<string, boolean> };
  get(name: string): string | null;
};

type FakeRes = {
  statusCode: number;
  headers: Record<string, string>;
  jsonBody?: unknown;
  sent?: string;
  status(code: number): FakeRes;
  set(key: string | Record<string, string>, value?: string): FakeRes;
  type(value: string): FakeRes;
  attachment(name: string): FakeRes;
  json(data: unknown): FakeRes;
  send(data: unknown): FakeRes;
};

type Handler = (req: FakeReq, res: FakeRes, next: (err?: unknown) => void) => unknown;
type Route = { method: string; path: string; handlers: Handler[] };

let pool: Pool | null = null;
let routes: Route[] | null = null;

function getPool() {
  const url = process.env.DATABASE_URL;
  if (!url) throw Object.assign(new Error("DATABASE_URL is not configured."), { status: 500 });
  if (!pool) pool = new Pool({ connectionString: libraryConnectionString(url), max: 2 });
  return pool;
}

function roleAccessFor(role: string, isSuper: boolean) {
  if (isSuper || role === "school_admin" || role === "principal") {
    return { allowAll: true, library: { view: true, create: true, edit: true, delete: true } };
  }
  if (role === "teacher" || role === "staff" || role === "transport_admin") {
    return { allowAll: false, library: { view: true, create: true, edit: true, delete: false } };
  }
  return { allowAll: false, library: { view: false, create: false, edit: false, delete: false } };
}

function fail(status: number, message: string) {
  return Object.assign(new Error(message), { status });
}

async function authenticate(req: FakeReq, _res: FakeRes, next: (err?: unknown) => void) {
  try {
    const principal = await requireCampusUser(req.raw);
    if (!principal.campusId) return next(fail(403, "Campus is required."));
    const account = await prisma.user.findUnique({
      where: { id: principal.id },
      select: { firstName: true, lastName: true, username: true, email: true },
    });
    const role = schoolWorldRole(principal);
    const isSuper = principal.roles.includes("SuperAdmin") || principal.roles.includes("PlatformAdmin");
    const name = [account?.firstName, account?.lastName].filter(Boolean).join(" ").trim() || account?.username || account?.email || principal.id;
    req.user = { id: principal.id, role, name, email: account?.email || account?.username || "", person_id: principal.id };
    req.campusId = principal.campusId;
    req.platformUser = isSuper ? { role: "super_admin" } : undefined;
    req.roleAccess = roleAccessFor(role, isSuper);
    return next();
  } catch (error) {
    if (error instanceof HttpError) return next(fail(error.status, error.message));
    return next(fail(401, "Sign in required."));
  }
}

function requireRole(...roles: string[]) {
  return (req: FakeReq, _res: FakeRes, next: (err?: unknown) => void) => {
    const role = req.user?.role || "";
    if (roles.includes(role)) return next();
    if (role === "student" || role === "parent") return next(fail(403, "Use the authenticated Student OPAC for borrower access."));
    return next(fail(403, "Library access requires a campus staff account."));
  };
}

function registeredRoutes() {
  if (routes) return routes;
  const list: Route[] = [];
  const app = {
    get(path: string, ...handlers: Handler[]) { list.push({ method: "GET", path, handlers }); },
    post(path: string, ...handlers: Handler[]) { list.push({ method: "POST", path, handlers }); },
  };
  registerLibraryRoutes(app, {
    db: { connect: () => getPool().connect() as Promise<PoolClient> },
    authenticate,
    requireRole,
    getSchoolIdForRequest: async (req: FakeReq) => {
      if (!req.campusId) throw fail(403, "Campus is required.");
      return req.campusId;
    },
  });
  routes = list;
  return list;
}

function matchPath(pattern: string, pathname: string) {
  const left = pattern.split("/").filter(Boolean);
  const right = pathname.split("/").filter(Boolean);
  if (left.length !== right.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < left.length; i += 1) {
    if (left[i].startsWith(":")) params[left[i].slice(1)] = decodeURIComponent(right[i]);
    else if (left[i] !== right[i]) return null;
  }
  return params;
}

function runHandlers(handlers: Handler[], req: FakeReq, res: FakeRes) {
  return new Promise<void>((resolve, reject) => {
    let index = 0;
    let settled = false;
    const finish = (error?: unknown) => {
      if (settled) return;
      settled = true;
      if (error) reject(error);
      else resolve();
    };
    const next = (error?: unknown) => {
      if (error) return finish(error);
      const handler = handlers[index];
      index += 1;
      if (!handler) return finish();
      let continued = false;
      const wrapped = (err?: unknown) => {
        continued = true;
        next(err);
      };
      try {
        const result = handler(req, res, wrapped);
        if (result && typeof (result as Promise<unknown>).then === "function") {
          (result as Promise<unknown>).then(() => { if (!continued) finish(); }, finish);
        } else if (!continued) finish();
      } catch (error) {
        finish(error);
      }
    };
    next();
  });
}

function errorResponse(error: unknown) {
  const status = error && typeof error === "object" && typeof (error as { status?: unknown }).status === "number"
    ? (error as { status: number }).status
    : 500;
  const message = error instanceof Error && error.message ? error.message : "Library request failed.";
  if (status >= 500) {
    console.error(error);
    return Response.json({ error: "internal_error", message: status === 500 ? "Library request failed." : message }, { status });
  }
  const code = status === 401 ? "unauthenticated" : status === 403 ? "forbidden" : status === 404 ? "not_found" : status === 409 ? "conflict" : "validation_error";
  return Response.json({ error: code, message }, { status });
}

async function dispatch(request: Request) {
  try {
    const url = new URL(request.url);
    const route = registeredRoutes().find((item) => item.method === request.method && matchPath(item.path, url.pathname));
    if (!route) return Response.json({ error: "not_found", message: "Library route was not found." }, { status: 404 });
    let body: unknown = {};
    if (request.method !== "GET" && request.method !== "HEAD") {
      const type = request.headers.get("content-type") || "";
      if (type.includes("application/json")) body = await request.json().catch(() => ({}));
    }
    const req: FakeReq = {
      raw: request,
      method: request.method,
      url: url.pathname + url.search,
      params: matchPath(route.path, url.pathname) || {},
      query: Object.fromEntries(url.searchParams.entries()),
      body,
      get(name: string) { return request.headers.get(name); },
    };
    const res: FakeRes = {
      statusCode: 200,
      headers: {},
      status(code) { this.statusCode = code; return this; },
      set(key, value) {
        if (typeof key === "object") Object.assign(this.headers, key);
        else if (value !== undefined) this.headers[key] = value;
        return this;
      },
      type(value) { this.headers["Content-Type"] = value; return this; },
      attachment(name) { this.headers["Content-Disposition"] = `attachment; filename="${name}"`; return this; },
      json(data) { this.jsonBody = data; return this; },
      send(data) { this.sent = typeof data === "string" ? data : JSON.stringify(data); return this; },
    };
    await runHandlers(route.handlers, req, res);
    const headers = new Headers(res.headers);
    if (res.jsonBody !== undefined) return Response.json(res.jsonBody, { status: res.statusCode, headers });
    return new Response(res.sent ?? "", { status: res.statusCode, headers });
  } catch (error) {
    return errorResponse(error);
  }
}

export const GET = dispatch;
export const POST = dispatch;
