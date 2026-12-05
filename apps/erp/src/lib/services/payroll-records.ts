import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { HttpError, notFound } from "@/lib/errors";
import {
  archiveComponentProfile,
  assertIncrementApply,
  assertPolicySave,
  assignmentRule,
  componentNameTaken,
  componentProfileFrom,
  contentHash,
  emptyComponentProfile,
  fyStartYear,
  lockPayrollEntry,
  money,
  paymentReversal,
  planBankImport,
  previewIncrements,
  previewPayroll,
  recordExternalPayrollPayment,
  restoreComponentProfile,
  salaryRevisionFields,
  storedSalaryFrequency,
  wageModeRequired,
  type AssignmentRule,
  type ComponentProfile,
  type EntrySnapshot,
  type LockableEntry,
  type PaymentReversal,
} from "@/lib/payroll/engine";
import { equivalentDaysAudit, mergeBenefitSchedules, paiseAdjustment, storedWageRules, wageAuditRecord, wageRulesFromDocument } from "@/lib/payroll/slice4";

// Slice 2 records. This file does not seed statutory rates and does not write fee payments.

const BANK_MASTERS = "payroll.bankMasters";
const COMPONENT_PROFILES = "payroll.componentProfiles";
const ASSIGNMENT_RULES = "payroll.assignmentRules";
const PAYMENT_REVERSALS = "payroll.paymentReversals";

type Body = Record<string, unknown>;

function isoDate(value: Date | null | undefined) {
  if (!value) return null;
  return value.toISOString().slice(0, 10);
}

function dateOnly(iso: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    throw new HttpError(422, "validation_error", "Choose a valid date.", { effective_from: "Choose a valid date." });
  }
  return new Date(`${iso}T00:00:00.000Z`);
}

function monthParts(value: unknown) {
  const match = /^(\d{4})-(\d{2})/.exec(String(value || ""));
  if (!match) throw new HttpError(422, "validation_error", "Choose a payroll month.", { month: "Choose a payroll month." });
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) {
    throw new HttpError(422, "validation_error", "Choose a payroll month.", { month: "Choose a payroll month." });
  }
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    year,
    month,
    iso: `${match[1]}-${match[2]}-01`,
    end: `${match[1]}-${match[2]}-${String(last).padStart(2, "0")}`,
  };
}

function personName(staff: { firstName: string; lastName: string | null }) {
  return [staff.firstName, staff.lastName].filter(Boolean).join(" ").trim() || null;
}

function decimalOrNull(value: unknown, field: string) {
  if (value == null || value === "") return null;
  const number = Number(value);
  if (!Number.isFinite(number)) {
    throw new HttpError(422, "validation_error", "Enter a valid number.", { [field]: "Enter a valid number." });
  }
  return new Prisma.Decimal(money(number));
}

function text(value: unknown) {
  const trimmed = String(value ?? "").trim();
  return trimmed || null;
}

function asJson(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value ?? null)) as Prisma.InputJsonValue;
}

function rows<T>(value: T[]) {
  return value;
}

async function campusPeople(campusId: string) {
  return prisma.staff.findMany({
    where: { campusId },
    include: { department: true, designation: true, bank: true },
    orderBy: { firstName: "asc" },
  });
}

async function oneStaff(campusId: string, staffId: string) {
  const staff = await prisma.staff.findFirst({
    where: { id: staffId, campusId },
    include: { department: true, designation: true, bank: true },
  });
  if (!staff) throw notFound("employee");
  return staff;
}

function revisionPayload(body: Body, existingLines?: unknown) {
  const fields = salaryRevisionFields(body);
  const components = Array.isArray(body.lines)
    ? body.lines
    : existingLines && typeof existingLines === "object" && !Array.isArray(existingLines) && Array.isArray((existingLines as Body).components)
      ? (existingLines as Body).components
      : [];
  return { mode: fields.mode, lines: { frequency: fields.frequency, components } };
}

function presentRevision(row: {
  id: string;
  staffId: string;
  effectiveFrom: Date;
  mode: string;
  amount: Prisma.Decimal;
  lines?: Prisma.JsonValue;
  reason: string | null;
  notes: string | null;
  staff?: { firstName: string; lastName: string | null; employeeId: string };
}) {
  const amount = row.amount.toString();
  const frequency = storedSalaryFrequency(row.mode, row.lines);
  const grossMode = row.mode === "GROSS" || row.mode === "DAILY";
  return {
    id: row.id,
    staff_id: row.staffId,
    employee_name: row.staff ? personName(row.staff) : null,
    employee_code: row.staff?.employeeId ?? null,
    effective_from: isoDate(row.effectiveFrom),
    input_type: row.mode === "CTC" ? "ctc" : "gross",
    frequency,
    input_amount: amount,
    gross_amount: grossMode ? amount : null,
    gross: grossMode ? amount : null,
    ctc: row.mode === "CTC" ? amount : null,
    reason: row.reason,
    notes: row.notes,
  };
}

function presentBank(staff: {
  id: string;
  employeeId: string;
  firstName: string;
  lastName: string | null;
  departmentId: string | null;
  bank: {
    bankName: string | null;
    ifsc: string | null;
    accountNumber: string | null;
    accountHolder: string | null;
    accountType: string | null;
    upiId: string | null;
  } | null;
}) {
  return {
    id: staff.bank ? staff.id : null,
    staff_id: staff.id,
    employee_code: staff.employeeId,
    employee_name: personName(staff),
    name: personName(staff),
    department_id: staff.departmentId,
    bank_name: staff.bank?.bankName ?? null,
    ifsc_code: staff.bank?.ifsc ?? null,
    bank_account_number: staff.bank?.accountNumber ?? null,
    bank_account_holder: staff.bank?.accountHolder ?? null,
    bank_account_type: staff.bank?.accountType ?? null,
    upi_id: staff.bank?.upiId ?? null,
  };
}

async function listKind(campusId: string, kind: string) {
  if (kind === "bank") {
    const people = await campusPeople(campusId);
    return people.map(presentBank);
  }
  if (kind === "employees") {
    const people = await prisma.staff.findMany({
      where: { campusId },
      include: { salaryDays: { where: { year: 0, month: 0 } } },
      orderBy: { firstName: "asc" },
    });
    return people.map((staff) => {
      const setup = staff.salaryDays[0];
      return {
        id: setup?.id ?? null,
        staff_id: staff.id,
        employee_name: personName(staff),
        employee_code: staff.employeeId,
        basis: setup?.basis ?? null,
        fixed_salary: setup?.fixedSalary ?? null,
        pf_enabled: null,
        esi_enabled: null,
        bonus_enabled: null,
        gratuity_enabled: null,
      };
    });
  }
  if (kind === "days") {
    const days = await prisma.salaryDay.findMany({
      where: { campusId, NOT: { year: 0, month: 0 } },
      include: { staff: true },
      orderBy: [{ year: "desc" }, { month: "desc" }],
    });
    return days.map((row) => ({
      id: row.id,
      staff_id: row.staffId,
      employee_name: personName(row.staff),
      month: `${row.year}-${String(row.month).padStart(2, "0")}`,
      paid_days: row.paidDays?.toString() ?? null,
      overtime_hours: row.overtimeHours?.toString() ?? null,
      tds_amount: row.tdsAmount?.toString() ?? null,
      reason: row.reason,
    }));
  }
  if (kind === "revisions" || kind === "salary") {
    const revisions = await prisma.salaryRevision.findMany({
      where: { campusId },
      include: { staff: true },
      orderBy: { effectiveFrom: "desc" },
    });
    return revisions.map(presentRevision);
  }
  if (kind === "components" || kind === "deductions") {
    const elements = await prisma.payElement.findMany({
      where: { campusId, ...(kind === "deductions" ? { kind: "DEDUCTION" as const } : {}) },
      orderBy: { name: "asc" },
    });
    const profiles = await readComponentProfiles(campusId);
    return elements.map((row) => presentComponent(row, profiles[row.id]));
  }
  if (kind === "bankMasters") return readBankMasters(campusId);
  if (kind === "assignments") {
    const [lines, rules] = await Promise.all([
      prisma.staffPayStructure.findMany({
        where: { staff: { campusId } },
        include: { element: true, staff: true },
      }),
      readAssignmentRules(campusId),
    ]);
    return lines.map((line) => presentAssignment(line, rules[assignmentKey(line.staffId, line.elementId)]));
  }
  return [];
}

