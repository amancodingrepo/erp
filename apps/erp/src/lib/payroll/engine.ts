import { createHash } from "crypto";
import { HttpError } from "@/lib/errors";

export function contentHash(value: unknown) {
  return createHash("sha256").update(stableString(value)).digest("hex");
}

export function stableString(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map((item) => stableString(item)).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, item]) => item !== undefined)
      .sort(([left], [right]) => left.localeCompare(right));
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${stableString(item)}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

export function fyStartYear(isoDate: string) {
  const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(isoDate);
  if (!match) {
    throw new HttpError(422, "validation_error", "Choose a valid date.", { effective_from: "Choose a valid date." });
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  return month >= 4 ? year : year - 1;
}

export function money(value: number) {
  return (Math.round((value + Number.EPSILON) * 100) / 100).toFixed(2);
}

export type IncrementPerson = {
  staff_id: string;
  employee_name: string | null;
  ctc: string | null;
  frequency?: string | null;
  mode?: string | null;
};

/** Salary mode stays GROSS or CTC. Day and daily are a pay frequency, not a third mode. */
export function salaryRevisionFields(body: {
  input_type?: unknown;
  type?: unknown;
  mode?: unknown;
  frequency?: unknown;
}) {
  const frequencyRaw = String(body.frequency || "").toLowerCase();
  const modeRaw = String(body.mode || "").toUpperCase();
  const frequency = frequencyRaw === "day" || frequencyRaw === "daily" || modeRaw === "DAILY" ? "day" : "month";
  const typed = String(body.input_type || body.type || "").toLowerCase();
  const type = typed || (modeRaw === "CTC" || modeRaw === "GROSS" ? modeRaw.toLowerCase() : "gross");
  if (type !== "ctc" && type !== "gross" && type !== "daily" && type !== "day") {
    throw new HttpError(422, "validation_error", "Choose a gross or CTC salary.", { input_type: "Choose a gross or CTC salary." });
  }
  return { mode: type === "ctc" ? "CTC" as const : "GROSS" as const, frequency: frequency as "day" | "month" };
}

export function storedSalaryFrequency(mode: string, lines: unknown): "day" | "month" {
  if (mode === "DAILY") return "day";
  if (lines && typeof lines === "object" && !Array.isArray(lines)) {
    const frequency = String((lines as { frequency?: unknown }).frequency || "").toLowerCase();
    if (frequency === "day" || frequency === "daily") return "day";
  }
  return "month";
}

function dailySalary(person: IncrementPerson) {
  const frequency = String(person.frequency || "").toLowerCase();
  return frequency === "daily" || frequency === "day" || person.mode === "DAILY";
}

export function previewIncrements(
  people: IncrementPerson[],
  input: { type?: string; value?: unknown; effective_from?: string },
) {
  const value = Number(input.value);
  if (input.type !== "percent" && input.type !== "fixed") {
    throw new HttpError(422, "validation_error", "Choose a fixed or percent increment.", { type: "Choose a fixed or percent increment." });
  }
  if (!Number.isFinite(value) || value <= 0) {
    throw new HttpError(422, "validation_error", "Enter a positive increment value.", { value: "Enter a positive increment value." });
  }
  fyStartYear(String(input.effective_from || ""));
  const daily = people.find((person) => dailySalary(person));
  if (daily) {
    throw new HttpError(422, "validation_error", "A daily-salary employee cannot be included in a bulk CTC increment.", { staff_id: daily.staff_id });
  }
  const rows = people.map((person) => {
    if (person.ctc == null || person.ctc === "") {
      throw new HttpError(422, "validation_error", "Save a CTC revision before a bulk increment.", { ctc: person.staff_id });
    }
    const current = Number(person.ctc);
    const next = input.type === "percent" ? current * (1 + value / 100) : current + value;
    return {
      staff_id: person.staff_id,
      employee_name: person.employee_name,
      old_ctc: money(current),
      new_ctc: money(next),
      effective_from: input.effective_from,
      type: input.type,
    };
  });
  return { rows, source_hash: contentHash(rows) };
}

export function assertIncrementApply(preview: { source_hash: string }, sourceHash: unknown) {
  if (preview.source_hash !== sourceHash) {
    throw new HttpError(409, "stale_preview", "Payroll settings changed. Review the increment again before applying it.");
  }
}

export type PreviewStaff = {
  id: string;
  name: string | null;
  revision: { mode: string; amount: string } | null;
  paidDays: string | null;
  wageRequired: boolean;
  wageReady: boolean;
};

export function previewPayroll(input: { policy: unknown; month: string; staff: PreviewStaff[] }) {
  if (!input.policy) {
    throw new HttpError(422, "validation_error", "Save a financial-year payroll policy before preview.", {
      policy: "Save a financial-year payroll policy before preview.",
    });
  }
  const issues: Array<{ staff_id: string; field: string; message: string }> = [];
  const entries = [];
  for (const person of input.staff) {
    if (!person.revision) {
      issues.push({ staff_id: person.id, field: "salary", message: "Save a gross or CTC salary revision first." });
      continue;
    }
    if (person.paidDays == null) {
      issues.push({ staff_id: person.id, field: "days", message: "Save salary days for this month first." });
      continue;
    }
    if (person.wageRequired && !person.wageReady) {
      issues.push({ staff_id: person.id, field: "wage", message: "Save a wage zone, skill, and rate before preview." });
      continue;
    }
    const gross = person.revision.mode === "GROSS" ? person.revision.amount : null;
    entries.push({
      staff_id: person.id,
      employee_name: person.name,
      gross,
      net: gross,
      deductions: null,
      paid_days: person.paidDays,
      currency: null,
    });
  }
  return {
    month: input.month,
    entries,
    issues,
    notices: [],
    candidate_staff_ids: entries.map((entry) => entry.staff_id),
    source_hash: contentHash({ month: input.month, entries, issues }),
  };
}

export type EntrySnapshot = {
  name: string | null;
  designation: string | null;
  department: string | null;
  bank: {
    bank_name: string | null;
    ifsc: string | null;
    account_number: string | null;
    account_holder: string | null;
    account_type: string | null;
    upi_id: string | null;
  };
};

export type LockableEntry = {
  status: string;
  gross: string | null;
  net: string | null;
  deductions: unknown;
  snapshot: EntrySnapshot | null;
  lockedAt: string | null;
};

export function lockPayrollEntry(entry: LockableEntry, profile: EntrySnapshot): LockableEntry {
  if (entry.status === "LOCKED") return entry;
  return {
    status: "LOCKED",
    gross: entry.gross,
    net: entry.net,
    deductions: entry.deductions,
    snapshot: profile,
    lockedAt: entry.lockedAt ?? new Date(0).toISOString(),
  };
}

export function rejectSnapshotEdit(entry: { status: string }) {
  if (entry.status === "LOCKED") {
    throw new HttpError(409, "snapshot_locked", "Locked payroll snapshots cannot be edited.");
  }
}

export type BankImportInput = {
  staff_id?: string | null;
  employee_code?: string | null;
  bank_name?: string | null;
  ifsc_code?: string | null;
  ifsc?: string | null;
  bank_account_number?: string | null;
  account_number?: string | null;
  bank_account_holder?: string | null;
  bank_account_type?: string | null;
  upi_id?: string | null;
};

export type PlannedBankRow = {
  staffId: string;
  bankName: string;
  ifsc: string;
  accountNumber: string;
  accountHolder: string | null;
  accountType: string | null;
  upiId: string | null;
  action: "write" | "skip";
};

export function planBankImport(
  rows: BankImportInput[],
  staff: Array<{ id: string; employeeId: string | null }>,
  existingStaffIds: Set<string>,
  overwriteExisting: boolean,
) {
  const byId = new Map(staff.map((person) => [person.id, person]));
  const byCode = new Map(staff.filter((person) => person.employeeId).map((person) => [person.employeeId as string, person]));
  const errors: string[] = [];
  const planned: PlannedBankRow[] = [];
  rows.forEach((row, index) => {
    const line = index + 1;
    const person = row.staff_id ? byId.get(row.staff_id) : row.employee_code ? byCode.get(String(row.employee_code)) : undefined;
    const accountNumber = accountText(row.bank_account_number ?? row.account_number);
    const ifsc = String(row.ifsc_code ?? row.ifsc ?? "").trim().toUpperCase();
    const bankName = String(row.bank_name ?? "").trim();
    if (!person) errors.push(`Row ${line}: employee was not found.`);
    if (!bankName) errors.push(`Row ${line}: enter a bank name.`);
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) errors.push(`Row ${line}: enter a valid 11-character IFSC code.`);
    if (!/^\d{6,34}$/.test(accountNumber)) errors.push(`Row ${line}: enter a 6–34 digit account number.`);
    if (!person || errors.some((error) => error.startsWith(`Row ${line}:`))) return;
    planned.push({
      staffId: person.id,
      bankName,
      ifsc,
      accountNumber,
      accountHolder: textOrNull(row.bank_account_holder),
      accountType: textOrNull(row.bank_account_type),
      upiId: textOrNull(row.upi_id),
      action: existingStaffIds.has(person.id) && !overwriteExisting ? "skip" : "write",
    });
  });
  if (errors.length) {
    throw new HttpError(422, "validation_error", errors[0], { rows: errors.join("\n") });
  }
  return {
    rows: planned,
    writes: planned.filter((row) => row.action === "write"),
    skipped: planned.filter((row) => row.action === "skip").length,
  };
}

