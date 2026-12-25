import { z } from "zod";
import { requestIp, writeAudit } from "@/lib/audit";
import { fail, ok, readJson } from "@/lib/http";
import { requireApiPermission } from "@/lib/principal";
import { assertPlatformAdmin } from "@/lib/services/tenants";
import { setInstituteGeofenceEnabled } from "@/lib/services/attendance-geofence-store";

const bodySchema = z.object({ enabled: z.boolean() });

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireApiPermission(request, "tenants", "campus", "edit");
    assertPlatformAdmin(user);
    const { id } = await context.params;
    const body = bodySchema.parse(await readJson(request));
    const saved = await setInstituteGeofenceEnabled(id, body.enabled);
    await writeAudit({
      userId: user.id,
      campusId: user.campusId,
      action: "update",
      entity: "attendance-geofence",
      entityId: id,
      after: saved,
      ip: requestIp(request),
    });
    return ok(saved);
  } catch (error) {
    return fail(error);
  }
}
