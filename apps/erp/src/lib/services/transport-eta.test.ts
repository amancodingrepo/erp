import { describe, expect, it } from "vitest";
import { distanceKm, etaFromPing } from "./transport-eta";

/**
 * Called by npm run test:unit. studentTransportTrack is the only ETA caller
 * and it needs Postgres. No earlier test estimates arrival. The user asked
 * for a live bus ETA from saved stop coordinates.
 */

describe("bus ETA", () => {
  const now = new Date("2026-06-15T10:00:00.000Z");
  const stop = { name: "Gate", lat: 23.25, lng: 77.4 };

  it("measures a north-south kilometre", () => {
    const km = distanceKm(23, 77.4, 23.009, 77.4);
    expect(km).toBeGreaterThan(0.9);
    expect(km).toBeLessThan(1.1);
  });

  it("says when the stop or the ping is missing", () => {
    expect(etaFromPing({ ping: null, stop: null, now }).note).toContain("no saved coordinates");
    expect(etaFromPing({ ping: null, stop, now }).note).toContain("No position");
  });

  it("drops the minutes when the ping is older than five minutes", () => {
    const eta = etaFromPing({
      ping: { lat: 23.2, lng: 77.4, at: "2026-06-15T09:50:00.000Z" },
      stop,
      now,
    });
    expect(eta.stale).toBe(true);
    expect(eta.minutes).toBeNull();
    expect(eta.distanceKm).not.toBeNull();
  });

  it("is zero minutes at the stop and about an hour for 25 km", () => {
    const here = etaFromPing({
      ping: { lat: stop.lat, lng: stop.lng, at: "2026-06-15T09:59:00.000Z" },
      stop,
      now,
    });
    expect(here.minutes).toBe(0);
    expect(here.note).toContain("at this stop");

    const km = distanceKm(23, 77.4, 23.225, 77.4);
    const away = etaFromPing({
      ping: { lat: 23, lng: 77.4, at: "2026-06-15T09:59:00.000Z" },
      stop: { name: "Gate", lat: 23.225, lng: 77.4 },
      now,
    });
    expect(away.minutes).toBe(Math.max(1, Math.round((km / 25) * 60)));
    expect(away.note).toContain("Gate");
  });
});
