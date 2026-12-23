import { z } from "zod";
import { created, fail, readJson } from "@/lib/http";
import { validationError } from "@/lib/errors";
import { recordTrackerPing } from "@/lib/services/hr-transport";

/**
 * Called by a bus tracker or a driver phone. Staff GPS posts stay on /api/v1/transport/pings.
 * The parent Bus screen reads the points through /api/v1/portal/transport.
 * The user asked for live bus position and ETA.
 */

const bodySchema = z.object({
  campusCode: z.string().min(1),
  trackerId: z.string().min(1),
  lat: z.number(),
  lng: z.number(),
  tripId: z.string().optional(),
  token: z.string().optional(),
});

export async function POST(request: Request) {
  try {
    const body = bodySchema.parse(await readJson(request));
    const token = request.headers.get("x-tracker-token") || body.token || "";
    if (!token) throw validationError({ token: "required" });
    return created(
      await recordTrackerPing({
        campusCode: body.campusCode,
        trackerId: body.trackerId,
        token,
        lat: body.lat,
        lng: body.lng,
        tripId: body.tripId,
      }),
    );
  } catch (error) {
    return fail(error);
  }
}
