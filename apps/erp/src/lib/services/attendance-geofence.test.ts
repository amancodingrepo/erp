import { describe, expect, it } from "vitest";
import {
  DEFAULT_GEOFENCE_RADIUS_METERS,
  distanceMeters,
  geofenceDecision,
  parseAttendanceGeofence,
} from "./attendance-geofence";

describe("attendance geofence", () => {
  it("stays off with a 200 m radius until the superadmin configures it", () => {
    expect(parseAttendanceGeofence(undefined)).toEqual({
      enabled: false,
      latitude: null,
      longitude: null,
      radiusMeters: DEFAULT_GEOFENCE_RADIUS_METERS,
    });
    expect(parseAttendanceGeofence({ enabled: "yes", latitude: 91, radiusMeters: 5 })).toMatchObject({
      enabled: false,
      latitude: null,
      radiusMeters: 200,
    });
  });

  it("keeps a saved point and an integer radius", () => {
    expect(parseAttendanceGeofence({
      enabled: true,
      latitude: 22.7196,
      longitude: 75.8577,
      radiusMeters: 350,
    })).toEqual({
      enabled: true,
      latitude: 22.7196,
      longitude: 75.8577,
      radiusMeters: 350,
    });
  });

  it("measures about 111 m for 0.001 degrees of latitude", () => {
    expect(distanceMeters({ latitude: 0, longitude: 0 }, { latitude: 0, longitude: 0 })).toBe(0);
    expect(Math.round(distanceMeters(
      { latitude: 0, longitude: 0 },
      { latitude: 0.001, longitude: 0 },
    ))).toBe(111);
  });

  it("accepts a point inside 200 m and refuses one outside", () => {
    const fence = parseAttendanceGeofence({
      enabled: true,
      latitude: 0,
      longitude: 0,
      radiusMeters: 200,
    });
    expect(geofenceDecision(fence, { latitude: 0.001, longitude: 0 }).ok).toBe(true);
    const far = geofenceDecision(fence, { latitude: 0.003, longitude: 0 });
    expect(far.ok).toBe(false);
    if (!far.ok) expect(far.reason).toBe("outside");
    expect(geofenceDecision({ ...fence, enabled: false }, { latitude: 0, longitude: 0 }).ok).toBe(false);
  });
});