export function accountText(value: unknown) {
  if (value == null) return "";
  return String(value);
}

function textOrNull(value: unknown) {
  const text = String(value ?? "").trim();
  return text ? text : null;
}

export type PolicySaveInput = {
  title?: string | null;
  fyStartYear: number;
  effectiveFrom?: string | null;
  contentHash?: string | null;
  lockedMonths?: string[];
};

export function assertPolicySave(
  existing: Array<{ title: string; fyStartYear: number; contentHash: string }>,
  incoming: PolicySaveInput,
) {
  const title = String(incoming.title ?? "").trim();
  if (!title) throw new HttpError(422, "validation_error", "Enter a policy title.", { title: "Enter a policy title." });
  if (incoming.effectiveFrom && !/^\d{4}-\d{2}-\d{2}$/.test(incoming.effectiveFrom)) {
    throw new HttpError(422, "validation_error", "Choose a valid effective date.", { effective_from: "Choose a valid effective date." });
  }
  const month = incoming.effectiveFrom?.slice(0, 7);
  if (month && incoming.lockedMonths?.includes(month)) {
    throw new HttpError(409, "locked_period", "That date falls in a locked payroll run.");
  }
  const same = existing.find((row) => row.fyStartYear === incoming.fyStartYear && row.title === title);
  if (!same) return title;
  if (incoming.contentHash && incoming.contentHash !== same.contentHash) {
    throw new HttpError(409, "stale_preview", "This policy changed. Load it again before saving.");
  }
  if (!incoming.contentHash) throw new HttpError(409, "conflict", "A payroll policy with this title already exists for the financial year.");
  return title;
}