async function readBankMasters(campusId: string) {
  const row = await prisma.setting.findUnique({ where: { campusId_key: { campusId, key: BANK_MASTERS } } });
  const value = row?.value;
  return Array.isArray(value) ? value : [];
}

async function writeBankMasters(campusId: string, masters: unknown[]) {
  await prisma.setting.upsert({
    where: { campusId_key: { campusId, key: BANK_MASTERS } },
    create: { campusId, key: BANK_MASTERS, value: asJson(masters) },
    update: { value: asJson(masters) },
  });
  return masters;
}

async function readJsonSetting(campusId: string, key: string) {
  const row = await prisma.setting.findUnique({ where: { campusId_key: { campusId, key } } });
  const value = row?.value;
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

async function writeJsonSetting(campusId: string, key: string, value: Record<string, unknown>) {
  await prisma.setting.upsert({
    where: { campusId_key: { campusId, key } },
    create: { campusId, key, value: asJson(value) },
    update: { value: asJson(value) },
  });
}

function asProfile(value: unknown): ComponentProfile {
  if (!value || typeof value !== "object" || Array.isArray(value)) return emptyComponentProfile();
  return { ...emptyComponentProfile(), ...(value as ComponentProfile) };
}

async function readComponentProfiles(campusId: string) {
  const stored = await readJsonSetting(campusId, COMPONENT_PROFILES);
  return Object.fromEntries(Object.entries(stored).map(([id, value]) => [id, asProfile(value)]));
}

async function writeComponentProfile(campusId: string, id: string, profile: ComponentProfile) {
  const stored = await readJsonSetting(campusId, COMPONENT_PROFILES);
  stored[id] = profile;
  await writeJsonSetting(campusId, COMPONENT_PROFILES, stored);
}

function presentComponent(row: { id: string; name: string; code: string; kind: string; isStatutory: boolean }, profile?: ComponentProfile) {
  const saved = profile ?? emptyComponentProfile();
  return {
    id: row.id,
    name: row.name,
    label: row.name,
    code: row.code,
    type: row.kind === "DEDUCTION" ? "deduction" : "earning",
    is_statutory: row.isStatutory,
    calculation: saved.calculation,
    base: saved.base,
    value: saved.value,
    rounding: saved.rounding,
    primary_component: saved.primary_component,
    is_active: saved.is_active,
    entry_mode: saved.entry_mode,
    archived_at: saved.archived_at,
  };
}

function assignmentKey(staffId: string, componentId: string) {
  return `${staffId}:${componentId}`;
}

async function readAssignmentRules(campusId: string) {
  const stored = await readJsonSetting(campusId, ASSIGNMENT_RULES);
  const rules: Record<string, AssignmentRule> = {};
  for (const [key, value] of Object.entries(stored)) {
    if (!value || typeof value !== "object" || Array.isArray(value)) continue;
    const rule = value as AssignmentRule;
    rules[key] = {
      calculation: rule.calculation === "fixed" || rule.calculation === "percent" ? rule.calculation : null,
      base: rule.base === "basic" || rule.base === "gross" ? rule.base : null,
      value: rule.value == null ? null : String(rule.value),
      amount: rule.amount || "0.00",
    };
  }
  return rules;
}

async function writeAssignmentRule(campusId: string, key: string, rule: AssignmentRule | null) {
  const stored = await readJsonSetting(campusId, ASSIGNMENT_RULES);
  if (rule) stored[key] = rule;
  else delete stored[key];
  await writeJsonSetting(campusId, ASSIGNMENT_RULES, stored);
}

function presentAssignment(
  line: { id: string; staffId: string; elementId: string; amount: Prisma.Decimal; element: { kind: string }; staff: { firstName: string; lastName: string | null; employeeId: string } },
  rule?: AssignmentRule,
) {
  const saved = rule ?? { calculation: "fixed" as const, base: "gross" as const, value: line.amount.toString(), amount: line.amount.toString() };
  const inherit = saved.calculation == null;
  return {
    id: line.id,
    staff_id: line.staffId,
    component_id: line.elementId,
    employee_name: personName(line.staff),
    employee_code: line.staff.employeeId,
    amount: inherit ? null : line.amount.toString(),
    type: line.element.kind === "DEDUCTION" ? "deduction" : "earning",
    calculation: inherit ? null : saved.calculation,
    base: inherit ? null : saved.base,
    value: inherit ? null : saved.value,
  };
}

async function readPaymentReversals(campusId: string) {
  const stored = await readJsonSetting(campusId, PAYMENT_REVERSALS);
  const reversals: Record<string, PaymentReversal> = {};
  for (const [id, value] of Object.entries(stored)) {
    if (!value || typeof value !== "object" || Array.isArray(value)) continue;
    const row = value as PaymentReversal;
    if (row.reason && row.reversed_at) reversals[id] = { reason: String(row.reason), reversed_at: String(row.reversed_at) };
  }
  return reversals;
}

export async function reversedPaymentIds(campusId: string) {
  return new Set(Object.keys(await readPaymentReversals(campusId)));
}

async function saveBank(campusId: string, body: Body) {
  const staffId = String(body.staff_id || "");
  await oneStaff(campusId, staffId);
  const plan = planBankImport([body], [{ id: staffId, employeeId: null }], new Set(), true);
  const row = plan.writes[0];
  if (!row) throw new HttpError(422, "validation_error", "Enter the bank details.", { bank_name: "Enter the bank details." });
  const saved = await prisma.staffBank.upsert({
    where: { staffId },
    create: {
      campusId,
      staffId,
      bankName: row.bankName,
      ifsc: row.ifsc,
      accountNumber: row.accountNumber,
      accountHolder: row.accountHolder,
      accountType: row.accountType,
      upiId: row.upiId,
    },
    update: {
      bankName: row.bankName,
      ifsc: row.ifsc,
      accountNumber: row.accountNumber,
      accountHolder: row.accountHolder,
      accountType: row.accountType,
      upiId: row.upiId,
    },
  });
  return { id: saved.staffId, staff_id: saved.staffId };
}

async function saveSetup(campusId: string, body: Body) {
  const staff = await oneStaff(campusId, String(body.staff_id || ""));
  const saved = await prisma.salaryDay.upsert({
    where: { staffId_year_month: { staffId: staff.id, year: 0, month: 0 } },
    create: {
      campusId,
      staffId: staff.id,
      year: 0,
      month: 0,
      basis: text(body.basis),
      fixedSalary: body.fixed_salary == null ? null : Boolean(body.fixed_salary),
    },
    update: {
      basis: text(body.basis),
      fixedSalary: body.fixed_salary == null ? null : Boolean(body.fixed_salary),
    },
  });
  return { id: saved.id, staff_id: staff.id };
}

async function saveDays(campusId: string, body: Body) {
  const staff = await oneStaff(campusId, String(body.staff_id || ""));
  const month = monthParts(body.month);
  const saved = await prisma.salaryDay.upsert({
    where: { staffId_year_month: { staffId: staff.id, year: month.year, month: month.month } },
    create: {
      campusId,
      staffId: staff.id,
      year: month.year,
      month: month.month,
      paidDays: decimalOrNull(body.paid_days, "paid_days"),
      overtimeHours: decimalOrNull(body.overtime_hours, "overtime_hours"),
      tdsAmount: decimalOrNull(body.tds_amount, "tds_amount"),
      reason: text(body.reason),
    },
    update: {
      paidDays: decimalOrNull(body.paid_days, "paid_days"),
      overtimeHours: decimalOrNull(body.overtime_hours, "overtime_hours"),
      tdsAmount: decimalOrNull(body.tds_amount, "tds_amount"),
      reason: text(body.reason),
    },
  });
  return { id: saved.id, staff_id: staff.id };
}

async function saveRevision(campusId: string, body: Body) {
  const staff = await oneStaff(campusId, String(body.staff_id || ""));
  const revision = revisionPayload(body);
  const amount = decimalOrNull(body.input_amount ?? body.amount, "input_amount");
  if (!amount) throw new HttpError(422, "validation_error", "Enter a salary amount.", { input_amount: "Enter a salary amount." });
  const effective = dateOnly(String(body.effective_from || ""));
  const saved = await prisma.salaryRevision.create({
    data: {
      campusId,
      staffId: staff.id,
      effectiveFrom: effective,
      mode: revision.mode,
      amount,
      lines: asJson(revision.lines),
      reason: text(body.reason),
      notes: text(body.notes),
    },
  });
  return { id: saved.id, staff_id: staff.id };
}

async function saveComponent(campusId: string, body: Body) {
  const name = text(body.name);
  if (!name) throw new HttpError(422, "validation_error", "Enter a component name.", { name: "Enter a component name." });
  const profiles = await readComponentProfiles(campusId);
  const existing = await prisma.payElement.findMany({ where: { campusId }, select: { id: true, name: true } });
  const activeNames = existing.filter((row) => !profiles[row.id]?.archived_at).map((row) => row.name);
  if (componentNameTaken(activeNames, name)) {
    throw new HttpError(409, "conflict", "An unarchived component already uses this name.");
  }
  const kind = String(body.type || "earning").toLowerCase() === "deduction" ? "DEDUCTION" : "EARNING";
  const profile = componentProfileFrom(body);
  const base = name.toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 24) || "COMPONENT";
  const code = `${base}_${contentHash(name).slice(0, 6).toUpperCase()}`;
  const saved = await prisma.payElement.create({
    data: { campusId, name, code, kind, isStatutory: false },
  });
  await writeComponentProfile(campusId, saved.id, profile);
  return presentComponent(saved, profile);
}

