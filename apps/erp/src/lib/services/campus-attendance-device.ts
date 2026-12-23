import { AttendanceStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { notFound, unauthenticated, validationError } from "@/lib/errors";
import { assertCampusModule } from "@/lib/org-modules";
import { parseDateOnly } from "@/lib/campus";
import type { AuthPrincipal } from "@/lib/permissions";
import { assertMarkableDate } from "@/lib/services/attendance";
import {
  clockInZone,
  findStaffIdByBiometric,
  nextStaffPunch,
  tokenMatches,
  type PunchChannel,
} from "@/lib/services/campus-attendance-punch";

/**
 * Called by POST/PUT /api/v1/attendance/punches and /api/v1/attendance/device.
 * Manual staff attendance does not accept a device token. This file does.
 * The user asked for fingerprint or card hardware to mark teacher attendance.
 */

export const ATTENDANCE_DEVICE_KEY = "attendance.deviceToken";
export const UNMATCHED_PUNCHES_KEY = "attendance.unmatchedPunches";

const DEVICE_USER: AuthPrincipal = {
  id: "attendance-device",
  campusId: "",
  actorType: "STAFF",
  roles: [],
  permissions: [],
};

async function readToken(campusId: string) {
  const row = await prisma.setting.findUnique({
    where: { campusId_key: { campusId, key: ATTENDANCE_DEVICE_KEY } },
  });
  if (!row?.value || typeof row.value !== "object" || Array.isArray(row.value)) return "";
  return String((row.value as { token?: unknown }).token ?? "").trim();
}

export async function saveAttendanceDeviceToken(campusId: string, token: string) {
  const clean = token.trim();
  if (clean.length < 8) throw validationError({ token: "use at least 8 characters" });
  await prisma.setting.upsert({
    where: { campusId_key: { campusId, key: ATTENDANCE_DEVICE_KEY } },
    update: { value: { token: clean } },
    create: { campusId, key: ATTENDANCE_DEVICE_KEY, value: { token: clean } },
  });
  return { configured: true };
}

export async function readAttendanceDevice(campusId: string) {
  const token = await readToken(campusId);
  return { configured: Boolean(token), token };
}

async function rememberUnmatched(
  campusId: string,
  punch: { biometricId: string; at: string; reason: string; channel: PunchChannel },
) {
  const row = await prisma.setting.findUnique({
    where: { campusId_key: { campusId, key: UNMATCHED_PUNCHES_KEY } },
  });
  const current = Array.isArray(row?.value) ? row.value : [];
  const next = [
    ...current,
    { id: crypto.randomUUID(), ...punch },
  ].slice(-50);
  await prisma.setting.upsert({
    where: { campusId_key: { campusId, key: UNMATCHED_PUNCHES_KEY } },
    update: { value: next as Prisma.InputJsonValue },
    create: { campusId, key: UNMATCHED_PUNCHES_KEY, value: next as Prisma.InputJsonValue },
  });
}

export async function recordAttendancePunch(input: {
  campusCode: string;
  token: string;
  biometricId: string;
  channel?: PunchChannel;
  at?: string;
}) {
  const campus = await prisma.campus.findFirst({
    where: { code: input.campusCode.trim() },
  });
  if (!campus) throw notFound("campus");
  await assertCampusModule(campus.id, "attendance");
  const stored = await readToken(campus.id);
  if (!stored || !tokenMatches(stored, input.token)) throw unauthenticated();
  const at = input.at?.trim() || new Date().toISOString();
  const channel = input.channel ?? "fingerprint";
  const clock = clockInZone(at, campus.timezone || "Asia/Kolkata");
  if (!clock) throw validationError({ at: "invalid time" });
  const personCode = input.biometricId.trim();
  if (!personCode) throw validationError({ biometricId: "required" });
  const profiles = await prisma.screenRecord.findMany({
    where: { campusId: campus.id, screenKey: "staff-profile" },
  });
  const match = findStaffIdByBiometric(
    profiles.map((row) => ({ staffId: row.title, payload: row.payload })),
    personCode,
  );
  if (!match.staffId) {
    await rememberUnmatched(campus.id, {
      biometricId: personCode,
      at,
      reason: match.reason,
      channel,
    });
    return { matched: false, reason: match.reason, channel, date: clock.date, time: clock.time };
  }
  const staff = await prisma.staff.findFirst({
    where: { id: match.staffId, campusId: campus.id, isActive: true },
  });
  if (!staff) {
    await rememberUnmatched(campus.id, {
      biometricId: personCode,
      at,
      reason: "unknown",
      channel,
    });
    return { matched: false, reason: "unknown", channel, date: clock.date, time: clock.time };
  }
  const date = parseDateOnly(clock.date);
  await assertMarkableDate({
    campusId: campus.id,
    date,
    user: { ...DEVICE_USER, campusId: campus.id },
  });
  const existing = await prisma.staffAttendance.findUnique({
    where: { staffId_date: { staffId: staff.id, date } },
  });
  const punch = nextStaffPunch(
    existing ? { inTime: existing.inTime, outTime: existing.outTime } : null,
    clock.time,
  );
  if (punch.action !== "replay") {
    await prisma.staffAttendance.upsert({
      where: { staffId_date: { staffId: staff.id, date } },
      update: { inTime: punch.inTime, outTime: punch.outTime, status: AttendanceStatus.PRESENT },
      create: {
        staffId: staff.id,
        date,
        status: AttendanceStatus.PRESENT,
        inTime: punch.inTime,
        outTime: punch.outTime,
      },
    });
  }
  return {
    matched: true,
    staffId: staff.id,
    action: punch.action,
    channel,
    date: clock.date,
    inTime: punch.inTime,
    outTime: punch.outTime,
  };
}
