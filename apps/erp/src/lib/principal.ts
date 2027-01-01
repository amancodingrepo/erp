import { ActorType } from "@prisma/client";
import { prisma } from "./db";
import { forbidden, HttpError, unauthenticated } from "./errors";
import type { AuthPrincipal } from "./permissions";
import { verifyAuthToken } from "./auth-token";
import {
  hashPassword,
  passwordNeedsRehash,
  verifyPassword,
} from "./password";
import { assertCsrf } from "./csrf";
import { assertOrgModule, orgModuleForPath, requestAsksForFeeModule } from "./org-modules";
import { clearTenant } from "./tenant-context";
import { bindRequestTenant } from "./tenant-request";

const PORTAL_ACTOR: Record<string, ActorType> = {
  staff: ActorType.STAFF,
  student: ActorType.STUDENT,
  parent: ActorType.GUARDIAN,
};

export async function loadPrincipal(
  userId: string,
  activeCampusId?: string,
): Promise<AuthPrincipal> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      campus: true,
      student: true,
      guardian: { include: { links: true } },
      roles: {
        include: {
          role: {
            include: { grants: { include: { permission: true } } },
          },
        },
      },
    },
  });
  if (!user || !user.isActive) {
    throw unauthenticated();
  }
  const roles = user.roles.map((r) => r.role.name);
  // A paused school: every request and sign-in stops here. The platform admin still gets in.
  if (user.campus.isActive === false && !roles.includes("PlatformAdmin")) {
    throw forbidden("This school's service is paused. Contact School World to resume it.");
  }
  const permissions = [
    ...new Set(
      user.roles.flatMap((r) =>
        r.role.grants.map(
          (g) =>
            `${g.permission.module}.${g.permission.feature}.${g.permission.action}`,
        ),
      ),
    ),
  ];
  let campusId = user.campusId;
  if (
    roles.includes("PlatformAdmin") &&
    activeCampusId &&
    activeCampusId !== user.campusId
  ) {
    const target = await prisma.campus.findUnique({
      where: { id: activeCampusId },
      select: { id: true },
    });
    if (target) campusId = target.id;
  }
  return {
    id: user.id,
    campusId,
    actorType: user.actorType,
    roles,
    permissions,
    studentId: user.student?.id ?? null,
    guardianId: user.guardian?.id ?? null,
    childIds: user.guardian?.links.map((link) => link.studentId) ?? [],
  };
}

export async function findPortalUser(input: {
  username: string;
  portal: string;
  campusCode?: string | null;
}) {
  const actorType = PORTAL_ACTOR[input.portal];
  if (!actorType) return null;
  const { DEFAULT_CAMPUS_CODE, normalizeCampusCode } = await import(
    "./services/tenants"
  );
  let campusCode = DEFAULT_CAMPUS_CODE;
  try {
    if (input.campusCode?.trim()) {
      campusCode = normalizeCampusCode(input.campusCode);
    }
  } catch {
    return null;
  }
  const campus = await prisma.campus.findFirst({
    where: { code: campusCode },
  });
  if (!campus) return null;
  const archived = await prisma.setting.findUnique({
    where: { campusId_key: { campusId: campus.id, key: "org.archived" } },
    select: { value: true },
  });
  const campusArchived = Boolean(
    archived?.value &&
    typeof archived.value === "object" &&
    !Array.isArray(archived.value) &&
    (archived.value as { archived?: boolean }).archived === true,
  );
  const username = { equals: input.username, mode: "insensitive" as const };
  let user = await prisma.user.findFirst({
    where: { username, actorType, campusId: campus.id },
  });
  if (!user) {
    user = await prisma.user.findFirst({
      where: {
        username,
        actorType,
        isActive: true,
        roles: { some: { role: { name: "PlatformAdmin" } } },
        campus: { orgId: campus.orgId },
      },
    });
  }
  if (!user || !user.isActive) return null;
  if (campusArchived) {
    const god = await prisma.userRole.findFirst({
      where: { userId: user.id, role: { name: "PlatformAdmin" } },
      select: { userId: true },
    });
    if (!god) return null;
  }
  return {
    id: user.id,
    username: user.username,
    campusId: campus.id,
    passwordHash: user.passwordHash,
  };
}

export async function authenticateCredentials(input: {
  username: string;
  password: string;
  portal: string;
  campusCode?: string | null;
}): Promise<AuthPrincipal> {
  clearTenant();
  const found = await findPortalUser(input);
  if (!found) throw unauthenticated();
  const matches = await verifyPassword(input.password, found.passwordHash);
  if (!matches) {
    throw unauthenticated();
  }
  await prisma.user.update({
    where: { id: found.id },
    data: {
      lastLoginAt: new Date(),
      ...(passwordNeedsRehash(found.passwordHash)
        ? { passwordHash: await hashPassword(input.password) }
        : {}),
    },
  });
  return loadPrincipal(found.id, found.campusId);
}

function settingIsArchived(value: unknown) {
  return Boolean(
    value &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      (value as { archived?: boolean }).archived === true,
  );
}

/**
 * School World sign-in sends a username and password and no campus.
 * The same username exists on every new school, so the password decides which campus.
 */
