import { HttpError } from "@/lib/errors";
import { contentHash, money } from "@/lib/payroll/engine";

const LEGACY_WAGE_MODES = new Set(["PF only", "Both — PF + salary day conversion"]);

export type WageMode = "pf_only" | "salary_pf";

export type WageRules = {
  enabled: boolean;
  zone_id: string | null;
  mode: WageMode;
  required: boolean;
};

export function normalizeWageMode(value: unknown): WageMode | null {
  if (value === "pf_only" || value === "PF only") return "pf_only";
  if (value === "salary_pf" || value === "Both — PF + salary day conversion") return "salary_pf";
  return null;
}

export function wageRulesFromDocument(document: unknown): WageRules {
  const empty: WageRules = { enabled: false, zone_id: null, mode: "pf_only", required: false };
  if (!document || typeof document !== "object") return empty;
  const record = document as { wage_mode?: unknown; values?: { wage_mode?: unknown }; wage_rules?: unknown };
  const rules = record.wage_rules;
  if (rules && typeof rules === "object" && !Array.isArray(rules)) {
    const row = rules as { enabled?: unknown; zone_id?: unknown; mode?: unknown };
    const mode = normalizeWageMode(row.mode) ?? "pf_only";
    const enabled = row.enabled === true;
    return {
      enabled,
      zone_id: row.zone_id ? String(row.zone_id) : null,
      mode,
      required: enabled && normalizeWageMode(row.mode) != null,
    };
  }
  const legacy = record.wage_mode ?? record.values?.wage_mode;
  const mode = normalizeWageMode(legacy);
  const required = typeof legacy === "string" && LEGACY_WAGE_MODES.has(legacy);
  return { enabled: required, zone_id: null, mode: mode ?? "pf_only", required };
}

export function storedWageRules(body: { wage_rules?: unknown }): WageRules | undefined {
  const raw = body.wage_rules;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const row = raw as { enabled?: unknown; zone_id?: unknown; mode?: unknown };
  const mode = normalizeWageMode(row.mode);
  if (!mode) {
    throw new HttpError(422, "validation_error", "Choose PF only or salary and PF.", { mode: "Choose PF only or salary and PF." });
  }
  return { enabled: row.enabled === true, zone_id: row.zone_id ? String(row.zone_id) : null, mode, required: row.enabled === true };
}

export type WageAudit = { paid_days: string; equivalent_days: string | null };

/** Equivalent days are an audit figure. paid_days is returned unchanged. */
export function equivalentDaysAudit(input: {
  mode: WageMode | null;
  paidDays: string;
  contractMonthly: string | null;
  minimumMonthly: string | null;
}): WageAudit {
  if (input.mode !== "salary_pf") return { paid_days: input.paidDays, equivalent_days: null };
  const paid = Number(input.paidDays);
  const contract = Number(input.contractMonthly);
  const minimum = Number(input.minimumMonthly);
  if (!Number.isFinite(paid) || !(contract > 0) || !(minimum > 0)) {
    return { paid_days: input.paidDays, equivalent_days: null };
  }
  return { paid_days: input.paidDays, equivalent_days: money((paid * contract) / minimum) };
}

export function wageAuditRecord(audit: WageAudit) {
  if (audit.equivalent_days == null) return null;
  return { equivalent_days: audit.equivalent_days, audit_only: true as const };
}

/** The remainder that makes rounded parts add back to the stored total. It is not extra pay. */
export function paiseAdjustment(storedTotal: string, parts: string[]) {
  const cents = (value: string) => Math.round(Number(value) * 100);
  const stored = cents(storedTotal);
  const summed = parts.reduce((total, part) => total + cents(part), 0);
  const adjustment = money((stored - summed) / 100);
  return { adjustment, extra_pay: false, reconciles: money((summed + cents(adjustment)) / 100) === money(stored / 100) };
}

export function leaveAssignment(input: { enabled: boolean; policyId: string | null; knownPackageIds: string[] }) {
  if (!input.enabled) return { action: "remove" as const, packageId: null };
  if (!input.policyId || !input.knownPackageIds.includes(input.policyId)) {
    throw new HttpError(422, "validation_error", "Choose a saved leave package.", { policy_id: "Choose a saved leave package." });
  }
  return { action: "assign" as const, packageId: input.policyId };
}

export type MappingBody = {
  id?: unknown;
  name?: unknown;
  type?: unknown;
  is_active?: unknown;
  auto_run?: unknown;
  sources?: unknown;
  targets?: unknown;
};

export type MappingRow = {
  id: string;
  name: string;
  type: "aggregate" | "split";
  is_active: boolean;
  auto_run: boolean;
};

export type MappingMember = {
  mapping_id: string;
  role: "source" | "target";
  staff_id: string;
  weight: string | null;
  employee_name: string | null;
};

