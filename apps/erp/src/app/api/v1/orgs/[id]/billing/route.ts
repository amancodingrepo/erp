import { requestIp, writeAudit } from "@/lib/audit";
import { fail, ok, readJson } from "@/lib/http";
import { requireApiPermission } from "@/lib/principal";
import { assertPlatformAdmin } from "@/lib/services/tenants";
import { requireOrgBilling } from "@/lib/services/org-billing";
import { saveOrgBilling } from "@/lib/services/org-billing-store";

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireApiPermission(request, "tenants", "campus", "edit");
    assertPlatformAdmin(user);
    const { id } = await context.params;
    const billing = requireOrgBilling(await readJson(request));
    const saved = await saveOrgBilling(id, billing);
    await writeAudit({
      userId: user.id,
      campusId: user.campusId,
      action: "update",
      entity: "org-billing",
      entityId: id,
      after: saved,
      ip: requestIp(request),
    });
    return ok(saved);
  } catch (error) {
    return fail(error);
  }
}
