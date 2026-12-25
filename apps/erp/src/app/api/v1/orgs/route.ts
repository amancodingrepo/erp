import { requestIp, writeAudit } from "@/lib/audit";
import { created, fail, ok, readJson } from "@/lib/http";
import { requireApiPermission } from "@/lib/principal";
import { requireInstituteBoard } from "@/lib/reports/institute-board";
import { requireOrgBilling } from "@/lib/services/org-billing";
import {
  assertPlatformAdmin,
  createOrg,
  listOrgs,
  parseOrgCreate,
} from "@/lib/services/tenants";

export async function GET(request: Request) {
  try {
    const user = await requireApiPermission(request, "tenants", "campus", "view");
    assertPlatformAdmin(user);
    const includeArchived = new URL(request.url).searchParams.get("includeArchived") === "1";
    const { orgs, provisionedPrincipals } = await listOrgs({ includeArchived });
    return ok({ data: orgs, provisionedPrincipals });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireApiPermission(
      request,
      "tenants",
      "campus",
      "create",
    );
    assertPlatformAdmin(user);
    const raw = await readJson(request);
    const body = parseOrgCreate(raw);
    const record = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
    const billing = record.billing != null ? requireOrgBilling(record.billing) : undefined;
    const org = await createOrg({
      ...body,
      ...(billing ? { billing } : {}),
      ...(record.board ? { board: requireInstituteBoard(record) } : {}),
    });
    await writeAudit({
      userId: user.id,
      campusId: user.campusId,
      action: "create",
      entity: "org",
      entityId: org.id,
      after: {
        id: org.id,
        name: org.name,
        code: org.code,
        campusId: org.campus.id,
        academicYear: org.campus.academicYear,
        principalUsername: org.principalUsername,
        ...(billing ? { billing } : {}),
      },
      ip: requestIp(request),
    });
    return created(org);
  } catch (error) {
    return fail(error);
  }
}