async function saveAssignment(campusId: string, body: Body) {
  const staff = await oneStaff(campusId, String(body.staff_id || ""));
  const element = await prisma.payElement.findFirst({ where: { id: String(body.component_id || ""), campusId } });
  if (!element) throw notFound("component");
  const rule = assignmentRule(body);
  const saved = await prisma.staffPayStructure.upsert({
    where: { staffId_elementId: { staffId: staff.id, elementId: element.id } },
    create: { staffId: staff.id, elementId: element.id, amount: new Prisma.Decimal(rule.amount) },
    update: { amount: new Prisma.Decimal(rule.amount) },
  });
  await writeAssignmentRule(campusId, assignmentKey(staff.id, element.id), rule);
  return { id: saved.id, staff_id: staff.id, component_id: element.id };
}

async function saveBankMaster(campusId: string, body: Body, id?: string) {
  const masters = await readBankMasters(campusId);
  const next = {
    id: id || contentHash({ name: body.bank_name, at: masters.length, nonce: contentHash(body) }).slice(0, 24),
    bank_code: text(body.bank_code),
    bank_name: text(body.bank_name),
    branch_name: text(body.branch_name),
    ifsc_code: text(body.ifsc_code)?.toUpperCase() ?? null,
    created_on: new Date().toISOString().slice(0, 10),
    archived_at: null as string | null,
  };
  if (!next.bank_name) throw new HttpError(422, "validation_error", "Enter a bank name.", { bank_name: "Enter a bank name." });
  const index = masters.findIndex((row) => row && typeof row === "object" && (row as Body).id === next.id);
  const copy = [...masters];
  if (index >= 0) copy[index] = { ...(masters[index] as object), ...next, created_on: (masters[index] as Body).created_on || next.created_on };
  else copy.push(next);
  await writeBankMasters(campusId, copy);
  return next;
}

async function saveRecord(campusId: string, kind: string, body: Body) {
  if (kind === "bank") return saveBank(campusId, body);
  if (kind === "employees") return saveSetup(campusId, body);
  if (kind === "days") return saveDays(campusId, body);
  if (kind === "revisions" || kind === "salary") return saveRevision(campusId, body);
  if (kind === "components" || kind === "deductions") return saveComponent(campusId, body);
  if (kind === "assignments") return saveAssignment(campusId, body);
  if (kind === "bankMasters") return saveBankMaster(campusId, body);
  throw notFound("payroll record");
}

async function patchRecord(campusId: string, kind: string, id: string, body: Body) {
  if (kind === "components" || kind === "deductions") {
    const current = await prisma.payElement.findFirst({ where: { id, campusId } });
    if (!current) throw notFound("component");
    const name = body.name === undefined ? current.name : text(body.name);
    if (!name) throw new HttpError(422, "validation_error", "Enter a component name.", { name: "Enter a component name." });
    const profiles = await readComponentProfiles(campusId);
    const profile = componentProfileFrom(body, profiles[id]);
    if (!profile.archived_at) {
      const others = await prisma.payElement.findMany({ where: { campusId, NOT: { id } }, select: { id: true, name: true } });
      const activeNames = others.filter((row) => !profiles[row.id]?.archived_at).map((row) => row.name);
      if (componentNameTaken(activeNames, name)) {
        throw new HttpError(409, "conflict", "An unarchived component already uses this name.");
      }
    }
    const saved = await prisma.payElement.update({
      where: { id },
      data: {
        name,
        ...(body.type ? { kind: String(body.type).toLowerCase() === "deduction" ? "DEDUCTION" : "EARNING" } : {}),
      },
    });
    await writeComponentProfile(campusId, id, profile);
    return presentComponent(saved, profile);
  }
  if (kind === "revisions" || kind === "salary") {
    const existing = await prisma.salaryRevision.findFirst({ where: { id, campusId } });
    if (!existing) throw notFound("revision");
    const fields = body.input_type != null || body.type != null || body.mode != null || body.frequency != null || Array.isArray(body.lines)
      ? revisionPayload({
        input_type: body.input_type ?? (existing.mode === "CTC" ? "ctc" : "gross"),
        mode: body.mode,
        frequency: body.frequency ?? storedSalaryFrequency(existing.mode, existing.lines),
        lines: body.lines,
      }, existing.lines)
      : null;
    const saved = await prisma.salaryRevision.update({
      where: { id },
      data: {
        ...(body.effective_from ? { effectiveFrom: dateOnly(String(body.effective_from)) } : {}),
        ...(body.input_amount != null || body.amount != null ? { amount: decimalOrNull(body.input_amount ?? body.amount, "input_amount") ?? undefined } : {}),
        ...(fields ? { mode: fields.mode, lines: asJson(fields.lines) } : {}),
        ...(body.reason !== undefined ? { reason: text(body.reason) } : {}),
        ...(body.notes !== undefined ? { notes: text(body.notes) } : {}),
      },
    });
    return { id: saved.id };
  }
  if (kind === "bankMasters") return saveBankMaster(campusId, body, id);
  throw notFound("payroll record");
}

