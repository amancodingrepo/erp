import { describe, expect, it } from "vitest";
import { GET as orgsGet, POST as orgsPost } from "@/app/api/v1/orgs/route";
import { PATCH as orgPatch } from "@/app/api/v1/orgs/[id]/route";
import { PUT as billingPut } from "@/app/api/v1/orgs/[id]/billing/route";
import { POST as campusPost } from "@/app/api/v1/orgs/[id]/campuses/route";
import { GET as meGet } from "@/app/api/v1/auth/me/route";
import { prisma } from "@/lib/db";
import { login, req, json } from "./acceptance/helpers";
import { godToken } from "./platform-god";

const billing = {
  ratePerStudent: 50,
  cycle: "yearly",
  renewsOn: "2027-03-14",
  payment: "none",
  advanceAmount: 0,
};

type Row = {
  id: string;
  billing: unknown;
  campuses: Array<{ id: string; userCount: number }>;
};

function context(id: string) {
  return { params: Promise.resolve({ id }) };
}

async function listed(token: string, id: string) {
  const list = await json(await orgsGet(req("GET", "/api/v1/orgs", token)));
  return (list.body.data as Row[]).find((org) => org.id === id);
}

describe("organisation billing and pause", () => {
  it("saves billing, copies it to new campuses, and enforces a pause", async () => {
    const token = await godToken();
    const code = `B${Date.now().toString(36).slice(-6).toUpperCase()}`;

    const bad = await json(
      await orgsPost(
        req("POST", "/api/v1/orgs", token, {
          name: `Org ${code}`,
          code,
          billing: { ...billing, renewsOn: "2027-02-30" },
        }),
      ),
    );
    expect(bad.status).toBe(422);
    expect(await prisma.organization.findFirst({ where: { code } })).toBeNull();

    const created = await json(
      await orgsPost(req("POST", "/api/v1/orgs", token, { name: `Org ${code}`, code, billing })),
    );
    expect(created.status).toBe(201);
    const orgId = created.body.id as string;
    const first = await listed(token, orgId);
    expect(first?.billing).toEqual(billing);
    expect(first?.campuses[0]?.userCount).toBeGreaterThanOrEqual(1);

    const next = { ...billing, payment: "advance", advanceAmount: 1000 };
    const saved = await json(
      await billingPut(req("PUT", `/api/v1/orgs/${orgId}/billing`, token, next), context(orgId)),
    );
    expect(saved.status).toBe(200);
    expect((await listed(token, orgId))?.billing).toEqual(next);

    const added = await json(
      await campusPost(
        req("POST", `/api/v1/orgs/${orgId}/campuses`, token, { name: "Second", code: `${code}2`, board: "cbse" }),
        context(orgId),
      ),
    );
    expect(added.status).toBe(201);
    const campusRows = await prisma.setting.findMany({
      where: { key: "org.billing", campus: { orgId } },
      select: { value: true },
    });
    expect(campusRows).toHaveLength(2);
    expect(campusRows.every((row) => (row.value as { advanceAmount?: number }).advanceAmount === 1000)).toBe(true);

    const password = String(created.body.principalPassword);
    const principal = await login("principal", "staff", password, code);
    expect(principal.status).toBe(200);
    const denied = await billingPut(
      req("PUT", `/api/v1/orgs/${orgId}/billing`, principal.token!, billing),
      context(orgId),
    );
    expect(denied.status).toBe(403);

    const paused = await orgPatch(
      req("PATCH", `/api/v1/orgs/${orgId}`, token, { isActive: false }),
      context(orgId),
    );
    expect(paused.status).toBe(200);
    const session = await json(await meGet(req("GET", "/api/v1/auth/me", principal.token!)));
    expect(session.status).toBe(403);
    expect(String(session.body.message)).toContain("paused");
    expect((await login("principal", "staff", password, code)).status).toBe(403);
    expect((await orgsGet(req("GET", "/api/v1/orgs", token))).status).toBe(200);

    const resumed = await orgPatch(
      req("PATCH", `/api/v1/orgs/${orgId}`, token, { isActive: true }),
      context(orgId),
    );
    expect(resumed.status).toBe(200);
    expect((await meGet(req("GET", "/api/v1/auth/me", principal.token!))).status).toBe(200);
    expect((await login("principal", "staff", password, code)).status).toBe(200);

    const main = await prisma.campus.findFirstOrThrow({ where: { code: "MAIN" } });
    const refused = await orgPatch(
      req("PATCH", `/api/v1/orgs/${main.orgId}`, token, { isActive: false }),
      context(main.orgId),
    );
    expect(refused.status).toBe(409);
    expect((await prisma.campus.findUniqueOrThrow({ where: { id: main.id } })).isActive).toBe(true);
  }, 120000);
});
