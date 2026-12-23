import { createHash, timingSafeEqual } from "crypto";

/**
 * Called by recordAttendancePunch in campus-attendance-device.ts.
 * The device route is POST /api/v1/attendance/punches.
 * Staff attendance marking does not match a biometric id. This file does.
 * The user asked for fingerprint hardware to mark teacher attendance.
 */

export function tokenMatches(stored: string, received: string) {
  if (!stored || !received) return false;
  const a = createHash("sha256").update(stored).digest();
  const b = createHash("sha256").update(received).digest();
  return timingSafeEqual(a, b);
}

function staffDetailList(payload: unknown, key: "biometricIds" | "faceIds") {
  if (!payload || typeof payload !== "object") return [];
  const metadata = (payload as { metadata?: unknown }).metadata;
  if (!metadata || typeof metadata !== "object") return [];
  const details = (metadata as { staffDetails?: unknown }).staffDetails;
  if (!details || typeof details !== "object") return [];
  const ids = (details as { biometricIds?: unknown; faceIds?: unknown })[key];
  if (!Array.isArray(ids)) return [];
  return ids.map((id) => String(id ?? "").trim()).filter(Boolean);
}

export function biometricIdsFromProfile(payload: unknown) {
  return staffDetailList(payload, "biometricIds");
}

export function faceIdsFromProfile(payload: unknown) {
  return staffDetailList(payload, "faceIds");
}

/** Fingerprint pins and face-terminal pins are both person codes. A shared code across two staff records is refused. */
export function findStaffIdByBiometric(
  rows: Array<{ staffId: string; payload: unknown }>,
  personCode: string,
) {
  const needle = personCode.trim().toLowerCase();
  if (!needle) return { staffId: "", reason: "unknown" as const };
  const hits = rows.filter((row) =>
    [...biometricIdsFromProfile(row.payload), ...faceIdsFromProfile(row.payload)].some(
      (id) => id.toLowerCase() === needle,
    ),
  );
  const staffIds = [...new Set(hits.map((row) => row.staffId))];
  if (staffIds.length === 1) return { staffId: staffIds[0], reason: "" as const };
  if (staffIds.length > 1) return { staffId: "", reason: "ambiguous" as const };
  return { staffId: "", reason: "unknown" as const };
}

export type PunchChannel = "fingerprint" | "face" | "card" | "device";

export function resolvePunchIdentity(input: {
  biometricId?: string;
  faceId?: string;
  personId?: string;
  channel?: string;
}) {
  const biometricId = String(input.biometricId ?? "").trim();
  const faceId = String(input.faceId ?? "").trim();
  const personId = String(input.personId ?? "").trim();
  const requested = String(input.channel ?? "").trim();
  const channel: PunchChannel =
    requested === "fingerprint" || requested === "face" || requested === "card"
      ? requested
      : faceId && !biometricId
        ? "face"
        : biometricId && !faceId
          ? "fingerprint"
          : "device";
  const code =
    channel === "face"
      ? faceId || personId || biometricId
      : channel === "fingerprint" || channel === "card"
        ? biometricId || personId || faceId
        : personId || faceId || biometricId;
  return { code, channel };
}

export function clockInZone(iso: string, timeZone: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  const day = `${value("year")}-${value("month")}-${value("day")}`;
  const time = `${value("hour")}:${value("minute")}`;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^\d{2}:\d{2}$/.test(time)) return null;
  return { date: day, time };
}

export function nextStaffPunch(
  existing: { inTime: string | null; outTime: string | null } | null,
  time: string,
) {
  if (!existing?.inTime) {
    return { inTime: time, outTime: null as string | null, action: "in" as const };
  }
  if (existing.inTime === time || existing.outTime === time) {
    return { inTime: existing.inTime, outTime: existing.outTime, action: "replay" as const };
  }
  if (!existing.outTime && time > existing.inTime) {
    return { inTime: existing.inTime, outTime: time, action: "out" as const };
  }
  return { inTime: existing.inTime, outTime: existing.outTime, action: "replay" as const };
}
