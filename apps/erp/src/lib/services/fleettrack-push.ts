import { appendVehiclePing, type VehiclePing } from "@/lib/services/hr-transport";

/** A later point within this gap stays on the same trip. */
export const FLEETTRACK_TRIP_GAP_MS = 15 * 60 * 1000;

export const FLEETTRACK_POINT_CAP = 200;

export type FleettrackPoint = {
  lat: number;
  lng: number;
  deviceId: string;
  regNo: string;
  at: string;
};

export type FleetVehicle = {
  id: string;
  campusId: string;
  registrationNo: string;
  trackerId: string;
};

export function normalizePlate(value: string) {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function finiteCoord(value: unknown, min: number, max: number) {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return n;
}

function pointTime(rec: Record<string, unknown>) {
  const iso = String(rec.iso_date ?? rec.isoDate ?? "").trim();
  const parsed = Date.parse(iso);
  if (iso && Number.isFinite(parsed)) return new Date(parsed).toISOString();
  const ms = Number(rec.date);
  if (Number.isFinite(ms) && ms > 1_000_000_000_000) return new Date(ms).toISOString();
  return new Date().toISOString();
}

/** Fleettrack posts an array. One object is accepted too. Rows without a fix are dropped. */
export function parseFleettrackBody(body: unknown): FleettrackPoint[] {
  const rows = Array.isArray(body) ? body : body && typeof body === "object" ? [body] : [];
  const points: FleettrackPoint[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const rec = row as Record<string, unknown>;
    const lat = finiteCoord(rec.latitude ?? rec.lat, -90, 90);
    const lng = finiteCoord(rec.longitude ?? rec.lng, -180, 180);
    if (lat == null || lng == null) continue;
    const deviceId = String(rec.device_id ?? rec.deviceId ?? "").trim();
    const regNo = String(rec.reg_no ?? rec.regNo ?? rec.registration_no ?? "").trim();
    if (!deviceId && !regNo) continue;
    points.push({ lat, lng, deviceId, regNo, at: pointTime(rec) });
  }
  return points.sort((a, b) => a.at.localeCompare(b.at));
}

/** Device id wins. A repeated device id matches nothing. The plate is the fallback. */
export function matchFleettrackVehicle(
  vehicles: FleetVehicle[],
  point: { deviceId: string; regNo: string },
): FleetVehicle | null {
  const deviceId = point.deviceId.trim();
  if (deviceId) {
    const byDevice = vehicles.filter((row) => row.trackerId === deviceId);
    if (byDevice.length === 1) return byDevice[0];
    if (byDevice.length > 1) return null;
  }
  const plate = normalizePlate(point.regNo);
  if (!plate) return null;
  const byPlate = vehicles.filter((row) => normalizePlate(row.registrationNo) === plate);
  return byPlate.length === 1 ? byPlate[0] : null;
}

function continuingTripId(rows: VehiclePing[], vehicleId: string, at: string) {
  const last = [...rows].reverse().find((row) => row.vehicleId === vehicleId);
  if (!last) return undefined;
  const gap = Math.abs(Date.parse(at) - Date.parse(last.at));
  if (!Number.isFinite(gap) || gap > FLEETTRACK_TRIP_GAP_MS) return undefined;
  return last.tripId;
}

function sameFix(row: VehiclePing, vehicleId: string, point: FleettrackPoint) {
  return (
    row.vehicleId === vehicleId &&
    row.at === point.at &&
    row.lat === point.lat &&
    row.lng === point.lng
  );
}

/** Writes matched points onto the stored trip list. A repeat of the same fix is skipped. */
export function applyFleettrackPoints(
  rows: VehiclePing[],
  matched: Array<FleettrackPoint & { vehicleId: string }>,
) {
  let next = rows;
  let accepted = 0;
  let skipped = 0;
  const ordered = [...matched].sort((a, b) => a.at.localeCompare(b.at));
  for (const point of ordered) {
    if (next.some((row) => sameFix(row, point.vehicleId, point))) {
      skipped += 1;
      continue;
    }
    const recorded = appendVehiclePing(next, {
      vehicleId: point.vehicleId,
      lat: point.lat,
      lng: point.lng,
      at: point.at,
      tripId: continuingTripId(next, point.vehicleId, point.at),
    });
    next = recorded.rows;
    accepted += 1;
  }
  return { rows: next, accepted, skipped };
}
