import { describe, expect, it } from "vitest";
import { combineModuleFlags, defaultOrgModules, orgModuleForPath, parseOrgModulePatch, parseOrgModules } from "./org-modules";

describe("organisation modules", () => {
  it("keeps every module on until a flag is stored", () => {
    expect(parseOrgModules(undefined).fees).toBe(true);
    expect(parseOrgModules({ fees: false }).fees).toBe(false);
    expect(parseOrgModules({ fees: false }).attendance).toBe(true);
    expect(defaultOrgModules().students).toBe(true);
    expect(defaultOrgModules().library).toBe(true);
    expect(defaultOrgModules().payroll).toBe(true);
    expect(defaultOrgModules().reports).toBe(true);
  });

  it("accepts only known boolean flags", () => {
    expect(parseOrgModulePatch({ fees: false })).toEqual({ fees: false });
    expect(parseOrgModulePatch({ library: false, payroll: true })).toEqual({ library: false, payroll: true });
    expect(parseOrgModulePatch({ reports: false, attendance: false, transport: true })).toEqual({
      reports: false,
      attendance: false,
      transport: true,
    });
    expect(() => parseOrgModulePatch({ billing: true })).toThrow();
    expect(() => parseOrgModulePatch({ fees: "no" })).toThrow();
  });

  it("turns a module off when either the platform or the organisation switch is off", () => {
    const on = defaultOrgModules();
    const orgOff = { ...on, fees: false };
    const platformOff = { ...on, attendance: false };
    expect(combineModuleFlags(orgOff, on).fees).toBe(false);
    expect(combineModuleFlags(orgOff, on).attendance).toBe(true);
    expect(combineModuleFlags(on, platformOff).attendance).toBe(false);
    expect(combineModuleFlags(on, platformOff).fees).toBe(true);
    expect(combineModuleFlags(on, on, { ...on, store: false }).store).toBe(false);
    expect(combineModuleFlags(on, on, { ...on, store: false }).fees).toBe(true);
    expect(combineModuleFlags(on, { ...on, library: false }).library).toBe(false);
    expect(combineModuleFlags({ ...on, payroll: false }, on).payroll).toBe(false);
    expect(combineModuleFlags(on, on, { ...on, reports: false }).reports).toBe(false);
    expect(combineModuleFlags(on, { ...on, attendance: false }).attendance).toBe(false);
    expect(combineModuleFlags({ ...on, transport: false }, on).transport).toBe(false);
  });

  it("gates library and payroll calls on their own switch", () => {
    expect(orgModuleForPath("http://127.0.0.1:3010/api/v1/payroll/runs")).toBe("payroll");
    expect(orgModuleForPath("http://127.0.0.1:3010/api/library/books")).toBe("library");
    expect(orgModuleForPath("http://127.0.0.1:3010/api/v1/library/books")).toBe("library");
    expect(orgModuleForPath("http://127.0.0.1:3010/api/v1/fees")).toBeNull();
    expect(orgModuleForPath("http://127.0.0.1:3010/api/v1/reports/dues")).toBe("reports");
    expect(orgModuleForPath("http://127.0.0.1:3010/api/v1/reports")).toBe("reports");
    expect(orgModuleForPath("http://127.0.0.1:3010/api/v1/reports/progress-cards")).toBeNull();
    expect(orgModuleForPath("http://127.0.0.1:3010/api/v1/attendance/students")).toBe("attendance");
    expect(orgModuleForPath("http://127.0.0.1:3010/api/v1/transport/routes")).toBe("transport");
    expect(orgModuleForPath("http://127.0.0.1:3010/api/v1/transport/reports/fuel-logs")).toBe("transport");
  });
});
