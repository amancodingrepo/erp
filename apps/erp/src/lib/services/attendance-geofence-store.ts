import { ActorType, AttendanceStatus, type Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { forbidden, notFound, validationError } from "@/lib/errors";
import type { AuthPrincipal } from "@/lib/permissions";
import { assertCampusWritable } from "@/lib/principal";
import { assertMarkableDate, markStudents } from "@/lib/services/attendance";
import {
  ATTENDANCE_GEOFENCE_KEY,
  type AttendanceGeofence,
  geofenceDecision,
  parseAttendanceGeofence,
} from "@/lib/services/attendance-geofence";
import { clockInZone, nextStaffPunch } from "@/lib/services/campus-attendance-punch";
import { parseDateOnly } from "@/lib/campus";

function fenceValue(fence: AttendanceGeofence): Prisma.InputJsonValue {
  return {
    enabled: fence.enabled,
    latitude: fence.latitude,
    longitude: fence.longitude,
    radiusMeters: fence.radiusMeters,
  };
}

export async function readCampusGeofence(campusId: string) {
  const row = await prisma.setting.findUnique({
    where: { campusId_key: { campusId, key: ATTENDANCE_GEOFENCE_KEY } },
  });
  return parseAttendanceGeofence(row?.value);
}

export async function setInstituteGeofenceEnabled(orgId: string, enabled: boolean) {
  const campuses = await prisma.campus.findMany({
    where: { orgId },
    select: { id: true },
  });
  if (!campuses.length) throw notFound("campus");
  const current = await Promise.all(campuses.map(async (campus) => ({
    id: campus.id,
    fence: await readCampusGeofence(campus.id),
  })));
  await prisma.$transaction(
    current.map((campus) => {
      const next = { ...campus.fence, enabled };
      return prisma.setting.upsert({
        where: { campusId_key: { campusId: campus.id, key: ATTENDANCE_GEOFENCE_KEY } },
        update: { value: fenceValue(next) },
        create: { campusId: campus.id, key: ATTENDANCE_GEOFENCE_KEY, value: fenceValue(next) },
      });
    }),
  );
  return { enabled, campuses: current.length };
}

export async function setCampusGeofencePoint(
  orgId: string,
  campusId: string,
  point: { latitude: number; longitude: number; radiusMeters: number },
) {
  const campus = await prisma.campus.findFirst({
    where: { id: campusId, orgId },
    select: { id: true },
  });
  if (!campus) throw notFound("campus");
  const current = await readCampusGeofence(campus.id);
  const next: AttendanceGeofence = {
    ...current,
    latitude: point.latitude,
    longitude: point.longitude,
    radiusMeters: point.radiusMeters,
  };
  await prisma.setting.upsert({
    where: { campusId_key: { campusId: campus.id, key: ATTENDANCE_GEOFENCE_KEY } },
    update: { value: fenceValue(next) },
    create: { campusId: campus.id, key: ATTENDANCE_GEOFENCE_KEY, value: fenceValue(next) },
  });
  return next;
}

function refuseFence(
  decision: ReturnType<typeof geofenceDecision>,
): asserts decision is { ok: true; distanceMeters: number } {
  if (decision.ok) return;
  if (decision.reason === "off") throw forbidden("geolocation attendance is off for this institute");
  if (decision.reason === "unconfigured") {
    throw validationError({ location: "campus coordinates are not set" });
  }
  throw forbidden("outside the campus");
}

export async function checkInWithGeofence(
  user: AuthPrincipal,
  point: { latitude: number; longitude: number },
) {
  await assertCampusWritable(user, "edit");
  const campus = await prisma.campus.findUnique({
    where: { id: user.campusId },
    select: { id: true, timezone: true },
  });
  if (!campus) throw notFound("campus");
  const fence = await readCampusGeofence(campus.id);
  const decision = geofenceDecision(fence, point);
  refuseFence(decision);
  const clock = clockInZone(new Date().toISOString(), campus.timezone || "Asia/Kolkata");
  if (!clock) throw validationError({ at: "invalid time" });
  const distanceMeters = Math.round(decision.distanceMeters);
  if (user.actorType === ActorType.STUDENT) {
    return checkInStudent(user, clock.date, distanceMeters, fence.radiusMeters);
  }
  if (user.actorType === ActorType.STAFF) {
    return checkInStaff(user, clock, distanceMeters, fence.radiusMeters);
  }
  throw forbidden("staff or student only");
}

async function checkInStudent(
  user: AuthPrincipal,
  today: string,
  distanceMeters: number,
  radiusMeters: number,
) {
  if (!user.studentId) throw forbidden("staff or student only");
  const enrollment = await prisma.studentEnrollment.findFirst({
    where: {
      studentId: user.studentId,
      isCurrent: true,
      student: { campusId: user.campusId },
    },
    select: { sectionId: true },
  });
  if (!enrollment) throw validationError({ studentId: "no current class" });
  const date = parseDateOnly(today);
  const existing = await prisma.studentAttendance.findUnique({
    where: {
      studentId_date_subjectId: {
        studentId: user.studentId,
        date,
        subjectId: "",
      },
    },
    select: { status: true },
  });
  if (existing) {
    return {
      ok: true,
      action: "already" as const,
      status: existing.status,
      distanceMeters,
      radiusMeters,
    };
  }
  await markStudents({
    user,
    date: today,
    sectionId: enrollment.sectionId,
    entries: [{ studentId: user.studentId, status: AttendanceStatus.PRESENT, source: "gps" }],
  });
  return {
    ok: true,
    action: "marked" as const,
    status: AttendanceStatus.PRESENT,
    distanceMeters,
    radiusMeters,
  };
}

async function checkInStaff(
  user: AuthPrincipal,
  clock: { date: string; time: string },
  distanceMeters: number,
  radiusMeters: number,
) {
  const staff = await prisma.staff.findFirst({
    where: { userId: user.id, campusId: user.campusId, isActive: true },
    select: { id: true },
  });
  if (!staff) throw validationError({ staffId: "no staff profile for this login" });
  const date = parseDateOnly(clock.date);
  await assertMarkableDate({ campusId: user.campusId, date, user });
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
    ok: true,
    action: punch.action,
    date: clock.date,
    inTime: punch.inTime,
    outTime: punch.outTime,
    distanceMeters,
    radiusMeters,
  };
}