async function importKind(campusId: string, kind: string, body: Body) {
  const input = Array.isArray(body.rows) ? (body.rows as Body[]) : [];
  const preview = body.preview === true;
  const overwrite = body.overwrite_existing === true;
  if (kind === "bank") {
    const people = await prisma.staff.findMany({ where: { campusId }, select: { id: true, employeeId: true, bank: { select: { staffId: true } } } });
    const plan = planBankImport(input, people, new Set(people.filter((person) => person.bank).map((person) => person.id)), overwrite);
    if (!preview) {
      await prisma.$transaction(plan.writes.map((row) => prisma.staffBank.upsert({
        where: { staffId: row.staffId },
        create: {
          campusId,
          staffId: row.staffId,
          bankName: row.bankName,
          ifsc: row.ifsc,
          accountNumber: row.accountNumber,
          accountHolder: row.accountHolder,
          accountType: row.accountType,
          upiId: row.upiId,
        },
        update: {
          bankName: row.bankName,
          ifsc: row.ifsc,
          accountNumber: row.accountNumber,
          accountHolder: row.accountHolder,
          accountType: row.accountType,
          upiId: row.upiId,
        },
      })));
    }
    return {
      count: plan.writes.length,
      skipped: plan.skipped,
      rows: plan.rows.map((row) => ({ staff_id: row.staffId, skipped: row.action === "skip", account_number: row.accountNumber })),
    };
  }
  if (kind === "employees") {
    const people = await prisma.staff.findMany({ where: { campusId }, select: { id: true } });
    const known = new Set(people.map((person) => person.id));
    input.forEach((row, index) => {
      if (!known.has(String(row.staff_id || ""))) {
        throw new HttpError(422, "validation_error", `Row ${index + 1}: employee was not found.`, { rows: `Row ${index + 1}: employee was not found.` });
      }
    });
    if (!preview) {
      await prisma.$transaction(input.map((row) => prisma.salaryDay.upsert({
        where: { staffId_year_month: { staffId: String(row.staff_id), year: 0, month: 0 } },
        create: {
          campusId,
          staffId: String(row.staff_id),
          year: 0,
          month: 0,
          basis: text(row.basis),
          fixedSalary: row.fixed_salary == null ? null : Boolean(row.fixed_salary),
        },
        update: {
          ...(row.basis !== undefined ? { basis: text(row.basis) } : {}),
          ...(row.fixed_salary !== undefined ? { fixedSalary: row.fixed_salary == null ? null : Boolean(row.fixed_salary) } : {}),
        },
      })));
    }
    return { count: input.length, rows: input.map((row) => ({ staff_id: row.staff_id, skipped: false })) };
  }
  if (kind === "revisions") {
    const people = await prisma.staff.findMany({
      where: { campusId },
      select: { id: true, salaryRevisions: { select: { id: true }, take: 1 } },
    });
    const known = new Map(people.map((person) => [person.id, person.salaryRevisions.length > 0]));
    const planned = input.map((row, index) => {
      const staffId = String(row.staff_id || "");
      if (!known.has(staffId)) {
        throw new HttpError(422, "validation_error", `Row ${index + 1}: employee was not found.`, { rows: `Row ${index + 1}: employee was not found.` });
      }
      const amount = decimalOrNull(row.input_amount ?? row.amount, "input_amount");
      if (!amount) throw new HttpError(422, "validation_error", `Row ${index + 1}: enter a salary amount.`, { input_amount: "Enter a salary amount." });
      const skipped = known.get(staffId) === true && !overwrite;
      return { row, staffId, amount, skipped, effective: dateOnly(String(row.effective_from || "")) };
    });
    const writes = planned.filter((row) => !row.skipped);
    if (!preview) {
      await prisma.$transaction(writes.map((row) => {
        const revision = revisionPayload(row.row);
        return prisma.salaryRevision.create({
          data: {
            campusId,
            staffId: row.staffId,
            effectiveFrom: row.effective,
            mode: revision.mode,
            amount: row.amount,
            lines: asJson(revision.lines),
            reason: text(row.row.reason) || "Salary spreadsheet import",
          },
        });
      }));
    }
    return {
      count: writes.length,
      rows: planned.map((row) => ({
        staff_id: row.staffId,
        skipped: row.skipped,
        gross: row.row.input_type === "ctc" ? null : row.amount.toString(),
        ctc: String(row.row.input_type || "gross") === "ctc" ? row.amount.toString() : null,
        currency: null,
        earnings: [],
      })),
    };
  }
  throw notFound("payroll import");
}

function presentPolicy(row: {
  id: string;
  title: string;
  revision: number;
  fyStartYear: number;
  currency: string | null;
  effectiveFrom: Date | null;
  contentHash: string;
  document: Prisma.JsonValue;
  bonusSchedule: Prisma.JsonValue | null;
}) {
  const document = row.document && typeof row.document === "object" && !Array.isArray(row.document) ? row.document as Body : {};
  return {
    ...document,
    id: row.id,
    title: row.title,
    revision: row.revision,
    financial_year: row.fyStartYear,
    currency: row.currency,
    effective_from: isoDate(row.effectiveFrom),
    content_hash: row.contentHash,
    academic_year_id: document.academic_year_id ?? null,
    values: document.values && typeof document.values === "object" ? document.values : {},
    slabs: Array.isArray(document.slabs) ? document.slabs : [],
    weekoffs: Array.isArray(document.weekoffs) ? document.weekoffs : [],
    lwf_months: Array.isArray(document.lwf_months) ? document.lwf_months : [],
    benefit_schedules: row.bonusSchedule,
  };
}

async function savePolicy(campusId: string, body: Body) {
  const effective = body.effective_from ? String(body.effective_from) : null;
  let fy = effective ? fyStartYear(effective) : NaN;
  if (!effective && body.academic_year_id) {
    const year = await prisma.academicSession.findFirst({ where: { id: String(body.academic_year_id), campusId } });
    if (year?.startDate) fy = fyStartYear(isoDate(year.startDate) || "");
  }
  if (!Number.isFinite(fy)) throw new HttpError(422, "validation_error", "Choose a valid effective date.", { effective_from: "Choose a valid effective date." });
  const locked = await prisma.payrollRun.findMany({ where: { campusId, status: "LOCKED" }, select: { year: true, month: true } });
  const existing = await prisma.payrollPolicy.findMany({ where: { campusId }, select: { title: true, fyStartYear: true, contentHash: true } });
  const title = assertPolicySave(existing, {
    title: String(body.title || ""),
    fyStartYear: fy,
    effectiveFrom: effective,
    contentHash: body.content_hash ? String(body.content_hash) : null,
    lockedMonths: locked.map((run) => `${run.year}-${String(run.month).padStart(2, "0")}`),
  });
  const previous = await prisma.payrollPolicy.findFirst({ where: { campusId, fyStartYear: fy }, orderBy: { revision: "desc" } });
  const previousDocument = previous?.document && typeof previous.document === "object" && !Array.isArray(previous.document) ? previous.document as Body : {};
  const wageRules = storedWageRules(body) ?? previousDocument.wage_rules ?? null;
  const document = {
    values: body.values && typeof body.values === "object" ? body.values : {},
    slabs: Array.isArray(body.slabs) ? body.slabs : [],
    weekoffs: Array.isArray(body.weekoffs) ? body.weekoffs : [],
    lwf_months: Array.isArray(body.lwf_months) ? body.lwf_months : [],
    academic_year_id: body.academic_year_id ?? null,
    wage_mode: body.wage_mode ?? (body.values && typeof body.values === "object" ? (body.values as Body).wage_mode : null),
    wage_rules: wageRules,
    pt_rules: body.pt_rules ?? null,
  };
  const latest = await prisma.payrollPolicy.aggregate({ where: { campusId, fyStartYear: fy }, _max: { revision: true } });
  const saved = await prisma.payrollPolicy.create({
    data: {
      campusId,
      fyStartYear: fy,
      title,
      revision: (latest._max.revision ?? 0) + 1,
      currency: text(body.currency),
      effectiveFrom: effective ? dateOnly(effective) : null,
      document: asJson(document),
      contentHash: contentHash(document),
      bonusSchedule: asJson(mergeBenefitSchedules(previous?.bonusSchedule, body.benefit_schedules)),
    },
  });
  return { id: saved.id };
}

