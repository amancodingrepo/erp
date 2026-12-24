import { describe, expect, it } from "vitest";
import {
  applyFleettrackPoints,
  FLEETTRACK_TRIP_GAP_MS,
  matchFleettrackVehicle,
  normalizePlate,
  parseFleettrackBody,
  type FleetVehicle,
} from "./fleettrack-push";

const sample = {
  latitude: 8.674342,
  longitude: 77.615592,
  iso_date: "2025-06-11T18:03:56.599Z",
  reg_no: "TN 56 T 3081",
  device_id: "015770004153",
};

const fleet: FleetVehicle[] = [
  { id: "bus0001", campusId: "c1", registrationNo: "TN-56-T-3081", trackerId: "015770004153" },
  { id: "bus0002", campusId: "c1", registrationNo: "MP09AB1234", trackerId: "" },
];

describe("Fleettrack push", () => {
  it("reads their array and a single object", () => {
    const rows = parseFleettrackBody([sample, { lat: "nope", lng: 1 }]);
    expect(rows).toEqual([
      {
        lat: 8.674342,
        lng: 77.615592,
        deviceId: "015770004153",
        regNo: "TN 56 T 3081",
        at: "2025-06-11T18:03:56.599Z",
      },
    ]);
    expect(parseFleettrackBody(sample)).toHaveLength(1);
    expect(normalizePlate("tn 56-t")).toBe("TN56T");
  });

  it("matches the device id, then the plate", () => {
    expect(matchFleettrackVehicle(fleet, { deviceId: "015770004153", regNo: "OTHER" })?.id).toBe(
      "bus0001",
    );
    expect(matchFleettrackVehicle(fleet, { deviceId: "", regNo: "mp09ab1234" })?.id).toBe(
      "bus0002",
    );
    expect(
      matchFleettrackVehicle(
        [...fleet, { ...fleet[0], id: "bus0003" }],
        { deviceId: "015770004153", regNo: "MP09AB1234" },
      ),
    ).toBeNull();
  });

  it("keeps one trip while the bus keeps reporting, and skips a repeated fix", () => {
    const first = applyFleettrackPoints([], [
      { ...parseFleettrackBody([sample])[0], vehicleId: "bus0001" },
    ]);
    const later = new Date(Date.parse(sample.iso_date) + 20_000).toISOString();
    const second = applyFleettrackPoints(first.rows, [
      {
        lat: 8.68,
        lng: 77.62,
        deviceId: "015770004153",
        regNo: "TN 56 T 3081",
        at: later,
        vehicleId: "bus0001",
      },
      { ...parseFleettrackBody([sample])[0], vehicleId: "bus0001" },
    ]);
    expect(second.accepted).toBe(1);
    expect(second.skipped).toBe(1);
    expect(second.rows.map((row) => row.tripId)).toEqual(["TRIP-0001-001", "TRIP-0001-001"]);

    const afterGap = new Date(Date.parse(later) + FLEETTRACK_TRIP_GAP_MS + 1000).toISOString();
    const third = applyFleettrackPoints(second.rows, [
      {
        lat: 8.7,
        lng: 77.63,
        deviceId: "015770004153",
        regNo: "TN 56 T 3081",
        at: afterGap,
        vehicleId: "bus0001",
      },
    ]);
    expect(third.rows.at(-1)?.tripId).toBe("TRIP-0001-002");
  });
});