function ids(value: unknown) {
  return Array.isArray(value) ? value.map(String).filter(Boolean) : [];
}

function hasCycle(edges: Array<[string, string]>) {
  const next = new Map<string, string[]>();
  for (const [from, to] of edges) {
    const list = next.get(from) ?? [];
    list.push(to);
    next.set(from, list);
  }
  const state = new Map<string, number>();
  const visit = (node: string): boolean => {
    const mark = state.get(node) ?? 0;
    if (mark === 1) return true;
    if (mark === 2) return false;
    state.set(node, 1);
    for (const target of next.get(node) ?? []) {
      if (visit(target)) return true;
    }
    state.set(node, 2);
    return false;
  };
  return [...next.keys()].some((node) => visit(node));
}

export function saveAttendanceMapping(existing: { rows: MappingRow[]; members: MappingMember[] }, body: MappingBody, id = "") {
  const type = body.type === "split" ? "split" : body.type === "aggregate" ? "aggregate" : null;
  const sources = ids(body.sources);
  const targets = Array.isArray(body.targets) ? body.targets as Array<{ staff_id?: unknown; weight?: unknown }> : [];
  const targetIds = targets.map((row) => String(row.staff_id || "")).filter(Boolean);
  if (!type) throw new HttpError(422, "validation_error", "Choose aggregate or split.", { type: "Choose aggregate or split." });
  if (type === "aggregate" && (sources.length < 2 || targetIds.length !== 1)) {
    throw new HttpError(422, "validation_error", "Aggregate needs at least two sources and one target.", { sources: "Aggregate needs at least two sources and one target." });
  }
  if (type === "split") {
    const weights = targets.map((row) => Number(row.weight));
    const sum = weights.reduce((total, weight) => total + (Number.isFinite(weight) ? weight : 0), 0);
    if (sources.length !== 1 || targetIds.length < 2 || weights.some((weight) => !(weight > 0)) || Math.abs(sum - 1) > 0.000001) {
      throw new HttpError(422, "validation_error", "Split needs one source and weights that add up to 1.", { targets: "Split needs one source and weights that add up to 1." });
    }
  }
  if (sources.some((staffId) => targetIds.includes(staffId))) {
    throw new HttpError(422, "validation_error", "A mapping cannot send a person to themselves.", { targets: "A mapping cannot send a person to themselves." });
  }
  const mappingId = id || String(body.id || "");
  const savedId = mappingId || `map-${contentHash({ type, sources, targetIds, name: body.name }).slice(0, 12)}`;
  const row: MappingRow = {
    id: savedId,
    name: String(body.name || "").trim().slice(0, 200) || (type === "aggregate" ? "Aggregate" : "Split"),
    type,
    is_active: body.is_active !== false,
    auto_run: body.auto_run === true,
  };
  const members: MappingMember[] = [
    ...sources.map((staffId) => ({ mapping_id: savedId, role: "source" as const, staff_id: staffId, weight: null, employee_name: null })),
    ...targets.map((target) => ({
      mapping_id: savedId,
      role: "target" as const,
      staff_id: String(target.staff_id),
      weight: type === "split" ? String(target.weight) : "1",
      employee_name: null,
    })),
  ];
  const rows = [...existing.rows.filter((item) => item.id !== savedId), row];
  const kept = [...existing.members.filter((item) => item.mapping_id !== savedId), ...members];
  const active = rows.filter((item) => item.is_active);
  const edges = active.flatMap((item) => {
    const from = kept.filter((member) => member.mapping_id === item.id && member.role === "source").map((member) => member.staff_id);
    const to = kept.filter((member) => member.mapping_id === item.id && member.role === "target").map((member) => member.staff_id);
    return from.flatMap((source) => to.map((target) => [source, target] as [string, string]));
  });
  if (hasCycle(edges)) throw new HttpError(422, "validation_error", "That mapping would create a cycle.", { targets: "That mapping would create a cycle." });
  const autoTargets = active.filter((item) => item.auto_run).flatMap((item) => kept.filter((member) => member.mapping_id === item.id && member.role === "target").map((member) => member.staff_id));
  if (new Set(autoTargets).size !== autoTargets.length) {
    throw new HttpError(422, "validation_error", "Two automatic mappings cannot share a target.", { auto_run: "Two automatic mappings cannot share a target." });
  }
  return { rows, members: kept, savedId };
}

export type ScheduleBlob = { kind?: unknown; rows?: unknown; source_hash?: unknown };

export function mergeBenefitSchedules(previous: unknown, incoming: unknown) {
  const prior = Array.isArray(previous) ? previous as ScheduleBlob[] : [];
  const next = Array.isArray(incoming) ? incoming as ScheduleBlob[] : [];
  if (!next.length) return prior;
  const kinds = new Set(next.map((row) => String(row?.kind || "")));
  return [...prior.filter((row) => !kinds.has(String(row?.kind || ""))), ...next];
}