async function catalog(campusId: string) {
  const [years, policies] = await Promise.all([
    prisma.academicSession.findMany({ where: { campusId }, orderBy: { startDate: "desc" } }),
    prisma.payrollPolicy.findMany({ where: { campusId }, orderBy: [{ fyStartYear: "desc" }, { revision: "desc" }] }),
  ]);
  return {
    academicYears: years.map((year) => ({
      id: year.id,
      label: year.name,
      start_date: isoDate(year.startDate),
      end_date: isoDate(year.endDate),
    })),
    policies: policies.map((policy) => {
      const document = policy.document && typeof policy.document === "object" && !Array.isArray(policy.document) ? policy.document as Body : {};
      return {
        id: policy.id,
        title: policy.title,
        financial_year: policy.fyStartYear,
        revision: policy.revision,
        effective_from: isoDate(policy.effectiveFrom),
        academic_year_id: document.academic_year_id ?? null,
        currency: policy.currency,
      };
    }),
    policyKeys: [] as string[],
  };
}

async function latestCtc(campusId: string, staffIds: string[]) {
  const people = await prisma.staff.findMany({
    where: { campusId, id: { in: staffIds } },
    include: { salaryRevisions: { orderBy: { effectiveFrom: "desc" } } },
  });
  return people.map((person) => {
    const revision = person.salaryRevisions.find((row) => row.mode === "CTC" || storedSalaryFrequency(row.mode, row.lines) === "day");
    const daily = revision ? storedSalaryFrequency(revision.mode, revision.lines) === "day" : false;
    return {
      staff_id: person.id,
      employee_name: personName(person),
      ctc: revision?.mode === "CTC" ? revision.amount.toString() : null,
      frequency: daily ? "daily" : "month",
      mode: revision?.mode === "DAILY" ? "DAILY" : null,
    };
  });
}

async function policyFor(campusId: string, end: string, fy: number) {
  const policies = await prisma.payrollPolicy.findMany({ where: { campusId, fyStartYear: fy }, orderBy: { revision: "desc" } });
  return policies.find((policy) => !policy.effectiveFrom || (isoDate(policy.effectiveFrom) || "") <= end) || null;
}

async function buildPreview(campusId: string, body: Body) {
  const month = monthParts(body.month);
  const ids = Array.isArray(body.staff_ids) ? body.staff_ids.map(String) : [];
  const policy = await policyFor(campusId, month.end, fyStartYear(month.iso));
  const people = await prisma.staff.findMany({
    where: { campusId, id: { in: ids } },
    include: {
      salaryRevisions: { orderBy: { effectiveFrom: "desc" } },
      salaryDays: true,
      wageSkillLinks: { include: { skill: { include: { rates: true } } } },
    },
  });
  const byId = new Map(people.map((person) => [person.id, person]));
  const rules = wageRulesFromDocument(policy?.document);
  const wageRequired = rules.required || wageModeRequired(policy?.document);
  const facts = new Map<string, { contract: string | null; minimum: string | null }>();
  const staff = ids.map((id) => {
    const person = byId.get(id);
    if (!person) {
      facts.set(id, { contract: null, minimum: null });
      return { id, name: null, revision: null, paidDays: null, wageRequired, wageReady: false };
    }
    const revision = person.salaryRevisions.find((row) => isoDate(row.effectiveFrom)! <= month.end) || null;
    const days = person.salaryDays.find((row) => row.year === month.year && row.month === month.month && row.paidDays != null);
    const rate = person.wageSkillLinks.flatMap((link) => link.skill.rates).find((item) => item.amount != null && Number(item.amount) > 0 && isoDate(item.effectiveFrom)! <= month.end && (!rules.zone_id || item.zoneId === rules.zone_id));
    facts.set(id, { contract: revision?.amount.toString() ?? null, minimum: rate?.amount?.toString() ?? null });
    return {
      id,
      name: personName(person),
      revision: revision ? { mode: revision.mode, amount: revision.amount.toString() } : null,
      paidDays: days?.paidDays?.toString() ?? null,
      wageRequired,
      wageReady: Boolean(rate),
    };
  });
  const preview = previewPayroll({ policy: policy?.document ?? null, month: month.iso, staff });
  const mode = rules.required ? rules.mode : null;
  const entries = preview.entries.map((entry) => {
    const fact = facts.get(entry.staff_id) ?? { contract: null, minimum: null };
    const audit = equivalentDaysAudit({ mode, paidDays: String(entry.paid_days), contractMonthly: fact.contract, minimumMonthly: fact.minimum });
    const stored = entry.net ?? entry.gross ?? "0.00";
    const parts = entry.gross ? [String(entry.gross)] : [];
    return { ...entry, paid_days: audit.paid_days, equivalent_days: audit.equivalent_days, paise_adjustment: paiseAdjustment(String(stored), parts).adjustment };
  });
  return { ...preview, entries, source_hash: contentHash({ month: preview.month, entries, issues: preview.issues }) };
}

async function draftRun(campusId: string, body: Body) {
  const preview = await buildPreview(campusId, body);
  if (preview.issues.length || preview.source_hash !== body.source_hash) {
    throw new HttpError(409, "stale_preview", "Payroll settings changed. Preview again before generating.");
  }
  const month = monthParts(body.month);
  const existing = await prisma.payrollRun.findUnique({
    where: { campusId_year_month: { campusId, year: month.year, month: month.month } },
    include: { slips: { select: { id: true } }, entries: true },
  });
  if (existing?.status === "LOCKED") throw new HttpError(409, "locked_period", "That payroll month is locked.");
  if (existing && existing.slips.length > 0 && existing.entries.length === 0) {
    throw new HttpError(409, "conflict", "This month already has a generated payslip run.");
  }
  const wanted = new Set(Array.isArray(body.staff_ids) ? body.staff_ids.map(String) : []);
  const rows = preview.entries.filter((entry) => wanted.has(entry.staff_id));
  const run = await prisma.$transaction(async (tx) => {
    const current = existing ?? await tx.payrollRun.create({
      data: { campusId, year: month.year, month: month.month, status: "DRAFT", sourceHash: preview.source_hash },
    });
    for (const row of rows) {
      const prior = existing?.entries.find((entry) => entry.staffId === row.staff_id);
      if (prior?.status === "LOCKED") continue;
      const audit = wageAuditRecord({ paid_days: String(row.paid_days), equivalent_days: row.equivalent_days ?? null });
      const data = {
        gross: row.gross == null ? null : new Prisma.Decimal(row.gross),
        net: row.net == null ? null : new Prisma.Decimal(row.net),
        deductions: audit ? asJson({ ...audit, paise_adjustment: row.paise_adjustment ?? null }) : Prisma.JsonNull,
        status: "DRAFT",
      };
      if (prior) await tx.payrollEntry.update({ where: { id: prior.id }, data });
      else await tx.payrollEntry.create({ data: { runId: current.id, staffId: row.staff_id, ...data } });
    }
    return tx.payrollRun.update({ where: { id: current.id }, data: { sourceHash: preview.source_hash } });
  });
  return { id: run.id };
}

