import { z } from "zod";
import { fail, ok, readJson } from "@/lib/http";
import { principalFromRequest } from "@/lib/principal";
import { geofenceConfigured } from "@/lib/services/attendance-geofence";
import { checkInWithGeofence, readCampusGeofence } from "@/lib/services/attendance-geofence-store";

const pointSchema = z.object({
  latitude: z.number().gte(-90).lte(90),
  longitude: z.number().gte(-180).lte(180),
});

export async function GET(request: Request) {
  try {
    const user = await principalFromRequest(request);
    const fence = await readCampusGeofence(user.campusId);
    return ok({
      enabled: fence.enabled,
      configured: geofenceConfigured(fence),
      radiusMeters: fence.radiusMeters,
    });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await principalFromRequest(request);
    const point = pointSchema.parse(await readJson(request));
    return ok(await checkInWithGeofence(user, point));
  } catch (error) {
    return fail(error);
  }
}