export type JournalInput = {
  amount: string;
  method: string;
  externalReference: string | null;
  entryId: string | null;
  runId: string | null;
};

export function buildPayrollJournal(input: JournalInput) {
  return { kind: "payroll_journal" as const, ...input };
}

export async function recordExternalPayrollPayment(
  db: {
    createJournal: (row: ReturnType<typeof buildPayrollJournal>) => Promise<unknown>;
    createFeePayment?: (row: unknown) => Promise<unknown>;
  },
  input: JournalInput,
) {
  return db.createJournal(buildPayrollJournal(input));
}

export type ComponentProfile = {
  calculation: "fixed" | "percent" | null;
  base: "basic" | "gross" | null;
  value: string | null;
  rounding: string | null;
  primary_component: boolean;
  is_active: boolean;
  entry_mode: "day" | "month";
  archived_at: string | null;
};

export function emptyComponentProfile(): ComponentProfile {
  return {
    calculation: null,
    base: null,
    value: null,
    rounding: null,
    primary_component: false,
    is_active: true,
    entry_mode: "month",
    archived_at: null,
  };
}

export function componentProfileFrom(body: Record<string, unknown>, existing?: ComponentProfile | null): ComponentProfile {
  const prior = existing ?? emptyComponentProfile();
  const sent = body.calculation;
  let calculation = prior.calculation;
  if (sent !== undefined) {
    if (sent == null || sent === "") calculation = null;
    else if (sent === "fixed" || sent === "percent") calculation = sent;
    else throw new HttpError(422, "validation_error", "Choose a fixed amount or a percentage.", { calculation: "Choose a fixed amount or a percentage." });
  }
  let value = prior.value;
  if (body.value !== undefined) {
    if (body.value == null || body.value === "") value = null;
    else {
      const number = Number(body.value);
      if (!Number.isFinite(number) || number < 0) {
        throw new HttpError(422, "validation_error", "Enter a component value.", { value: "Enter a component value." });
      }
      if (calculation === "percent" && number > 100) {
        throw new HttpError(422, "validation_error", "Enter a percentage up to 100.", { value: "Enter a percentage up to 100." });
      }
      value = calculation === "percent" ? String(number) : money(number);
    }
  }
  const baseSent = body.base;
  const base = calculation === "fixed"
    ? "gross"
    : calculation === "percent"
      ? (baseSent === "basic" || (baseSent === undefined && prior.base === "basic") ? "basic" : "gross")
      : prior.base;
  const rounding = body.rounding === undefined ? prior.rounding : (String(body.rounding ?? "").trim() || null);
  return {
    calculation,
    base: calculation ? base : null,
    value,
    rounding,
    primary_component: body.primary_component === undefined ? prior.primary_component : Boolean(body.primary_component),
    is_active: body.is_active === undefined ? prior.is_active : Boolean(body.is_active),
    entry_mode: body.entry_mode === undefined ? prior.entry_mode : String(body.entry_mode).toLowerCase() === "day" ? "day" : "month",
    archived_at: prior.archived_at,
  };
}