function snapshotOf(staff: {
  firstName: string;
  lastName: string | null;
  designation: { name: string } | null;
  department: { name: string } | null;
  bank: {
    bankName: string | null;
    ifsc: string | null;
    accountNumber: string | null;
    accountHolder: string | null;
    accountType: string | null;
    upiId: string | null;
  } | null;
}): EntrySnapshot {
  return {
    name: personName(staff),
    designation: staff.designation?.name ?? null,
    department: staff.department?.name ?? null,
    bank: {
      bank_name: staff.bank?.bankName ?? null,
      ifsc: staff.bank?.ifsc ?? null,
      account_number: staff.bank?.accountNumber ?? null,
      account_holder: staff.bank?.accountHolder ?? null,
      account_type: staff.bank?.accountType ?? null,
      upi_id: staff.bank?.upiId ?? null,
    },
  };
}

function lockable(entry: { status: string; gross: Prisma.Decimal | null; net: Prisma.Decimal | null; deductions: Prisma.JsonValue | null; snapshot: Prisma.JsonValue | null; lockedAt: Date | null }): LockableEntry {
  return {
    status: entry.status,
    gross: entry.gross?.toString() ?? null,
    net: entry.net?.toString() ?? null,
    deductions: entry.deductions,
    snapshot: entry.snapshot && typeof entry.snapshot === "object" ? entry.snapshot as EntrySnapshot : null,
    lockedAt: entry.lockedAt?.toISOString() ?? null,
  };
}

async function loadRun(campusId: string, id: string) {
  const run = await prisma.payrollRun.findFirst({
    where: { id, campusId },
    include: {
      entries: { include: { staff: { include: { department: true, designation: true, bank: true } } } },
      slips: { select: { id: true } },
    },
  });
  if (!run) throw notFound("payroll run");
  return run;
}

async function presentRun(campusId: string, id: string) {
  const run = await loadRun(campusId, id);
  const month = `${run.year}-${String(run.month).padStart(2, "0")}-01`;
  let reviewStale = false;
  let reviewError: string | null = null;
  if (run.status !== "LOCKED" && run.entries.length) {
    try {
      const preview = await buildPreview(campusId, { month, staff_ids: run.entries.map((entry) => entry.staffId) });
      reviewStale = preview.source_hash !== run.sourceHash;
    } catch (error) {
      reviewStale = true;
      reviewError = error instanceof HttpError ? error.message : "Preview could not be repeated.";
    }
  }
  const grosses = run.entries.map((entry) => entry.gross?.toString() ?? null);
  return {
    run: {
      id: run.id,
      month,
      status: run.status.toLowerCase(),
      source_hash: run.sourceHash,
      staff_ids: run.entries.map((entry) => entry.staffId),
      run_sequence: null,
      employees: run.entries.length || run.slips.length,
      gross: grosses.every((value) => value == null) ? null : grosses.reduce((total, value) => total + Number(value || 0), 0),
      net: null,
    },
    entries: run.entries.map((entry) => ({
      id: entry.id,
      staff_id: entry.staffId,
      employee_name: personName(entry.staff),
      employee_code: entry.staff.employeeId,
      gross: entry.gross?.toString() ?? null,
      net: entry.net?.toString() ?? null,
      deductions: null,
      paid_days: null,
      equivalent_days: entry.deductions && typeof entry.deductions === "object" && !Array.isArray(entry.deductions) && (entry.deductions as Body).audit_only === true ? (entry.deductions as Body).equivalent_days ?? null : null,
      status: entry.status.toLowerCase(),
      currency: null,
    })),
    lines: [],
    review_stale: reviewStale,
    review_error: reviewError,
    review_notices: [],
  };
}

async function lockRun(campusId: string, id: string) {
  const run = await loadRun(campusId, id);
  if (run.status !== "LOCKED") {
    for (const entry of run.entries) {
      const current = lockable(entry);
      const next = lockPayrollEntry(current, snapshotOf(entry.staff));
      if (next === current) continue;
      await prisma.payrollEntry.update({
        where: { id: entry.id },
        data: { status: "LOCKED", snapshot: asJson(next.snapshot), lockedAt: new Date() },
      });
    }
    const again = await loadRun(campusId, id);
    if (again.entries.length > 0 && again.entries.every((entry) => entry.status === "LOCKED")) {
      await prisma.payrollRun.update({ where: { id }, data: { status: "LOCKED" } });
    }
  }
  return presentRun(campusId, id);
}

async function lockEntry(campusId: string, runId: string, entryId: string, body: Body) {
  const run = await loadRun(campusId, runId);
  const entry = run.entries.find((row) => row.id === entryId);
  if (!entry) throw notFound("payroll entry");
  const month = `${run.year}-${String(run.month).padStart(2, "0")}-01`;
  const preview = await buildPreview(campusId, { month, staff_ids: run.entries.map((row) => row.staffId) });
  if (body.source_hash && body.source_hash !== preview.source_hash) {
    throw new HttpError(409, "stale_preview", "Payroll settings changed. Preview again before locking.");
  }
  const current = lockable(entry);
  const next = lockPayrollEntry(current, snapshotOf(entry.staff));
  if (next !== current) {
    await prisma.payrollEntry.update({
      where: { id: entry.id },
      data: { status: "LOCKED", snapshot: asJson(next.snapshot), lockedAt: new Date() },
    });
  }
  return presentRun(campusId, runId);
}

async function regenerateEntry(campusId: string, runId: string, entryId: string) {
  const run = await loadRun(campusId, runId);
  if (run.status === "LOCKED") throw new HttpError(409, "locked_period", "Locked payroll cannot be regenerated.");
  const entry = run.entries.find((row) => row.id === entryId);
  if (!entry) throw notFound("payroll entry");
  if (entry.status === "LOCKED") throw new HttpError(409, "snapshot_locked", "Locked payroll snapshots cannot be edited.");
  const month = `${run.year}-${String(run.month).padStart(2, "0")}-01`;
  const preview = await buildPreview(campusId, { month, staff_ids: [entry.staffId] });
  const row = preview.entries.find((item) => item.staff_id === entry.staffId);
  if (!row || preview.issues.length) {
    throw new HttpError(422, "validation_error", preview.issues[0]?.message || "This employee is not ready to recalculate.", { staff_id: entry.staffId });
  }
  await prisma.payrollEntry.update({
    where: { id: entry.id },
    data: {
      gross: row.gross == null ? null : new Prisma.Decimal(row.gross),
      net: row.net == null ? null : new Prisma.Decimal(row.net),
      status: "DRAFT",
    },
  });
  await prisma.payrollRun.update({ where: { id: run.id }, data: { sourceHash: preview.source_hash } });
  return { run_id: run.id, id: entry.id };
}

