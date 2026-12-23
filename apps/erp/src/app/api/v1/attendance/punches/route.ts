import { z } from "zod";
import { fail, ok, readJson } from "@/lib/http";
import { validationError } from "@/lib/errors";
import { recordAttendancePunch } from "@/lib/services/campus-attendance-device";
import { resolvePunchIdentity } from "@/lib/services/campus-attendance-punch";

/**
 * Fingerprint, card, and face terminals call this. The staff day grid does not.
 * The terminal identifies the person. This route only matches the enrolled person code.
 * The token is the one saved by PUT /api/v1/attendance/device.
 */

const bodySchema = z.object({
  campusCode: z.string().min(1),
  biometricId: z.string().max(80).optional(),
  faceId: z.string().max(80).optional(),
  personId: z.string().max(80).optional(),
  channel: z.enum(["fingerprint", "face", "card"]).optional(),
  at: z.string().optional(),
  token: z.string().optional(),
});

export async function POST(request: Request) {
  try {
    const body = bodySchema.parse(await readJson(request));
    const token = request.headers.get("x-device-token") || body.token || "";
    if (!token) throw validationError({ token: "required" });
    const identity = resolvePunchIdentity(body);
    if (!identity.code) throw validationError({ biometricId: "required" });
    if (identity.code.length > 80) throw validationError({ biometricId: "too long" });
    return ok(
      await recordAttendancePunch({
        campusCode: body.campusCode,
        token,
        biometricId: identity.code,
        channel: identity.channel,
        at: body.at,
      }),
    );
  } catch (error) {
    return fail(error);
  }
}