export function schedulePayDate(financialYear: number, payMonth: number, payDay: number) {
  if (!Number.isInteger(payMonth) || payMonth < 1 || payMonth > 12 || !Number.isInteger(payDay) || payDay < 1 || payDay > 31) return null;
  const year = payMonth >= 4 ? financialYear : financialYear + 1;
  const date = new Date(Date.UTC(year, payMonth - 1, payDay));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== payMonth - 1) return null;
  const month = String(payMonth).padStart(2, "0");
  const day = String(payDay).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function benefitScheduleView(schedules: unknown, financialYear: number, kind: string, policyId: string | null) {
  const blobs = Array.isArray(schedules) ? schedules as ScheduleBlob[] : [];
  const blob = blobs.find((row) => String(row?.kind || "") === kind);
  const source = Array.isArray(blob?.rows) ? blob.rows as Array<Record<string, unknown>> : [];
  const rows = source.flatMap((row) => {
    const payMonth = Number(row.pay_month);
    const payDay = Number(row.pay_day);
    const asOf = schedulePayDate(financialYear, payMonth, payDay);
    if (!asOf) return [];
    const title = String(row.title || "").trim();
    return [{
      id: contentHash({ kind, title, payMonth, payDay, financialYear }).slice(0, 16),
      title,
      kind,
      pay_month: payMonth,
      pay_day: payDay,
      as_of: asOf,
      min_present_days: row.min_present_days ?? null,
      lookback_months: row.lookback_months ?? null,
    }];
  });
  return { rows, policy_id: policyId, source_hash: typeof blob?.source_hash === "string" ? blob.source_hash : contentHash(rows) };
}

export type BenefitFact = {
  staff_id: string;
  employee_name: string | null;
  employee_code: string | null;
  paid_days: string | null;
  base_amount: string | null;
  joining_date: string | null;
  service_years: string | null;
};

export function benefitRows(input: {
  kind: string;
  facts: BenefitFact[];
  requiredDays: string | null;
  percent: string | null;
  cap: string | null;
  wageDays: string | null;
  monthDays: string | null;
}) {
  return input.facts.map((fact) => {
    if (input.kind === "gratuity") {
      if (!fact.joining_date || fact.base_amount == null) {
        return { ...fact, name: fact.employee_name, eligible: null, amount: null, reason: "Joining date or last locked wage is missing." };
      }
      const wageDays = Number(input.wageDays);
      const monthDays = Number(input.monthDays);
      const years = Number(fact.service_years);
      if (!(wageDays > 0) || !(monthDays > 0) || !Number.isFinite(years)) {
        return { ...fact, name: fact.employee_name, eligible: null, amount: null, reason: "Save the gratuity formula before an estimate." };
      }
      if (!(years > 0)) return { ...fact, name: fact.employee_name, eligible: false, amount: null, reason: "Saved service is under a year." };
      return {
        ...fact,
        name: fact.employee_name,
        eligible: true,
        amount: money(Number(fact.base_amount) * (wageDays / monthDays) * years),
        reason: "Estimate from the saved formula and last locked wage.",
      };
    }
    if (fact.paid_days == null || input.requiredDays == null) {
      return { ...fact, name: fact.employee_name, eligible: null, amount: null, reason: "Saved paid days or the schedule minimum is missing." };
    }
    if (Number(fact.paid_days) < Number(input.requiredDays)) {
      return { ...fact, name: fact.employee_name, eligible: false, amount: null, reason: "Paid days are below the saved minimum." };
    }
    const percent = Number(input.percent);
    if (!(percent > 0) || fact.base_amount == null) {
      return { ...fact, name: fact.employee_name, eligible: null, amount: null, reason: "Save a bonus percent before an estimate." };
    }
    let amount = Number(fact.base_amount) * percent / 100;
    const cap = Number(input.cap);
    if (cap > 0) amount = Math.min(amount, cap);
    return { ...fact, name: fact.employee_name, eligible: true, amount: money(amount), reason: "Estimate from the saved schedule and locked wage." };
  });
}

export function benefitReport(input: Parameters<typeof benefitRows>[0] & { policyId: string | null; currency: string | null; locked: boolean; asOf: string; installmentId: string | null }) {
  const entries = benefitRows(input);
  return {
    entries,
    months: [],
    locked: input.locked,
    currency: input.currency,
    policy_id: input.policyId,
    source_hash: contentHash({ kind: input.kind, as_of: input.asOf, installment_id: input.installmentId, entries }),
  };
}

export const PDF_UNICODE_MESSAGE = "This report contains characters the Unicode print renderer cannot draw. Print the HTML preview instead.";
