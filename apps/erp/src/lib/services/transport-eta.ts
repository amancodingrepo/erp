/**
 * Called by studentTransportTrack in hr-transport.ts.
 * The parent Bus screen reads the minutes this returns.
 * No other file estimates arrival. Stop coordinates come from transport.routeStops.
 */

export const DEFAULT_BUS_SPEED_KMH = 25;
export const BUS_STALE_MINUTES = 5;

export function distanceKm(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number,
) {
  const rad = (value: number) => (value * Math.PI) / 180;
  const dLat = rad(toLat - fromLat);
  const dLng = rad(toLng - fromLng);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(fromLat)) * Math.cos(rad(toLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function pingIsStale(at: string, now: Date, staleMinutes: number) {
  const pingAt = new Date(at).getTime();
  if (!Number.isFinite(pingAt)) return true;
  return now.getTime() - pingAt > staleMinutes * 60 * 1000;
}

export function etaFromPing(input: {
  ping: { lat: number; lng: number; at: string } | null;
  stop: { name: string; lat: number; lng: number } | null;
  speedKmh?: number;
  now?: Date;
  staleMinutes?: number;
}) {
  const speed = input.speedKmh && input.speedKmh > 0 ? input.speedKmh : DEFAULT_BUS_SPEED_KMH;
  const staleMinutes = input.staleMinutes ?? BUS_STALE_MINUTES;
  const now = input.now ?? new Date();
  if (!input.stop) {
    return {
      stopName: "",
      minutes: null as number | null,
      distanceKm: null as number | null,
      stale: false,
      note: "This stop has no saved coordinates.",
    };
  }
  if (!input.ping) {
    return {
      stopName: input.stop.name,
      minutes: null,
      distanceKm: null,
      stale: false,
      note: "No position has been posted for this bus.",
    };
  }
  const km = distanceKm(input.ping.lat, input.ping.lng, input.stop.lat, input.stop.lng);
  if (pingIsStale(input.ping.at, now, staleMinutes)) {
    return {
      stopName: input.stop.name,
      minutes: null,
      distanceKm: Math.round(km * 10) / 10,
      stale: true,
      note: "The last position is too old to estimate arrival.",
    };
  }
  const minutes = km < 0.05 ? 0 : Math.max(1, Math.round((km / speed) * 60));
  return {
    stopName: input.stop.name,
    minutes,
    distanceKm: Math.round(km * 10) / 10,
    stale: false,
    note: minutes === 0 ? "The bus is at this stop." : `About ${minutes} min to ${input.stop.name}.`,
  };
}
