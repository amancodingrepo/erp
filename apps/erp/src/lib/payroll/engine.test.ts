import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HttpError } from "@/lib/errors";
import {
  accountText,
  assertIncrementApply,
  lockPayrollEntry,
  planBankImport,
  previewIncrements,
  previewPayroll,
  archiveComponentProfile,
  assignmentRule,
  componentNameTaken,
  componentProfileFrom,
  emptyComponentProfile,
  paymentReversal,
  recordExternalPayrollPayment,
  rejectSnapshotEdit,
  restoreComponentProfile,
  salaryRevisionFields,
  storedSalaryFrequency,
} from "./engine";

const profile = {
  name: "Ada Lovelace",
  designation: "Teacher",
  department: "Science",
  bank: { bank_name: "Bank", ifsc: "HDFC0001234", account_number: "000123456789", account_holder: "Ada", account_type: null, upi_id: null },
};

describe("payroll record rules", () => {
  it("blocks preview when no financial-year policy is saved", () => {
    expect(() => previewPayroll({ policy: null, month: "2026-12", staff: [] })).toThrow(HttpError);
    try {
      previewPayroll({ policy: null, month: "2026-12", staff: [] });
    } catch (error) {
      expect(error).toMatchObject({ status: 422, fields: { policy: expect.stringMatching(/policy/i) } });
    }
  });

  it("keeps the locked snapshot and amounts on a second lock", () => {
    const draft = { status: "DRAFT", gross: "100.00", net: "100.00", deductions: null, snapshot: null, lockedAt: null };
    const locked = lockPayrollEntry(draft, profile);
    const again = lockPayrollEntry(locked, { ...profile, name: "Changed Name" });
    expect(again).toBe(locked);
    expect(again.gross).toBe("100.00");
    expect(again.net).toBe("100.00");
    expect(again.snapshot?.name).toBe("Ada Lovelace");
    expect(() => rejectSnapshotEdit(again)).toThrow(HttpError);
  });

  it("does not create a fee payment when a payroll journal is recorded", async () => {
    let feeCalls = 0;
    const saved = await recordExternalPayrollPayment(
      {
        createJournal: async (row) => row,
        createFeePayment: async () => {
          feeCalls += 1;
          return { id: "fee" };
        },
      },
      { amount: "10.00", method: "BANK_TRANSFER", externalReference: "EXT-1", entryId: "entry", runId: "run" },
    );
    expect(feeCalls).toBe(0);
    expect(saved).toMatchObject({ kind: "payroll_journal", externalReference: "EXT-1" });
    const source = readFileSync(new URL("./engine.ts", import.meta.url), "utf8");
    expect(source).not.toContain("prisma.payment");
    expect(source).not.toContain("ensurePayrollDefaults");
    const records = readFileSync(new URL("../services/payroll-records.ts", import.meta.url), "utf8");
    expect(records).not.toContain("prisma.payment");
    expect(records).not.toContain("ensurePayrollDefaults");
  });

  it("archives an unused component, blocks an assigned one, and restores without a name clash", () => {
    const profile = componentProfileFrom({ calculation: "percent", base: "gross", value: "40", primary_component: true, rounding: "rupee" });
    expect(profile).toMatchObject({ calculation: "percent", base: "gross", value: "40", primary_component: true, is_active: true, archived_at: null });
    const archived = archiveComponentProfile(profile, false);
    expect(archived.archived_at).toEqual(expect.any(String));
    expect(archiveComponentProfile(archived, true)).toBe(archived);
    expect(() => archiveComponentProfile(emptyComponentProfile(), true)).toThrow(/cannot be archived/);
    expect(() => restoreComponentProfile(archived, true)).toThrow(/already uses this name/);
    expect(restoreComponentProfile(archived, false).archived_at).toBeNull();
    expect(componentNameTaken(["Basic"], " basic ")).toBe(true);
    expect(assignmentRule({ calculation: null, value: null })).toEqual({ calculation: null, base: null, value: null, amount: "0.00" });
    expect(assignmentRule({ calculation: "percent", base: "basic", value: "12.5" })).toMatchObject({ calculation: "percent", base: "basic", value: "12.5" });
    expect(() => assignmentRule({ calculation: "percent", value: 0 })).toThrow(/above zero/);
  });

  it("reverses a payroll journal once and does not invent a second payment", () => {
    expect(() => paymentReversal(null, "no")).toThrow(/reason/);
    const first = paymentReversal(null, "  Wrong account  ", "2026-12-04T00:00:00.000Z");
    expect(first).toEqual({ reason: "Wrong account", reversed_at: "2026-12-04T00:00:00.000Z" });
    expect(paymentReversal(first, "Another reason", "2026-12-05T00:00:00.000Z")).toBe(first);
  });

  it("rejects a zero increment and a stale apply hash", () => {
    expect(() => previewIncrements([{ staff_id: "s", employee_name: "Ada", ctc: "100.00" }], { type: "fixed", value: 0, effective_from: "2026-04-01" })).toThrow(/positive increment/);
    expect(() => previewIncrements([{ staff_id: "s", employee_name: "Ada", ctc: "100.00", mode: "DAILY" }], { type: "percent", value: 10, effective_from: "2026-04-01" })).toThrow(/daily-salary/);
    expect(() => previewIncrements([{ staff_id: "s", employee_name: "Ada", ctc: "100.00", frequency: "day" }], { type: "percent", value: 10, effective_from: "2026-04-01" })).toThrow(/daily-salary/);
    expect(salaryRevisionFields({ frequency: "daily", input_type: "gross" })).toEqual({ mode: "GROSS", frequency: "day" });
    expect(salaryRevisionFields({ frequency: "day", input_type: "ctc" })).toEqual({ mode: "CTC", frequency: "day" });
    expect(salaryRevisionFields({ mode: "DAILY" })).toEqual({ mode: "GROSS", frequency: "day" });
    expect(salaryRevisionFields({ input_type: "ctc" })).toEqual({ mode: "CTC", frequency: "month" });
    expect(storedSalaryFrequency("GROSS", { frequency: "day", components: [] })).toBe("day");
    expect(storedSalaryFrequency("DAILY", [])).toBe("day");
    expect(() => salaryRevisionFields({ input_type: "net" })).toThrow(/gross or CTC/);
    const preview = previewIncrements([{ staff_id: "s", employee_name: "Ada", ctc: "100.00" }], { type: "fixed", value: 25, effective_from: "2026-04-01" });
    expect(preview.rows[0].new_ctc).toBe("125.00");
    expect(() => assertIncrementApply(preview, "stale")).toThrow(/Review the increment/);
  });

  it("keeps leading zeros in a bank account and writes nothing when a row is bad", () => {
    expect(accountText("000123456789")).toBe("000123456789");
    const planned = planBankImport(
      [{ employee_code: "E1", bank_name: "Bank", ifsc_code: "HDFC0001234", bank_account_number: "000123456789" }],
      [{ id: "s1", employeeId: "E1" }],
      new Set(),
      false,
    );
    expect(planned.writes[0].accountNumber).toBe("000123456789");
    expect(() => planBankImport(
      [
        { employee_code: "E1", bank_name: "Bank", ifsc_code: "HDFC0001234", bank_account_number: "000123456789" },
        { employee_code: "MISSING", bank_name: "Bank", ifsc_code: "HDFC0001234", bank_account_number: "000123456789" },
      ],
      [{ id: "s1", employeeId: "E1" }],
      new Set(),
      false,
    )).toThrow(/not found/);
  });
});
