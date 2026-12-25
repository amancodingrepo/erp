/** Campus attendance fence. Missing settings stay off, with a 200 m radius ready for the superadmin. */

export const ATTENDANCE_GEOFENCE_KEY = "attendance.geofence";
export const DEFAULT_GEOFENCE_RADIUS_METERS = 200;
const MIN_RADIUS_METERS = 10;
const MAX_RADIUS_METERS = 20000;
const EARTH_RADIUS_METERS = 6_371_000;

export type AttendanceGeofence = {
  enabled: boolean;
  latitude: number | null;
  longitude: number | null;
  radiusMeters: number;
};

export type GeoPoint = { latitude: number; longitude: number };

export function defaultAttendanceGeofence(): AttendanceGeofence {
  return {
    enabled: false,
    latitude: null,
    longitude: null,
    radiusMeters: DEFAULT_GEOFENCE_RADIUS_METERS,
  };
}

function finiteInRange(value: unknown, min: number, max: number) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  if (value < min || value > max) return null;
  return value;
}

export function parseAttendanceGeofence(value: unknown): AttendanceGeofence {
  const fence = defaultAttendanceGeofence();
  if (!value || typeof value !== "object" || Array.isArray(value)) return fence;
  const row = value as Record<string, unknown>;
  fence.enabled = row.enabled === true;
  fence.latitude = finiteInRange(row.latitude, -90, 90);
  fence.longitude = finiteInRange(row.longitude, -180, 180);
  const radius = finiteInRange(row.radiusMeters, MIN_RADIUS_METERS, MAX_RADIUS_METERS);
  if (radius != null && Number.isInteger(radius)) fence.radiusMeters = radius;
  return fence;
}

export function geofenceConfigured(fence: AttendanceGeofence) {
  return fence.latitude != null && fence.longitude != null;
}

/** Great-circle distance. Same point is 0. */
export function distanceMeters(from: GeoPoint, to: GeoPoint) {
  const lat1 = (from.latitude * Math.PI) / 180;
  const lat2 = (to.latitude * Math.PI) / 180;
  const dLat = ((to.latitude - from.latitude) * Math.PI) / 180;
  const dLng = ((to.longitude - from.longitude) * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function geofenceDecision(fence: AttendanceGeofence, point: GeoPoint) {
  if (!fence.enabled) return { ok: false as const, reason: "off" as const };
  if (!geofenceConfigured(fence) || fence.latitude == null || fence.longitude == null) {
    return { ok: false as const, reason: "unconfigured" as const };
  }
  const distance = distanceMeters(point, {
    latitude: fence.latitude,
    longitude: fence.longitude,
  });
  if (distance > fence.radiusMeters) {
    return { ok: false as const, reason: "outside" as const, distanceMeters: distance };
  }
  return { ok: true as const, distanceMeters: distance };
}
