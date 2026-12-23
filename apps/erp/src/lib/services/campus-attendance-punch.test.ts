import { describe, expect, it } from "vitest";
import {
  clockInZone,
  findStaffIdByBiometric,
  nextStaffPunch,
  resolvePunchIdentity,
  tokenMatches,
} from "./campus-attendance-punch";

/**
 * Called by npm run test:unit. recordAttendancePunch is the Prisma caller
 * and is not what the manual staff grid uses. No earlier test matches a
 * biometric id. The user asked for fingerprint hardware on teacher attendance.
 */

const profile = (ids: string[], faceIds: string[] = []) => ({
  metadata: { staffDetails: { biometricIds: ids, faceIds } },
});

describe("biometric punch", () => {
  it("matches a token only when both sides are the same non-empty value", () => {
    expect(tokenMatches("device-secret", "device-secret")).toBe(true);
    expect(tokenMatches("device-secret", "other-secret")).toBe(false);
    expect(tokenMatches("", "device-secret")).toBe(false);
  });

  it("matches one staff id and refuses an unknown or shared id", () => {
    const rows = [
      { staffId: "s1", payload: profile(["EMP-100"]) },
      { staffId: "s2", payload: profile(["emp-200"]) },
    ];
    expect(findStaffIdByBiometric(rows, " emp-100 ").staffId).toBe("s1");
    expect(findStaffIdByBiometric(rows, "missing").reason).toBe("unknown");
    expect(
      findStaffIdByBiometric(
        [...rows, { staffId: "s3", payload: profile(["EMP-100"]) }],
        "EMP-100",
      ).reason,
    ).toBe("ambiguous");
    expect(findStaffIdByBiometric(rows, "FACE-9").reason).toBe("unknown");
    const withFace = [
      { staffId: "s1", payload: profile(["EMP-100"], ["FACE-9"]) },
      { staffId: "s2", payload: profile(["emp-200"], ["face-8"]) },
    ];
    expect(findStaffIdByBiometric(withFace, "face-9").staffId).toBe("s1");
    expect(
      findStaffIdByBiometric(
        [...withFace, { staffId: "s3", payload: profile([], ["FACE-9"]) }],
        "FACE-9",
      ).reason,
    ).toBe("ambiguous");
  });

  it("reads a face terminal pin without treating it as a fingerprint pin", () => {
    expect(resolvePunchIdentity({ faceId: " FACE-9 " })).toEqual({
      code: "FACE-9",
      channel: "face",
    });
    expect(resolvePunchIdentity({ biometricId: "EMP-100" })).toEqual({
      code: "EMP-100",
      channel: "fingerprint",
    });
    expect(resolvePunchIdentity({ biometricId: "CARD-1", channel: "card" })).toEqual({
      code: "CARD-1",
      channel: "card",
    });
    expect(resolvePunchIdentity({ faceId: "FACE-9", biometricId: "EMP-100", channel: "face" })).toEqual({
      code: "FACE-9",
      channel: "face",
    });
    expect(resolvePunchIdentity({})).toEqual({ code: "", channel: "device" });
  });

  it("reads the campus clock", () => {
    expect(clockInZone("2026-06-15T04:30:00.000Z", "Asia/Kolkata")).toEqual({
      date: "2026-06-15",
      time: "10:00",
    });
    expect(clockInZone("not-a-date", "Asia/Kolkata")).toBeNull();
  });

  it("sets in-time, then out-time, and ignores a replay or an earlier punch", () => {
    expect(nextStaffPunch(null, "09:00").action).toBe("in");
    expect(nextStaffPunch({ inTime: "09:00", outTime: null }, "17:00")).toEqual({
      inTime: "09:00",
      outTime: "17:00",
      action: "out",
    });
    expect(nextStaffPunch({ inTime: "09:00", outTime: null }, "09:00").action).toBe("replay");
    expect(nextStaffPunch({ inTime: "09:00", outTime: "17:00" }, "08:00").action).toBe("replay");
  });
});