async function recordPayment(campusId: string, body: Body) {
  const entry = await prisma.payrollEntry.findFirst({
    where: { id: String(body.entry_id || ""), run: { campusId } },
  });
  if (!entry) throw notFound("payroll entry");
  if (entry.status !== "LOCKED") throw new HttpError(409, "conflict", "Record a payment after the salary is locked.");
  const amount = decimalOrNull(body.amount, "amount");
  if (!amount) throw new HttpError(422, "validation_error", "Enter a payment amount.", { amount: "Enter a payment amount." });
  const method = text(body.method) || "external";
  const reference = text(body.reference ?? body.external_reference);
  const saved = await recordExternalPayrollPayment(
    {
      createJournal: (row) => prisma.payrollPayment.create({
        data: {
          campusId,
          runId: entry.runId,
          entryId: entry.id,
          amount: new Prisma.Decimal(row.amount),
          method: row.method,
          externalReference: row.externalReference,
          recordedAt: paidOn(body.paid_on),
        },
      }),
    },
    { amount: amount.toString(), method, externalReference: reference, entryId: entry.id, runId: entry.runId },
  );
  return saved;
}

function paidOn(value: unknown) {
  if (value == null || value === "") return new Date();
  const iso = String(value).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    throw new HttpError(422, "validation_error", "Choose the payment date.", { paid_on: "Choose the payment date." });
  }
  return new Date(`${iso}T00:00:00.000Z`);
}

async function oneComponent(campusId: string, id: string) {
  const element = await prisma.payElement.findFirst({ where: { id, campusId } });
  if (!element) throw notFound("component");
  return element;
}

async function archiveComponent(campusId: string, id: string) {
  const element = await oneComponent(campusId, id);
  const profiles = await readComponentProfiles(campusId);
  const assigned = await prisma.staffPayStructure.count({ where: { elementId: element.id, staff: { campusId } } });
  const next = archiveComponentProfile(profiles[element.id] ?? emptyComponentProfile(), assigned > 0);
  if (next !== (profiles[element.id] ?? emptyComponentProfile())) await writeComponentProfile(campusId, element.id, next);
  return presentComponent(element, next);
}

async function restoreComponent(campusId: string, id: string, body: Body) {
  const element = await oneComponent(campusId, id);
  const profiles = await readComponentProfiles(campusId);
  const current = profiles[element.id] ?? emptyComponentProfile();
  const name = body.name === undefined ? element.name : text(body.name);
  if (!name) throw new HttpError(422, "validation_error", "Enter a component name.", { name: "Enter a component name." });
  const others = await prisma.payElement.findMany({ where: { campusId, NOT: { id } }, select: { id: true, name: true } });
  const taken = componentNameTaken(others.filter((row) => !profiles[row.id]?.archived_at).map((row) => row.name), name);
  const next = restoreComponentProfile(current, taken);
  const saved = name === element.name ? element : await prisma.payElement.update({ where: { id }, data: { name } });
  if (next !== current) await writeComponentProfile(campusId, id, next);
  return presentComponent(saved, next);
}

async function deleteComponent(campusId: string, id: string) {
  const element = await oneComponent(campusId, id);
  await prisma.$transaction([
    prisma.staffPayStructure.deleteMany({ where: { elementId: element.id } }),
    prisma.payElement.delete({ where: { id: element.id } }),
  ]);
  const profiles = await readJsonSetting(campusId, COMPONENT_PROFILES);
  delete profiles[element.id];
  await writeJsonSetting(campusId, COMPONENT_PROFILES, profiles);
  const rules = await readJsonSetting(campusId, ASSIGNMENT_RULES);
  for (const key of Object.keys(rules)) {
    if (key.endsWith(`:${element.id}`)) delete rules[key];
  }
  await writeJsonSetting(campusId, ASSIGNMENT_RULES, rules);
  return { id: element.id };
}

async function removeAssignment(campusId: string, body: Body) {
  const staff = await oneStaff(campusId, String(body.staff_id || ""));
  const element = await oneComponent(campusId, String(body.component_id || ""));
  const removed = await prisma.staffPayStructure.deleteMany({ where: { staffId: staff.id, elementId: element.id } });
  await writeAssignmentRule(campusId, assignmentKey(staff.id, element.id), null);
  if (!removed.count) throw notFound("assignment");
  return { staff_id: staff.id, component_id: element.id };
}

async function reversePayment(campusId: string, id: string, body: Body) {
  const payment = await prisma.payrollPayment.findFirst({ where: { id, campusId }, select: { id: true } });
  if (!payment) throw notFound("payment");
  const stored = await readPaymentReversals(campusId);
  const next = paymentReversal(stored[payment.id] ?? null, body.reason);
  if (!stored[payment.id]) {
    const all = await readJsonSetting(campusId, PAYMENT_REVERSALS);
    all[payment.id] = next;
    await writeJsonSetting(campusId, PAYMENT_REVERSALS, all);
  }
  return { id: payment.id, reversed: true, reason: next.reason, reversed_at: next.reversed_at };
}

function previewTax(body: Body, currency: string | null) {
  const salary = Number(body.salary);
  if (!Number.isFinite(salary)) throw new HttpError(422, "validation_error", "Enter a salary.", { salary: "Enter a salary." });
  const rules = body.pt_rules && typeof body.pt_rules === "object" ? body.pt_rules as Body : {};
  const month = Number(String(body.month || "").slice(5, 7));
  const gender = body.gender == null ? null : String(body.gender);
  if (rules.gender && gender && rules.gender !== gender) return { currency, amount: null };
  if (rules.months_mode === "selected" && Array.isArray(rules.months) && !rules.months.map(Number).includes(month)) {
    return { currency, amount: null };
  }
  let amount: number | null = null;
  const special = Array.isArray(rules.special_months) ? rules.special_months as Body[] : [];
  const specialRow = rules.enabled ? special.find((row) => Number(row.month) === month && (!row.gender || row.gender === gender)) : undefined;
  if (specialRow && specialRow.amount != null && specialRow.amount !== "") amount = Number(specialRow.amount);
  else {
    const slabs = (Array.isArray(body.slabs) ? body.slabs : []).filter((slab): slab is Body => {
      if (!slab || typeof slab !== "object") return false;
      const type = String((slab as Body).tax_type || (slab as Body).kind || "").toLowerCase();
      return type !== "income" && type !== "tds";
    });
    const match = slabs.find((slab) => {
      const lower = Number(slab.lower_amount ?? slab.min_amount ?? slab.minAmount ?? 0);
      const upperRaw = slab.upper_amount ?? slab.max_amount ?? slab.maxAmount;
      const upper = upperRaw == null || upperRaw === "" ? null : Number(upperRaw);
      return salary >= lower && (upper == null || salary <= upper);
    });
    if (match) {
      const raw = match.tax_amount ?? match.amount ?? match.taxAmount;
      amount = raw == null || raw === "" ? null : Number(raw);
    }
  }
  if (amount != null && !Number.isFinite(amount)) amount = null;
  if (amount != null && rules.annual_ceiling != null && rules.annual_ceiling !== "") {
    const ceiling = Number(rules.annual_ceiling);
    const already = Number(body.already_deducted || 0);
    if (Number.isFinite(ceiling)) amount = Math.max(0, Math.min(amount, ceiling - (Number.isFinite(already) ? already : 0)));
  }
  return { currency, amount: amount == null ? null : money(amount) };
}

