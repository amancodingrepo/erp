import { z } from "zod";
import { requestIp, writeAudit } from "@/lib/audit";
import { fail, ok, readJson } from "@/lib/http";
import { requireApiPermission } from "@/lib/principal";
import { DEFAULT_GEOFENCE_RADIUS_METERS } from "@/lib/services/attendance-geofence";
import { setCampusGeofencePoint } from "@/lib/services/attendance-geofence-store";
import { assertPlatformAdmin } from "@/lib/services/tenants";

const bodySchema = z.object({
  latitude: z.number().gte(-90).lte(90),
  longitude: z.number().gte(-180).lte(180),
  radiusMeters: z.number().int().gte(10).lte(20000).default(DEFAULT_GEOFENCE_RADIUS_METERS),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; campusId: string }> },
) {
  try {
    const user = await requireApiPermission(request, "tenants", "campus", "edit");
    assertPlatformAdmin(user);
    const { id, campusId } = await context.params;
    const body = bodySchema.parse(await readJson(request));
    const saved = await setCampusGeofencePoint(id, campusId, body);
    await writeAudit({
      userId: user.id,
      campusId,
      action: "update",
      entity: "attendance-geofence",
      entityId: campusId,
      after: saved,
      ip: requestIp(request),
    });
    return ok(saved);
  } catch (error) {
    return fail(error);
  }
}