export async function authenticateAnyCampus(input: {
  username: string;
  password: string;
  portal: string;
}): Promise<AuthPrincipal> {
  clearTenant();
  const actorType = PORTAL_ACTOR[input.portal];
  if (!actorType) throw unauthenticated();
  const username = input.username.trim();
  const candidates = await prisma.user.findMany({
    where: {
      actorType,
      isActive: true,
      username: { equals: username, mode: "insensitive" },
    },
    select: {
      id: true,
      campusId: true,
      passwordHash: true,
      roles: { select: { role: { select: { name: true } } } },
    },
  });
  const archivedRows = candidates.length
    ? await prisma.setting.findMany({
        where: {
          campusId: { in: candidates.map((row) => row.campusId) },
          key: "org.archived",
        },
        select: { campusId: true, value: true },
      })
    : [];
  const archived = new Set(
    archivedRows.filter((row) => settingIsArchived(row.value)).map((row) => row.campusId),
  );
  const matches: typeof candidates = [];
  for (const candidate of candidates) {
    const god = candidate.roles.some((row) => row.role.name === "PlatformAdmin");
    if (archived.has(candidate.campusId) && !god) continue;
    if (await verifyPassword(input.password, candidate.passwordHash)) matches.push(candidate);
  }
  if (matches.length > 1) {
    throw new HttpError(
      401,
      "ambiguous_login",
      "This username and password match more than one school. Open that school with Support.",
    );
  }
  const found = matches[0];
  if (!found) throw unauthenticated();
  await prisma.user.update({
    where: { id: found.id },
    data: {
      lastLoginAt: new Date(),
      ...(passwordNeedsRehash(found.passwordHash)
        ? { passwordHash: await hashPassword(input.password) }
        : {}),
    },
  });
  return loadPrincipal(found.id, found.campusId);
}

export async function principalFromRequest(
  request: Request,
): Promise<AuthPrincipal> {
  assertCsrf(request);
  const header = request.headers.get("authorization");
  const bearer = header?.startsWith("Bearer ") ? header.slice(7) : null;
  const cookie = request.headers
    .get("cookie")
    ?.split(";")
    .map((p) => p.trim())
    .find((p) => p.startsWith("erp_token="))
    ?.slice("erp_token=".length);
  const token = bearer ?? cookie;
  if (!token) throw unauthenticated();
  const parsed = await verifyAuthToken(decodeURIComponent(token));
  if (!parsed) throw unauthenticated();
  if (parsed.supportUntil && Date.now() > parsed.supportUntil) throw unauthenticated();
  clearTenant();
  const user = await loadPrincipal(parsed.id, parsed.campusId);
  user.issuedAt = parsed.issuedAt;
  user.supportUntil = parsed.supportUntil ?? null;
  const epoch = await sessionEpochSeconds(user.id);
  if (epoch != null && parsed.issuedAt != null && parsed.issuedAt < epoch) throw unauthenticated();
  await bindRequestTenant(user, request);
  const pathModule = orgModuleForPath(request.url);
  if (pathModule) await assertOrgModule(user, pathModule);
  else if (requestAsksForFeeModule(request.url)) await assertOrgModule(user, "fees");
  return user;
}

export async function requireApiPermission(
  request: Request,
  module: string,
  feature: string,
  action: string,
) {
  const user = await principalFromRequest(request);
  const { requirePermission } = await import("./permissions");
  requirePermission(user, module, feature, action);
  await assertOrgModule(user, orgModuleForPath(request.url) ?? module);
  await assertCampusWritable(user, action);
  return user;
}

export function sessionEpochKey(userId: string) {
  return `auth.sessionEpoch.${userId}`;
}

export async function bumpSessionEpoch(userId: string, campusId: string) {
  const at = new Date().toISOString();
  await prisma.setting.upsert({
    where: { campusId_key: { campusId, key: sessionEpochKey(userId) } },
    update: { value: { at } },
    create: { campusId, key: sessionEpochKey(userId), value: { at } },
  });
  return at;
}

export async function sessionEpochSeconds(userId: string) {
  const row = await prisma.setting.findFirst({
    where: { key: sessionEpochKey(userId) },
    select: { value: true },
  });
  const at = row?.value && typeof row.value === "object" && !Array.isArray(row.value)
    ? (row.value as { at?: unknown }).at
    : null;
  if (typeof at !== "string") return null;
  const ms = Date.parse(at);
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : null;
}

export async function assertCampusWritable(user: AuthPrincipal, action: string) {
  if (user.roles.includes("PlatformAdmin")) return;
  if (action === "view" || action === "export") return;
  const row = await prisma.setting.findUnique({
    where: { campusId_key: { campusId: user.campusId, key: "campus.maintenance" } },
    select: { value: true },
  });
  const readOnly = Boolean(
    row?.value &&
    typeof row.value === "object" &&
    !Array.isArray(row.value) &&
    (row.value as { readOnly?: boolean }).readOnly === true,
  );
  if (readOnly) throw forbidden("this school is in maintenance");
}

export function assertStaff(user: AuthPrincipal) {
  if (user.actorType !== ActorType.STAFF) {
    throw forbidden("staff only");
  }
}

/** Never trust a client-supplied studentId for students/parents. */
export function assertCanAccessStudent(user: AuthPrincipal, studentId: string) {
  if (user.actorType === ActorType.STAFF) return;
  if (user.actorType === ActorType.STUDENT) {
    if (!user.studentId || user.studentId !== studentId) {
      throw forbidden("forbidden");
    }
    return;
  }
  if (user.actorType === ActorType.GUARDIAN) {
    if (!user.childIds?.includes(studentId)) {
      throw forbidden("forbidden");
    }
    return;
  }
  throw forbidden("forbidden");
}

export function visibleStudentIds(user: AuthPrincipal): string[] | null {
  if (user.actorType === ActorType.STAFF) return null;
  if (user.actorType === ActorType.STUDENT) {
    return user.studentId ? [user.studentId] : [];
  }
  if (user.actorType === ActorType.GUARDIAN) return user.childIds ?? [];
  return [];
}