async function scope(campusId: string, url: URL) {
  const month = monthParts(url.searchParams.get("month"));
  const campus = await prisma.campus.findUnique({ where: { id: campusId }, select: { name: true } });
  const people = await prisma.staff.findMany({
    where: { campusId },
    include: {
      salaryRevisions: { select: { id: true } },
      salaryDays: { where: { year: 0, month: 0 } },
      payStructure: { include: { element: true } },
    },
  });
  return {
    month: month.iso,
    school_name: campus?.name ?? null,
    rows: people.map((person) => ({
      staff_id: person.id,
      has_salary: person.salaryRevisions.length > 0,
      has_earnings: person.payStructure.some((line) => line.element.kind === "EARNING"),
      basis: person.salaryDays[0]?.basis ?? null,
      fixed_salary: person.salaryDays[0]?.fixedSalary ?? null,
    })),
  };
}

export async function dispatchPayroll(campusId: string, method: string, parts: string[], body: Body, url: URL) {
  const [root, second, third, fourth, fifth] = parts;
  if (root === "records" && second && method === "GET" && !third) {
    const listed = await listKind(campusId, second);
    const componentId = url.searchParams.get("component_id");
    if (second === "assignments" && componentId) {
      const assignments = listed as Array<{ component_id?: string }>;
      return rows(assignments.filter((row) => row.component_id === componentId));
    }
    return rows(listed);
  }
  if (root === "records" && second && method === "POST" && !third) return saveRecord(campusId, second, body);
  if (root === "records" && second && third && method === "PATCH") return patchRecord(campusId, second, third, body);
  if (root === "import" && second && method === "POST") return importKind(campusId, second, body);
  if (root === "policies" && method === "POST" && !second) return savePolicy(campusId, body);
  if (root === "policies" && second && method === "GET") {
    const policy = await prisma.payrollPolicy.findFirst({ where: { id: second, campusId } });
    if (!policy) throw notFound("payroll policy");
    return presentPolicy(policy);
  }
  if (root === "catalog" && method === "GET") return catalog(campusId);
  if (root === "increments" && second === "preview" && method === "POST") {
    const ids = Array.isArray(body.staff_ids) ? body.staff_ids.map(String) : [];
    return previewIncrements(await latestCtc(campusId, ids), body);
  }
  if (root === "increments" && second === "apply" && method === "POST") {
    const ids = Array.isArray(body.staff_ids) ? body.staff_ids.map(String) : Array.isArray(body.rows) ? (body.rows as Body[]).map((row) => String(row.staff_id)) : [];
    const preview = previewIncrements(await latestCtc(campusId, ids), body);
    assertIncrementApply(preview, body.source_hash);
    await prisma.$transaction(preview.rows.map((row) => prisma.salaryRevision.create({
      data: {
        campusId,
        staffId: row.staff_id,
        effectiveFrom: dateOnly(String(row.effective_from)),
        mode: "CTC",
        amount: new Prisma.Decimal(row.new_ctc),
        lines: asJson([]),
        reason: text(body.reason) || "CTC increment",
      },
    })));
    return { count: preview.rows.length };
  }
  if (root === "runs" && second === "preview" && method === "POST") return buildPreview(campusId, body);
  if (root === "runs" && second === "draft" && method === "POST") return draftRun(campusId, body);
  if (root === "runs" && second === "scope" && method === "GET") return scope(campusId, url);
  if (root === "runs" && second && third === "lock" && method === "POST") return lockRun(campusId, second);
  if (root === "runs" && second && third === "entries" && fourth && fifth === "lock" && method === "POST") return lockEntry(campusId, second, fourth, body);
  if (root === "runs" && second && third === "entries" && fourth && fifth === "regenerate" && method === "POST") return regenerateEntry(campusId, second, fourth);
  if (root === "runs" && second && method === "GET" && !third && !["preview", "draft", "scope"].includes(second)) return presentRun(campusId, second);
  if (root === "runs" && second && method === "DELETE" && !third) {
    const run = await loadRun(campusId, second);
    if (run.status !== "DRAFT" || run.slips.length) throw new HttpError(409, "conflict", "Only a draft without payslips can be deleted.");
    await prisma.payrollEntry.deleteMany({ where: { runId: run.id } });
    await prisma.payrollRun.delete({ where: { id: run.id } });
    return { id: run.id };
  }
  if (root === "payments" && method === "GET") {
    const [payments, reversals, campus] = await Promise.all([
      prisma.payrollPayment.findMany({
        where: { campusId },
        orderBy: { recordedAt: "desc" },
        include: { entry: { include: { staff: true, run: true } } },
      }),
      readPaymentReversals(campusId),
      prisma.campus.findUnique({ where: { id: campusId }, select: { currencyCode: true } }),
    ]);
    return payments.map((payment) => {
      const reversal = reversals[payment.id];
      const run = payment.entry?.run;
      return {
        id: payment.id,
        entry_id: payment.entryId,
        run_id: payment.runId,
        staff_id: payment.entry?.staffId ?? null,
        employee_name: payment.entry?.staff ? personName(payment.entry.staff) : null,
        amount: payment.amount.toString(),
        method: payment.method,
        reference: payment.externalReference,
        recorded_at: payment.recordedAt.toISOString(),
        paid_on: isoDate(payment.recordedAt),
        month: run ? `${run.year}-${String(run.month).padStart(2, "0")}-01` : null,
        currency: campus?.currencyCode ?? null,
        reversed: Boolean(reversal),
        reversal_reason: reversal?.reason ?? null,
      };
    });
  }
  if (root === "payments" && method === "POST" && !second) return recordPayment(campusId, body);
  if (root === "payments" && second && third === "reverse" && method === "POST") return reversePayment(campusId, second, body);
  if (root === "components" && second && third === "archive" && method === "POST") return archiveComponent(campusId, second);
  if (root === "components" && second && third === "restore" && method === "POST") return restoreComponent(campusId, second, body);
  if (root === "components" && second && method === "DELETE" && !third) return deleteComponent(campusId, second);
  if (root === "assignments" && second === "remove" && method === "POST") return removeAssignment(campusId, body);
  if (root === "assignments" && second && third && method === "PATCH") return saveAssignment(campusId, { ...body, staff_id: second, component_id: third });
  if (root === "professional-tax" && second === "preview" && method === "POST") {
    const policy = body.policy_id ? await prisma.payrollPolicy.findFirst({ where: { id: String(body.policy_id), campusId } }) : null;
    return previewTax(body, policy?.currency ?? null);
  }
  if (root === "salary-preview" && method === "POST") {
    const type = String(body.input_type || "gross").toLowerCase();
    const amount = decimalOrNull(body.input_amount, "input_amount");
    if (!amount) throw new HttpError(422, "validation_error", "Enter a salary amount.", { input_amount: "Enter a salary amount." });
    const value = amount.toString();
    return {
      input_type: type,
      frequency: body.frequency ?? "month",
      monthly_gross: type === "ctc" ? null : value,
      gross: type === "ctc" ? null : value,
      monthly_ctc: type === "ctc" ? value : null,
      ctc: type === "ctc" ? value : null,
      currency: null,
      lines: [],
      estimated_deduction_lines: [],
      extra_lines: [],
    };
  }
  if (root === "bank-masters" && second && third === "archive" && method === "POST") {
    const masters = await readBankMasters(campusId);
    const next = masters.map((row) => row && typeof row === "object" && (row as Body).id === second ? { ...(row as object), archived_at: new Date().toISOString() } : row);
    await writeBankMasters(campusId, next);
    return { id: second };
  }
  throw notFound("payroll route");
}

