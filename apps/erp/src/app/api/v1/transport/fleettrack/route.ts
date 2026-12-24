import { z } from "zod";
import { fail, ok, readJson } from "@/lib/http";
import { requireApiPermission } from "@/lib/principal";
import {
  ingestFleettrackPush,
  readFleettrackConfig,
  saveFleettrackWebhookKey,
} from "@/lib/services/fleettrack-ingest";

/**
 * Fleettrack Push posts its own JSON here.
 * Staff save the key with PUT. The parent Bus page reads the stored pings.
 */

const putSchema = z.object({
  webhookKey: z.string().max(200),
});

export async function GET(request: Request) {
  try {
    const user = await requireApiPermission(request, "students", "profile", "view");
    return ok(await readFleettrackConfig(user.campusId));
  } catch (error) {
    return fail(error);
  }
}

export async function PUT(request: Request) {
  try {
    const user = await requireApiPermission(request, "students", "profile", "edit");
    const body = putSchema.parse(await readJson(request));
    return ok(await saveFleettrackWebhookKey(user.campusId, body.webhookKey));
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  try {
    const key = request.headers.get("x-sovereign-api-key") ?? "";
    const result = await ingestFleettrackPush(key, await readJson(request));
    return ok({ success: true, statusMessage: "Ok.", ...result });
  } catch (error) {
    return fail(error);
  }
}
