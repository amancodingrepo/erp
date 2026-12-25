import { describe, expect, it } from "vitest";
import { parseOrgBilling, requireOrgBilling } from "./org-billing";

const good = {
  ratePerStudent: 50,
  cycle: "yearly",
  renewsOn: "2027-03-14",
  payment: "none",
  advanceAmount: 0,
};

function fieldsOf(value: unknown) {
  try {
    requireOrgBilling(value);
  } catch (error) {
    return Object.keys((error as { fields?: Record<string, string> }).fields ?? {}).sort();
  }
  return [];
}

describe("organisation billing", () => {
  it("keeps a valid record and accepts a numeric string rate", () => {
    expect(requireOrgBilling(good)).toEqual(good);
    expect(requireOrgBilling({ ...good, ratePerStudent: "49.50" }).ratePerStudent).toBe(49.5);
    expect(requireOrgBilling({ ...good, ratePerStudent: 0 }).ratePerStudent).toBe(0);
  });

  it("refuses empty, null, boolean, negative, huge and 3-decimal rates", () => {
    for (const ratePerStudent of ["", " ", null, undefined, true, -1, 1_000_001, 1.005, NaN, "1e3"]) {
      expect(fieldsOf({ ...good, ratePerStudent })).toEqual(["ratePerStudent"]);
    }
  });

  it("refuses dates that are not on the calendar", () => {
    for (const renewsOn of ["2027-02-30", "2027-13-01", "14-03-2027", ""]) {
      expect(fieldsOf({ ...good, renewsOn })).toEqual(["renewsOn"]);
    }
    expect(requireOrgBilling({ ...good, renewsOn: "2028-02-29" }).renewsOn).toBe("2028-02-29");
  });

  it("needs a positive advance only for an advance payment", () => {
    expect(fieldsOf({ ...good, payment: "advance", advanceAmount: 0 })).toEqual(["advanceAmount"]);
    expect(requireOrgBilling({ ...good, payment: "advance", advanceAmount: 1000 }).advanceAmount).toBe(1000);
    expect(requireOrgBilling({ ...good, payment: "full", advanceAmount: 1000 }).advanceAmount).toBe(0);
  });

  it("reports every bad field at once", () => {
    expect(fieldsOf({ payment: "advance" })).toEqual(["advanceAmount", "cycle", "ratePerStudent", "renewsOn"]);
    expect(fieldsOf(null)).toEqual(["billing"]);
  });

  it("reads missing or damaged settings as not set", () => {
    for (const value of [undefined, null, "x", [], {}, { ...good, cycle: "weekly" }]) {
      expect(parseOrgBilling(value)).toBeNull();
    }
    expect(parseOrgBilling(good)).toEqual(good);
  });
});