export function archiveComponentProfile(profile: ComponentProfile, assigned: boolean) {
  if (profile.archived_at) return profile;
  if (assigned) {
    throw new HttpError(409, "conflict", "Components applied to employees or used in saved earning or deduction entries cannot be archived.");
  }
  return { ...profile, archived_at: new Date().toISOString() };
}

export function restoreComponentProfile(profile: ComponentProfile, nameTaken: boolean) {
  if (!profile.archived_at) return profile;
  if (nameTaken) {
    throw new HttpError(409, "conflict", "An unarchived component already uses this name.");
  }
  return { ...profile, archived_at: null };
}

export function componentNameTaken(names: string[], name: string) {
  const wanted = name.trim().toLowerCase();
  return names.some((item) => item.trim().toLowerCase() === wanted);
}

export type AssignmentRule = {
  calculation: "fixed" | "percent" | null;
  base: "basic" | "gross" | null;
  value: string | null;
  amount: string;
};

export function assignmentRule(body: { calculation?: unknown; base?: unknown; value?: unknown }): AssignmentRule {
  if (body.calculation == null || body.calculation === "") {
    return { calculation: null, base: null, value: null, amount: "0.00" };
  }
  const calculation = String(body.calculation);
  if (calculation !== "fixed" && calculation !== "percent") {
    throw new HttpError(422, "validation_error", "Choose a fixed amount or a percentage.", { calculation: "Choose a fixed amount or a percentage." });
  }
  const number = Number(body.value);
  if (!Number.isFinite(number) || number <= 0 || (calculation === "percent" && number > 100)) {
    throw new HttpError(422, "validation_error", "Enter an amount above zero or a percentage up to 100.", { value: "Enter an amount above zero or a percentage up to 100." });
  }
  const value = calculation === "percent" ? String(number) : money(number);
  return {
    calculation,
    base: calculation === "percent" && body.base === "basic" ? "basic" : "gross",
    value,
    amount: calculation === "percent" ? money(Math.min(number, 9999999999)) : value,
  };
}

export type PaymentReversal = { reason: string; reversed_at: string };

export function paymentReversal(existing: PaymentReversal | null, reason: unknown, at = new Date().toISOString()): PaymentReversal {
  if (existing) return existing;
  const text = String(reason ?? "").trim();
  if (text.length < 3 || text.length > 500) {
    throw new HttpError(422, "validation_error", "Enter a reason for the reversal.", { reason: "Enter a reason for the reversal." });
  }
  return { reason: text, reversed_at: at };
}

const WAGE_LABELS = new Set(["PF only", "Both — PF + salary day conversion", "pf_only", "salary_pf"]);
const LEGACY_WAGE_MODES = new Set(["PF only", "Both — PF + salary day conversion"]);

export function wageModeRequired(document: unknown) {
  if (!document || typeof document !== "object") return false;
  const record = document as { wage_mode?: unknown; values?: { wage_mode?: unknown }; wage_rules?: { enabled?: unknown; mode?: unknown } };
  const rules = record.wage_rules;
  if (rules && typeof rules === "object") {
    return rules.enabled === true && typeof rules.mode === "string" && WAGE_LABELS.has(rules.mode);
  }
  const mode = record.wage_mode ?? record.values?.wage_mode;
  return typeof mode === "string" && LEGACY_WAGE_MODES.has(mode);
}
