import { AUTH_COOKIE, schoolWorldCookieOptions } from "@/lib/auth-cookie";
import { Prisma } from "@prisma/client";
import { signAuthToken } from "@/lib/auth-token";
import { campusSummary } from "@/lib/campus";
import { fail, ok, readJson } from "@/lib/http";
import { authenticateAnyCampus, authenticateCredentials } from "@/lib/principal";
import { prisma } from "@/lib/db";
import { schoolWorldUser } from "@/lib/school-world-shape";
import { schoolModulesForCampus } from "@/lib/org-modules";
import { schoolBranding } from "@/lib/school-branding";
import { HttpError } from "@/lib/errors";

const portals = ["staff", "student", "parent"] as const;
const databaseErrorCodes = new Set(["P1000", "P1001", "P1002", "P1003", "P1008", "P1017", "P2024"]);

function isDatabaseFailure(error: unknown) {
  if (error instanceof Prisma.PrismaClientInitializationError) return true;
  if (error instanceof Prisma.PrismaClientRustPanicError) return true;
  if (error instanceof Prisma.PrismaClientKnownRequestError && databaseErrorCodes.has(error.code)) return true;
  return false;
}

export async function POST(request: Request) {
  try {
    const body = await readJson<{ email?: string; username?: string; password?: string }>(request);
    const username = String(body.username || body.email || "").trim();
    const password = String(body.password || "");
    if (!username || !password) {
      throw new HttpError(401, "unauthenticated", "Username or password is incorrect.");
    }
    let principal = null;
    const tryPortal = async (
      portal: (typeof portals)[number],
      acrossCampuses: boolean,
    ) => {
      try {
        principal = acrossCampuses
          ? await authenticateAnyCampus({ username, password, portal })
          : await authenticateCredentials({ username, password, portal });
        return true;
      } catch (error) {
        if (error instanceof HttpError && error.code === "ambiguous_login") throw error;
        if (error instanceof HttpError && error.status === 401) {
          principal = null;
          return false;
        }
        throw error;
      }
    };
    // A campus code is not on this form. Try the MAIN campus first, then every school.
    for (const portal of portals) {
      if (await tryPortal(portal, false)) break;
    }
    if (!principal) {
      for (const portal of portals) {
        if (await tryPortal(portal, true)) break;
      }
    }
    if (!principal) {
      throw new HttpError(401, "unauthenticated", "Username or password is incorrect.");
    }
    const [account, campus] = await Promise.all([
      prisma.user.findUniqueOrThrow({ where: { id: principal.id } }),
      campusSummary(principal.campusId),
    ]);
    const token = await signAuthToken(principal);
    const response = ok({
      user: schoolWorldUser(principal, account, campus, await schoolBranding(principal.campusId), await schoolModulesForCampus(principal.campusId)),
    });
    // Same options as the ERP sign-in: Secure once AUTH_URL is https, so the session never rides plain HTTP.
    response.cookies.set(AUTH_COOKIE, token, schoolWorldCookieOptions());
    return response;
  } catch (error) {
    if (isDatabaseFailure(error)) {
      console.error(error);
      return fail(new HttpError(503, "unavailable", "The school database is not reachable."));
    }
    return fail(error);
  }
}
