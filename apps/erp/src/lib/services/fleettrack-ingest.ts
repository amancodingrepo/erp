import { prisma } from "@/lib/db";
import { unauthenticated, validationError } from "@/lib/errors";
import { assertCampusModule } from "@/lib/org-modules";
import { tokenMatches } from "@/lib/services/campus-attendance-punch";
import {
  applyFleettrackPoints,
  FLEETTRACK_POINT_CAP,
  matchFleettrackVehicle,
  parseFleettrackBody,
  type FleetVehicle,
} from "@/lib/services/fleettrack-push";
import { listVehicleExtras, listVehiclePings, writeVehiclePings } from "@/lib/services/hr-transport";

export const FLEETTRACK_KEY = "transport.fleettrack";

export function parseFleettrackConfig(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return { webhookKey: "" };
  return { webhookKey: String((value as { webhookKey?: unknown }).webhookKey ?? "").trim() };
}

export async function readFleettrackConfig(campusId: string) {
  const row = await prisma.setting.findUnique({
    where: { campusId_key: { campusId, key: FLEETTRACK_KEY } },
  });
  return { configured: parseFleettrackConfig(row?.value).webhookKey.length > 0 };
}

export async function saveFleettrackWebhookKey(campusId: string, webhookKey: string) {
  const key = webhookKey.trim();
  if (key && key.length < 8) throw validationError({ webhookKey: "at least 8 characters" });
  if (key.length > 200) throw validationError({ webhookKey: "too long" });
  await prisma.setting.upsert({
    where: { campusId_key: { campusId, key: FLEETTRACK_KEY } },
    update: { value: { webhookKey: key } },
    create: { campusId, key: FLEETTRACK_KEY, value: { webhookKey: key } },
  });
  return { configured: key.length > 0 };
}

async function campusesForFleettrackKey(received: string) {
  const key = received.trim();
  if (!key) return [];
  const env = (process.env.FLEETTRACK_WEBHOOK_KEY ?? "").trim();
  if (env && tokenMatches(env, key)) {
    const campuses = await prisma.campus.findMany({ select: { id: true } });
    return campuses.map((row) => row.id);
  }
  const rows = await prisma.setting.findMany({ where: { key: FLEETTRACK_KEY } });
  const ids: string[] = [];
  for (const row of rows) {
    const saved = parseFleettrackConfig(row.value).webhookKey;
    if (saved && tokenMatches(saved, key)) ids.push(row.campusId);
  }
  return ids;
}

/** Stores Fleettrack points on the vehicles whose device id or plate matches. */
export async function ingestFleettrackPush(webhookKey: string, body: unknown) {
  const campusIds = await campusesForFleettrackKey(webhookKey);
  if (!campusIds.length) throw unauthenticated();
  const points = parseFleettrackBody(body);
  if (!points.length) throw validationError({ body: "no gps points" });
  const batch = points.slice(0, FLEETTRACK_POINT_CAP);
  let skipped = points.length - batch.length;

  const [vehicles, extrasList] = await Promise.all([
    prisma.vehicle.findMany({
      where: { campusId: { in: campusIds } },
      select: { id: true, campusId: true, registrationNo: true },
    }),
    Promise.all(campusIds.map((campusId) => listVehicleExtras(campusId))),
  ]);
  const trackerByVehicle = new Map<string, string>();
  for (const extras of extrasList) {
    for (const row of extras) trackerByVehicle.set(row.vehicleId, row.trackerId);
  }
  const fleet: FleetVehicle[] = vehicles.map((row) => ({
    id: row.id,
    campusId: row.campusId,
    registrationNo: row.registrationNo,
    trackerId: trackerByVehicle.get(row.id) ?? "",
  }));

  const matchedByCampus = new Map<string, Array<(typeof batch)[number] & { vehicleId: string }>>();
  for (const point of batch) {
    const vehicle = matchFleettrackVehicle(fleet, point);
    if (!vehicle || !campusIds.includes(vehicle.campusId)) {
      skipped += 1;
      continue;
    }
    const list = matchedByCampus.get(vehicle.campusId) ?? [];
    list.push({ ...point, vehicleId: vehicle.id });
    matchedByCampus.set(vehicle.campusId, list);
  }

  let accepted = 0;
  for (const [campusId, matched] of matchedByCampus) {
    try {
      await assertCampusModule(campusId, "transport");
    } catch {
      skipped += matched.length;
      continue;
    }
    const existing = await listVehiclePings(campusId);
    const applied = applyFleettrackPoints(existing, matched);
    if (applied.accepted > 0) await writeVehiclePings(campusId, applied.rows);
    accepted += applied.accepted;
    skipped += applied.skipped;
  }
  return { accepted, skipped };
}
