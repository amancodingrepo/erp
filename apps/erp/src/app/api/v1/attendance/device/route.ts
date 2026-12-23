import { z } from "zod";
import { fail, ok, readJson } from "@/lib/http";
import { requireApiPermission } from "@/lib/principal";
import {
  readAttendanceDevice,
  saveAttendanceDeviceToken,
} from "@/lib/services/campus-attendance-device";

/**
 * Staff attendance screen saves the device token here.
 * POST /api/v1/attendance/punches is what the fingerprint machine calls.
 * The user asked for biometric hardware on teacher attendance.
 */

const bodySchema = z.object({
  token: z.string().min(8).max(80),
});

export async function GET(request: Request) {
  try {
    const user = await requireApiPermission(request, "hr", "staff", "view");
    return ok(await readAttendanceDevice(user.campusId));
  } catch (error) {
    return fail(error);
  }
}

export async function PUT(request: Request) {
  try {
    const user = await requireApiPermission(request, "hr", "staff", "edit");
    const body = bodySchema.parse(await readJson(request));
    return ok(await saveAttendanceDeviceToken(user.campusId, body.token));
  } catch (error) {
    return fail(error);
  }
}
