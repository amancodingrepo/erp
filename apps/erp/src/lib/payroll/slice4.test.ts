import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HttpError } from "@/lib/errors";
import { wageModeRequired } from "./engine";
import {
  PDF_UNICODE_MESSAGE,
  benefitReport,
  benefitRows,
  benefitScheduleView,
  equivalentDaysAudit,
  leaveAssignment,
  mergeBenefitSchedules,
  paiseAdjustment,
  saveAttendanceMapping,
  schedulePayDate,
  wageRulesFromDocument,
  type MappingMember,
  type MappingRow,
} from "./slice4";

const documents = [
  {},
  { wage_mode: "pf_only" },
  { wage_mode: "PF only" },
  { values: { wage_mode: "Both — PF + salary day conversion" } },
  { wage_rules: { enabled: false, mode: "salary_pf", zone_id: "z1" } },
  { wage_rules: { enabled: true, mode: "pf_only", zone_id: "z1" }, wage_mode: "PF only" },
  { wage_rules: { enabled: true, mode: "salary_pf" } },
  { wage_rules: { enabled: true, mode: "PF only" } },
  { wage_rules: { enabled: true, mode: "Both — PF + salary day conversion" } },
  { wage_rules: { enabled: true, mode: "other" } },
];

describe("slice 4 wage, leave, benefit, and mapping rules", () => {
  it("requires a wage only when saved rules or a legacy English label say so", () => {
    for (const document of documents) {
      expect(wageRulesFromDocument(document).required).toBe(wageModeRequired(document));
    }
    expect(wageRulesFromDocument({ wage_rules: { enabled: false, mode: "salary_pf" } })).toMatchObject({ required: false, mode: "salary_pf" });
    expect(wageRulesFromDocument({ wage_mode: "pf_only" }).required).toBe(false);
    expect(wageRulesFromDocument({ wage_mode: "PF only" })).toMatchObject({ required: true, mode: "pf_only" });
  });

  it("leaves paid days unchanged and writes equivalent days only in both mode", () => {
    const pf = equivalentDaysAudit({ mode: "pf_only", paidDays: "20", contractMonthly: "10000.00", minimumMonthly: "20000.00" });
    expect(pf).toEqual({ paid_days: "20", equivalent_days: null });
    const off = equivalentDaysAudit({ mode: null, paidDays: "20", contractMonthly: "10000.00", minimumMonthly: "20000.00" });
    expect(off.equivalent_days).toBeNull();
    expect(off.paid_days).toBe("20");
    const both = equivalentDaysAudit({ mode: "salary_pf", paidDays: "20", contractMonthly: "10000.00", minimumMonthly: "20000.00" });
    expect(both).toEqual({ paid_days: "20", equivalent_days: "10.00" });
  });

  it("reconciles paise without treating the remainder as extra pay", () => {
    const parts = ["100.00"];
    const result = paiseAdjustment("100.10", parts);
    expect(result).toEqual({ adjustment: "0.10", extra_pay: false, reconciles: true });
    expect(parts).toEqual(["100.00"]);
    expect(paiseAdjustment("100.00", ["100.00"]).adjustment).toBe("0.00");
  });

  it("assigns leave only to a saved package", () => {
    expect(leaveAssignment({ enabled: false, policyId: null, knownPackageIds: [] })).toEqual({ action: "remove", packageId: null });
    expect(() => leaveAssignment({ enabled: true, policyId: null, knownPackageIds: [] })).toThrow(HttpError);
    try {
      leaveAssignment({ enabled: true, policyId: "missing", knownPackageIds: ["pkg-1"] });
    } catch (error) {
      expect(error).toMatchObject({ status: 422, fields: { policy_id: "Choose a saved leave package." } });
    }
    expect(leaveAssignment({ enabled: true, policyId: "pkg-1", knownPackageIds: ["pkg-1"] })).toEqual({ action: "assign", packageId: "pkg-1" });
  });

  it("saves one mapping payload and rejects a cycle or a shared automatic target", () => {
    const existing = {
      rows: [{ id: "m1", name: "Floor", type: "aggregate", is_active: true, auto_run: true }] as MappingRow[],
      members: [
        { mapping_id: "m1", role: "source", staff_id: "s1", weight: null, employee_name: null },
        { mapping_id: "m1", role: "source", staff_id: "s2", weight: null, employee_name: null },
        { mapping_id: "m1", role: "target", staff_id: "s3", weight: "1", employee_name: null },
      ] as MappingMember[],
    };
    const saved = saveAttendanceMapping(existing, {
      name: "Split lab",
      type: "split",
      is_active: true,
      auto_run: false,
      sources: ["s4"],
      targets: [{ staff_id: "s5", weight: "0.4" }, { staff_id: "s6", weight: "0.6" }],
    });
    expect(saved.rows).toHaveLength(2);
    expect(saved.members.filter((member) => member.mapping_id === saved.savedId)).toHaveLength(3);
    expect(saved.members.some((member) => member.mapping_id === "m1")).toBe(true);
    expect(() => saveAttendanceMapping(existing, {
      type: "aggregate",
      sources: ["s3", "s4"],
      targets: [{ staff_id: "s1", weight: "1" }],
    })).toThrow(/cycle/);
    expect(() => saveAttendanceMapping(existing, {
      type: "aggregate",
      auto_run: true,
      sources: ["s7", "s8"],
      targets: [{ staff_id: "s3", weight: "1" }],
    })).toThrow(/automatic/);
  });

  it("keeps the other benefit kind and drops an invalid calendar day", () => {
    const merged = mergeBenefitSchedules(
      [{ kind: "bonus", rows: [{ title: "Old" }] }, { kind: "gratuity", rows: [{ title: "Stay" }] }],
      [{ kind: "bonus", rows: [] }],
    );
    expect(merged).toEqual([{ kind: "gratuity", rows: [{ title: "Stay" }] }, { kind: "bonus", rows: [] }]);
    expect(schedulePayDate(2098, 2, 31)).toBeNull();
    const view = benefitScheduleView(
      [{ kind: "bonus", rows: [{ title: "Leap", pay_month: 2, pay_day: 31 }, { title: "April", pay_month: 4, pay_day: 15 }] }],
      2098,
      "bonus",
      "policy-1",
    );
    expect(view.rows.map((row) => row.as_of)).toEqual(["2098-04-15"]);
    expect(view.policy_id).toBe("policy-1");
  });

  it("estimates bonus only from a saved percent and leaves missing facts pending", () => {
    const fact = { staff_id: "s1", employee_name: "Ada", employee_code: "E1", paid_days: "20", base_amount: "1000.00", joining_date: "2090-04-01", service_years: "8.00" };
    const pending = benefitRows({ kind: "bonus", facts: [{ ...fact, paid_days: null }], requiredDays: "15", percent: "8", cap: null, wageDays: null, monthDays: null });
    expect(pending[0]).toMatchObject({ eligible: null, amount: null });
    const estimate = benefitReport({
      kind: "bonus",
      facts: [fact],
      requiredDays: "15",
      percent: "8",
      cap: "50.00",
      wageDays: null,
      monthDays: null,
      policyId: "policy-1",
      currency: "INR",
      locked: false,
      asOf: "2098-06-30",
      installmentId: null,
    });
    expect(estimate.entries[0]).toMatchObject({ eligible: true, amount: "50.00", paid_days: "20" });
    expect(estimate.months).toEqual([]);
    const gratuity = benefitRows({ kind: "gratuity", facts: [fact], requiredDays: null, percent: null, cap: null, wageDays: null, monthDays: null });
    expect(gratuity[0].eligible).toBeNull();
    expect(PDF_UNICODE_MESSAGE).toContain("Unicode print renderer");
  });

  it("does not mark slips downloaded or call the fee payment client", () => {
    const source = readFileSync(new URL("../services/payroll-slice4.ts", import.meta.url), "utf8");
    expect(source).not.toContain("downloadedAt");
    expect(source).not.toContain("markDownloaded");
    expect(source).not.toContain("ensurePayrollDefaults");
    expect(source).not.toContain("prisma.payment");
    expect(source).toContain("prisma.payrollPayment");
  });

  it("exports PUT and leaves DELETE without a JSON body", () => {
    const catchAll = readFileSync(new URL("../../app/api/v1/payroll/[[...slug]]/route.ts", import.meta.url), "utf8");
    const handler = readFileSync(new URL("./route.ts", import.meta.url), "utf8");
    expect(catchAll).toContain("export const PUT");
    expect(handler).toContain('method === "POST" || method === "PUT" || method === "PATCH"');
    expect(handler).not.toContain('method === "DELETE"');
  });
});
