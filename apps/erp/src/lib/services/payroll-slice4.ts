import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { HttpError, notFound } from "@/lib/errors";
import { fyStartYear } from "@/lib/payroll/engine";
import { buildPagedPdf, isWinAnsi } from "@/lib/pdf/simple";
import {
  PDF_UNICODE_MESSAGE,
  benefitReport,
  benefitScheduleView,
  leaveAssignment,
  saveAttendanceMapping,
  type MappingMember,
  type MappingRow,
} from "@/lib/payroll/slice4";

const ZONE_EXTRAS = "payroll.wageZoneExtras";
const SKILL_EXTRAS = "payroll.wageSkillExtras";
const MAPPINGS = "payroll.attendanceMappings";
const BENEFIT_LOCKS = "payroll.benefitLocks";
const PAYMENT_REVERSALS = "payroll.paymentReversals";

type Body = Record<string, unknown>;
type Extra = Record<string, unknown>;

export type PayrollFile = { file: Uint8Array; contentType: string; filename: string };

export function isPayrollFile(value: unknown): value is PayrollFile {
  return Boolean(value && typeof value === "object" && (value as PayrollFile).file instanceof Uint8Array);
}

function personName(staff: { firstName: string; lastName: string | null }) {
  return [staff.firstName, staff.lastName].filter(Boolean).join(" ");
}

function isoDate(value: Date | null) {
  return value ? value.toISOString().slice(0, 10) : null;
}

function dateOnly(iso: string, field = "effective_from") {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    throw new HttpError(422, "validation_error", "Choose a valid date.", { [field]: "Choose a valid date." });
  }
  return new Date(`${iso}T00:00:00.000Z`);
}

function monthOf(value: string | null) {
  const match = /^(\d{4})-(\d{2})/.exec(value || "");
  if (!match) throw new HttpError(422, "validation_error", "Choose a valid month.", { month: "Choose a valid month." });
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) throw new HttpError(422, "validation_error", "Choose a valid month.", { month: "Choose a valid month." });
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const days = Array.from({ length: last }, (_, index) => `${match[1]}-${match[2]}-${String(index + 1).padStart(2, "0")}`);
  return { year, month, iso: `${match[1]}-${match[2]}`, days, start: days[0], end: days[days.length - 1] };
}

async function readObject(campusId: string, key: string) {
  const row = await prisma.setting.findUnique({ where: { campusId_key: { campusId, key } } });
  const value = row?.value;
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

async function writeObject(campusId: string, key: string, value: Record<string, unknown>) {
  await prisma.setting.upsert({
    where: { campusId_key: { campusId, key } },
    create: { campusId, key, value: value as Prisma.InputJsonValue },
    update: { value: value as Prisma.InputJsonValue },
  });
}

function pdfFile(lines: string[], filename: string): PayrollFile {
  if (lines.some((line) => !isWinAnsi(line))) {
    throw new HttpError(422, "unsupported_unicode", PDF_UNICODE_MESSAGE);
  }
  return { file: buildPagedPdf(lines), contentType: "application/pdf", filename };
}

function csvFile(rows: string[][], filename: string): PayrollFile {
  const body = rows.map((row) => row.map((cell) => `"${String(cell ?? "").replace(/"/g, "\"\"")}"`).join(",")).join("\r\n");
  return { file: new TextEncoder().encode(body), contentType: "text/csv; charset=utf-8", filename };
}

async function wageCatalog(campusId: string) {
  const [zones, skills, rates, links, zoneExtras, skillExtras] = await Promise.all([
    prisma.wageZone.findMany({ where: { campusId }, orderBy: { name: "asc" } }),
    prisma.wageSkill.findMany({ where: { campusId }, orderBy: { name: "asc" } }),
    prisma.wageRate.findMany({ where: { campusId }, orderBy: { effectiveFrom: "desc" } }),
    prisma.staffWageSkill.findMany({ where: { staff: { campusId } } }),
    readObject(campusId, ZONE_EXTRAS),
    readObject(campusId, SKILL_EXTRAS),
  ]);
  return {
    zones: zones.map((zone) => {
      const extra = (zoneExtras[zone.id] || {}) as Extra;
      return {
        id: zone.id,
        name: zone.name,
        code: extra.code ?? "",
        state: extra.state ?? "",
        city: extra.city ?? "",
        country: extra.country ?? "",
        working_days: extra.working_days ?? null,
        notes: extra.notes ?? "",
        is_active: extra.is_active !== false,
      };
    }),
    skills: skills.map((skill) => ({
      id: skill.id,
      name: skill.name,
      is_active: ((skillExtras[skill.id] || {}) as Extra).is_active !== false,
    })),
    rates: rates.map((rate) => ({
      id: rate.id,
      zone_id: rate.zoneId,
      skill_id: rate.skillId,
      effective_from: isoDate(rate.effectiveFrom),
      monthly_minimum: rate.amount?.toString() ?? null,
    })),
    assignments: links.map((link) => ({ staff_id: link.staffId, skill_id: link.skillId })),
  };
}

function zoneExtra(body: Body) {
  const days = Number(body.working_days);
  if (!String(body.name || "").trim()) throw new HttpError(422, "validation_error", "Enter a zone name.", { name: "Enter a zone name." });
  if (!String(body.code || "").trim()) throw new HttpError(422, "validation_error", "Enter a short code.", { code: "Enter a short code." });
  if (!Number.isInteger(days) || days < 1 || days > 31) {
    throw new HttpError(422, "validation_error", "Enter working days from 1 to 31.", { working_days: "Enter working days from 1 to 31." });
  }
  return {
    code: String(body.code).trim(),
    state: String(body.state || ""),
    city: String(body.city || ""),
    country: String(body.country || ""),
    working_days: days,
    notes: String(body.notes || ""),
    is_active: body.is_active !== false && body.is_active !== "false",
  };
}

async function saveZone(campusId: string, body: Body, id?: string) {
  const extra = zoneExtra(body);
  const name = String(body.name).trim();
  try {
    if (id) {
      const current = await prisma.wageZone.findFirst({ where: { id, campusId } });
      if (!current) throw notFound("wage zone");
    }
    const zone = id
      ? await prisma.wageZone.update({ where: { id }, data: { name } })
      : await prisma.wageZone.create({ data: { campusId, name } });
    const extras = await readObject(campusId, ZONE_EXTRAS);
    extras[zone.id] = extra;
    await writeObject(campusId, ZONE_EXTRAS, extras);
    return { id: zone.id };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new HttpError(409, "conflict", "A wage zone with that name is already saved.");
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") throw notFound("wage zone");
    throw error;
  }
}

async function saveSkill(campusId: string, body: Body, id?: string) {
  const name = String(body.name || "").trim();
  if (!name) throw new HttpError(422, "validation_error", "Enter a skill name.", { name: "Enter a skill name." });
  try {
    if (id) {
      const current = await prisma.wageSkill.findFirst({ where: { id, campusId } });
      if (!current) throw notFound("wage skill");
    }
    const skill = id
      ? await prisma.wageSkill.update({ where: { id }, data: { name } })
      : await prisma.wageSkill.create({ data: { campusId, name } });
    const extras = await readObject(campusId, SKILL_EXTRAS);
    extras[skill.id] = { is_active: body.is_active !== false && body.is_active !== "false" };
    await writeObject(campusId, SKILL_EXTRAS, extras);
    return { id: skill.id };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new HttpError(409, "conflict", "A skill with that name is already saved.");
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") throw notFound("wage skill");
    throw error;
  }
}

async function saveRate(campusId: string, body: Body, id?: string) {
  const amount = Number(body.monthly_minimum);
  const effective = String(body.effective_from || "").slice(0, 10);
  if (!(amount > 0)) throw new HttpError(422, "validation_error", "Enter a monthly minimum above zero.", { monthly_minimum: "Enter a monthly minimum above zero." });
  const zone = await prisma.wageZone.findFirst({ where: { id: String(body.zone_id || ""), campusId } });
  const skill = await prisma.wageSkill.findFirst({ where: { id: String(body.skill_id || ""), campusId } });
  if (!zone || !skill) throw new HttpError(422, "validation_error", "Choose a saved zone and skill.", { zone_id: "Choose a saved zone and skill." });
  try {
    if (id) {
      const current = await prisma.wageRate.findFirst({ where: { id, campusId } });
      if (!current) throw notFound("wage rate");
    }
    const rate = id
      ? await prisma.wageRate.update({
        where: { id },
        data: { zoneId: zone.id, skillId: skill.id, effectiveFrom: dateOnly(effective), amount: new Prisma.Decimal(amount.toFixed(2)) },
      })
      : await prisma.wageRate.create({
        data: { campusId, zoneId: zone.id, skillId: skill.id, effectiveFrom: dateOnly(effective), amount: new Prisma.Decimal(amount.toFixed(2)) },
      });
    return { id: rate.id };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new HttpError(409, "conflict", "That zone, skill, and date already has a rate.");
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") throw notFound("wage rate");
    throw error;
  }
}

async function deleteWage(campusId: string, kind: string, id: string) {
  if (kind === "zones") {
    const used = await prisma.wageRate.count({ where: { zoneId: id, campusId } });
    if (used) throw new HttpError(409, "conflict", "This zone has saved rates. Set it inactive to keep the history.");
    await prisma.wageZone.deleteMany({ where: { id, campusId } });
  } else if (kind === "skills") {
    const [rates, links] = await Promise.all([
      prisma.wageRate.count({ where: { skillId: id, campusId } }),
      prisma.staffWageSkill.count({ where: { skillId: id, staff: { campusId } } }),
    ]);
    if (rates || links) throw new HttpError(409, "conflict", "This skill is used by a rate or an employee. Set it inactive to keep the history.");
    await prisma.wageSkill.deleteMany({ where: { id, campusId } });
  } else {
    await prisma.wageRate.deleteMany({ where: { id, campusId } });
  }
  return { id };
}

async function saveAssignments(campusId: string, body: Body) {
  const rows = Array.isArray(body.rows) ? body.rows as Array<{ staff_id?: unknown; skill_id?: unknown }> : [];
  await prisma.$transaction(async (tx) => {
    for (const row of rows) {
      const staffId = String(row.staff_id || "");
      const staff = await tx.staff.findFirst({ where: { id: staffId, campusId }, select: { id: true } });
      if (!staff) throw new HttpError(422, "validation_error", "Choose an employee from this school.", { staff_id: "Choose an employee from this school." });
      await tx.staffWageSkill.deleteMany({ where: { staffId } });
      const skillId = row.skill_id ? String(row.skill_id) : "";
      if (!skillId) continue;
      const skill = await tx.wageSkill.findFirst({ where: { id: skillId, campusId }, select: { id: true } });
      if (!skill) throw new HttpError(422, "validation_error", "Choose a saved skill.", { skill_id: "Choose a saved skill." });
      await tx.staffWageSkill.create({ data: { staffId, skillId } });
    }
  });
  return { count: rows.length };
}

function packageDocument(body: Body) {
  const name = String(body.name || "").trim();
  const annual = Number(body.annual_days);
  const monthly = Number(body.max_monthly_days);
  if (!name) throw new HttpError(422, "validation_error", "Enter a leave package name.", { name: "Enter a leave package name." });
  if (!Number.isFinite(annual) || annual < 0 || annual > 366 || !Number.isFinite(monthly) || monthly < 0 || monthly > 31) {
    throw new HttpError(422, "validation_error", "Enter the saved annual and monthly caps.", { annual_days: "Enter the saved annual and monthly caps." });
  }
  return { name, document: { annual_days: String(annual), max_monthly_days: String(monthly) } };
}

async function leavePackages(campusId: string) {
  const [packages, links] = await Promise.all([
    prisma.leavePackage.findMany({ where: { campusId }, orderBy: { name: "asc" } }),
    prisma.staffLeavePackage.findMany({ where: { package: { campusId } } }),
  ]);
  return {
    policies: packages.map((row) => {
      const document = row.document && typeof row.document === "object" && !Array.isArray(row.document) ? row.document as Extra : {};
      return { id: row.id, name: row.name, annual_days: document.annual_days ?? null, max_monthly_days: document.max_monthly_days ?? null };
    }),
    assignments: links.map((link) => ({ staff_id: link.staffId, policy_id: link.packageId, enabled: true })),
  };
}

async function saveLeavePackage(campusId: string, body: Body, id?: string) {
  const next = packageDocument(body);
  try {
    if (id) {
      const current = await prisma.leavePackage.findFirst({ where: { id, campusId } });
      if (!current) throw notFound("leave package");
    }
    const row = id
      ? await prisma.leavePackage.update({ where: { id }, data: { name: next.name, document: next.document } })
      : await prisma.leavePackage.create({ data: { campusId, name: next.name, document: next.document } });
    return { id: row.id };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new HttpError(409, "conflict", "A leave package with that name is already saved.");
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") throw notFound("leave package");
    throw error;
  }
}

async function deleteLeavePackage(campusId: string, id: string) {
  const used = await prisma.staffLeavePackage.count({ where: { packageId: id, package: { campusId } } });
  if (used) throw new HttpError(409, "conflict", "Assigned policies are kept for payroll history and cannot be deleted.");
  await prisma.leavePackage.deleteMany({ where: { id, campusId } });
  return { id };
}

async function assignLeave(campusId: string, body: Body) {
  const staffIds = Array.isArray(body.staff_ids) ? body.staff_ids.map(String) : [];
  const known = await prisma.leavePackage.findMany({ where: { campusId }, select: { id: true } });
  const decision = leaveAssignment({
    enabled: body.enabled === true,
    policyId: body.policy_id ? String(body.policy_id) : null,
    knownPackageIds: known.map((row) => row.id),
  });
  await prisma.$transaction(async (tx) => {
    for (const staffId of staffIds) {
      const staff = await tx.staff.findFirst({ where: { id: staffId, campusId }, select: { id: true } });
      if (!staff) throw new HttpError(422, "validation_error", "Choose an employee from this school.", { staff_id: "Choose an employee from this school." });
      await tx.staffLeavePackage.deleteMany({ where: { staffId } });
      if (decision.action === "assign" && decision.packageId) {
        await tx.staffLeavePackage.create({ data: { staffId, packageId: decision.packageId } });
      }
    }
  });
  return { count: staffIds.length, package_id: decision.packageId };
}

async function policyForYear(campusId: string, financialYear: number) {
  return prisma.payrollPolicy.findFirst({ where: { campusId, fyStartYear: financialYear }, orderBy: { revision: "desc" } });
}

async function benefitSchedules(campusId: string, url: URL) {
  const kind = url.searchParams.get("kind") || "bonus";
  const policyId = url.searchParams.get("policy_id");
  const policy = policyId
    ? await prisma.payrollPolicy.findFirst({ where: { id: policyId, campusId } })
    : await policyForYear(campusId, Number(url.searchParams.get("financial_year")));
  if (!policy) return { rows: [], policy_id: null, source_hash: null };
  return benefitScheduleView(policy.bonusSchedule, policy.fyStartYear, kind, policy.id);
}

function valuesOf(document: Prisma.JsonValue) {
  if (!document || typeof document !== "object" || Array.isArray(document)) return {} as Extra;
  const values = (document as Extra).values;
  return values && typeof values === "object" && !Array.isArray(values) ? values as Extra : {};
}

function serviceYears(joining: string | null, asOf: string) {
  if (!joining) return null;
  const start = Date.parse(`${joining}T00:00:00Z`);
  const end = Date.parse(`${asOf}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
  return ((end - start) / 31557600000).toFixed(2);
}

async function benefits(campusId: string, url: URL) {
  const kind = url.searchParams.get("kind") || "bonus";
  const asOf = url.searchParams.get("as_of") || "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf)) throw new HttpError(422, "validation_error", "Choose a report date.", { as_of: "Choose a report date." });
  const financialYear = fyStartYear(asOf);
  const policy = await policyForYear(campusId, financialYear);
  const view = benefitScheduleView(policy?.bonusSchedule, financialYear, kind, policy?.id ?? null);
  const installment = view.rows.find((row) => row.id === url.searchParams.get("installment_id")) || view.rows[0] || null;
  const entries = await prisma.payrollEntry.findMany({
    where: { status: "LOCKED", run: { campusId } },
    include: { staff: true, run: true },
  });
  const latest = new Map<string, (typeof entries)[number]>();
  for (const entry of entries) {
    const stamp = `${entry.run.year}-${String(entry.run.month).padStart(2, "0")}-01`;
    if (stamp > asOf) continue;
    const current = latest.get(entry.staffId);
    const currentStamp = current ? `${current.run.year}-${String(current.run.month).padStart(2, "0")}-01` : "";
    if (!current || stamp > currentStamp) latest.set(entry.staffId, entry);
  }
  const people = [...latest.values()];
  const dayRows = people.length
    ? await prisma.salaryDay.findMany({ where: { campusId, staffId: { in: people.map((entry) => entry.staffId) }, NOT: { year: 0 } } })
    : [];
  const lookback = Number(installment?.lookback_months);
  const facts = people.map((entry) => {
    const end = new Date(Date.UTC(entry.run.year, entry.run.month - 1, 1));
    let paidDays: string | null = null;
    if (lookback > 0) {
      let total = 0;
      let missing = false;
      for (let index = 0; index < lookback; index += 1) {
        const cursor = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - index, 1));
        const day = dayRows.find((row) => row.staffId === entry.staffId && row.year === cursor.getUTCFullYear() && row.month === cursor.getUTCMonth() + 1);
        if (day?.paidDays == null) {
          missing = true;
          break;
        }
        total += Number(day.paidDays);
      }
      paidDays = missing ? null : total.toFixed(2);
    }
    return {
      staff_id: entry.staffId,
      employee_name: personName(entry.staff),
      employee_code: entry.staff.employeeId,
      paid_days: paidDays,
      base_amount: entry.gross?.toString() ?? null,
      joining_date: isoDate(entry.staff.joiningDate),
      service_years: serviceYears(isoDate(entry.staff.joiningDate), asOf),
    };
  });
  const values = valuesOf(policy?.document ?? null);
  const locks = await readObject(campusId, BENEFIT_LOCKS);
  const lockKey = `${kind}|${asOf}|${installment?.id || ""}`;
  const campus = await prisma.campus.findUnique({ where: { id: campusId }, select: { currencyCode: true } });
  return benefitReport({
    kind,
    facts,
    requiredDays: installment?.min_present_days == null ? null : String(installment.min_present_days),
    percent: values.bonus_percent == null ? null : String(values.bonus_percent),
    cap: values.bonus_cap == null ? null : String(values.bonus_cap),
    wageDays: values.gratuity_wage_days == null ? null : String(values.gratuity_wage_days),
    monthDays: values.gratuity_month_days == null ? null : String(values.gratuity_month_days),
    policyId: policy?.id ?? null,
    currency: campus?.currencyCode ?? null,
    locked: Boolean(locks[lockKey]),
    asOf,
    installmentId: installment?.id ?? null,
  });
}

async function lockBenefits(campusId: string, body: Body) {
  const kind = String(body.kind || "");
  const asOf = String(body.as_of || "");
  const installment = body.installment_id ? String(body.installment_id) : "";
  if (!kind || !/^\d{4}-\d{2}-\d{2}$/.test(asOf) || !body.source_hash) {
    throw new HttpError(422, "validation_error", "Review the benefit report before locking it.", { source_hash: "Review the benefit report before locking it." });
  }
  const locks = await readObject(campusId, BENEFIT_LOCKS);
  const key = `${kind}|${asOf}|${installment}`;
  const current = locks[key];
  if (current && typeof current === "object" && (current as Extra).source_hash === body.source_hash) return { locked: true };
  if (current) throw new HttpError(409, "conflict", "This benefit report was already locked from a different review.");
  locks[key] = { source_hash: String(body.source_hash), locked_at: new Date().toISOString() };
  await writeObject(campusId, BENEFIT_LOCKS, locks);
  return { locked: true };
}

async function mappings(campusId: string) {
  const stored = await readObject(campusId, MAPPINGS);
  const rows = Array.isArray(stored.rows) ? stored.rows as MappingRow[] : [];
  const members = Array.isArray(stored.members) ? stored.members as MappingMember[] : [];
  const people = await prisma.staff.findMany({ where: { campusId }, select: { id: true, firstName: true, lastName: true } });
  const names = new Map(people.map((person) => [person.id, personName(person)]));
  return {
    rows,
    members: members.map((member) => ({ ...member, employee_name: names.get(member.staff_id) ?? null })),
  };
}

async function saveMapping(campusId: string, body: Body, id?: string) {
  const current = await mappings(campusId);
  const saved = saveAttendanceMapping(current, body, id);
  await writeObject(campusId, MAPPINGS, { rows: saved.rows, members: saved.members });
  return { id: saved.savedId };
}

async function reportRows(campusId: string, url: URL) {
  const month = monthOf(url.searchParams.get("month"));
  const runId = url.searchParams.get("run_id");
  const [entries, attendance, days, campus, payments, reversals] = await Promise.all([
    prisma.payrollEntry.findMany({
      where: { run: { campusId, year: month.year, month: month.month, ...(runId ? { id: runId } : {}) } },
      include: { staff: { include: { department: true } }, run: true },
    }),
    prisma.staffAttendance.findMany({
      where: { date: { gte: dateOnly(month.start, "month"), lte: dateOnly(month.end, "month") }, staff: { campusId } },
    }),
    prisma.salaryDay.findMany({ where: { campusId, year: month.year, month: month.month } }),
    prisma.campus.findUnique({ where: { id: campusId }, select: { currencyCode: true } }),
    prisma.payrollPayment.findMany({ where: { campusId } }),
    readObject(campusId, PAYMENT_REVERSALS),
  ]);
  const staffIds = [...new Set([
    ...entries.map((entry) => entry.staffId),
    ...attendance.map((row) => row.staffId),
    ...days.map((row) => row.staffId),
  ])];
  const people = staffIds.length
    ? await prisma.staff.findMany({ where: { campusId, id: { in: staffIds } }, include: { department: true } })
    : [];
  const muster = {
    days: month.days,
    rows: people.map((person) => {
      const daily = attendance
        .filter((row) => row.staffId === person.id)
        .map((row) => ({ date: isoDate(row.date), status: row.status }));
      const count = (status: string) => daily.filter((row) => row.status === status).length;
      return {
        staff_id: person.id,
        employee_code: person.employeeId,
        employee_name: personName(person),
        daily,
        total_present: count("PRESENT"),
        total_absent: count("ABSENT"),
        total_leave: count("LEAVE"),
        total_late: count("LATE"),
        missing_days: month.days.length - daily.length,
      };
    }),
  };
  const register = entries.map((entry) => {
    const paid = payments
      .filter((payment) => payment.entryId === entry.id && !reversals[payment.id])
      .reduce((total, payment) => total + Number(payment.amount), 0);
    const salaryDay = days.find((row) => row.staffId === entry.staffId);
    return {
      entry_id: entry.id,
      run_id: entry.runId,
      staff_id: entry.staffId,
      employee_code: entry.staff.employeeId,
      employee_name: personName(entry.staff),
      department: entry.staff.department?.name ?? null,
      category: null,
      shift: null,
      currency: campus?.currencyCode ?? null,
      rate: entry.gross?.toString() ?? null,
      gross: entry.gross?.toString() ?? null,
      net: entry.net?.toString() ?? null,
      deductions: null,
      paid_days: salaryDay?.paidDays?.toString() ?? null,
      base_days: null,
      breakdown: [],
      bank: null,
      paid: payments.some((payment) => payment.entryId === entry.id) ? paid.toFixed(2) : null,
      lock_status: entry.status === "LOCKED" ? "locked" : "draft",
      uan: null,
      pf_wages: null,
      employee_pf: null,
      employer_pf: null,
      eps: null,
      admin: null,
      account_1: null,
      account_2: null,
      account_10: null,
      challan: null,
      esic: null,
      pt: null,
    };
  });
  return { month, muster, register };
}

function filtered(rows: Array<Record<string, unknown>>, url: URL) {
  const search = (url.searchParams.get("search") || "").toLocaleLowerCase();
  return rows.filter((row) => {
    if (search && !`${row.employee_name || ""} ${row.employee_code || ""}`.toLocaleLowerCase().includes(search)) return false;
    if (url.searchParams.get("department") && row.department !== url.searchParams.get("department")) return false;
    if (url.searchParams.get("status") && row.lock_status !== url.searchParams.get("status")) return false;
    return true;
  });
}

function reportFile(kind: string, payload: Awaited<ReturnType<typeof reportRows>>, url: URL) {
  const format = url.searchParams.get("format");
  if (!format) return null;
  const rows = kind === "muster" ? payload.muster.rows : filtered(payload.register, url);
  if (format === "pdf") {
    const lines = kind === "muster"
      ? payload.muster.rows.map((row) => `${row.employee_code || ""} ${row.employee_name || ""} present ${row.total_present} missing ${row.missing_days}`)
      : (rows as typeof payload.register).map((row) => `${row.employee_code || ""} ${row.employee_name || ""} gross ${row.gross || ""} net ${row.net || ""}`);
    return pdfFile([`${kind} ${payload.month.iso}`, ...lines], `${kind}-${payload.month.iso}.pdf`);
  }
  const table = kind === "muster"
    ? [["code", "name", "present", "absent", "leave", "late", "missing"], ...payload.muster.rows.map((row) => [row.employee_code, row.employee_name, row.total_present, row.total_absent, row.total_leave, row.total_late, row.missing_days])]
    : [["code", "name", "gross", "net", "paid_days"], ...(rows as typeof payload.register).map((row) => [row.employee_code, row.employee_name, row.gross, row.net, row.paid_days])];
  return csvFile(table.map((row) => row.map((cell) => String(cell ?? ""))), `${kind}-${payload.month.iso}.csv`);
}

async function salaryJournal(campusId: string, url: URL) {
  const month = monthOf(url.searchParams.get("month"));
  const entries = await prisma.payrollEntry.findMany({
    where: { status: "LOCKED", run: { campusId, year: month.year, month: month.month } },
    include: { staff: true },
  });
  const lines = [
    `Salary journal ${month.iso}`,
    ...entries.map((entry) => `${entry.staff.employeeId} ${personName(entry.staff)} gross ${entry.gross?.toString() || ""} net ${entry.net?.toString() || ""}`),
  ];
  return pdfFile(lines, `salary-journal-${month.iso}.pdf`);
}

export async function dispatchSlice4(campusId: string, method: string, parts: string[], body: Body, url: URL): Promise<unknown> {
  const [root, second, third] = parts;
  if (root === "wage-catalog" && method === "GET") return wageCatalog(campusId);
  if (root === "wage-zones" && method === "POST" && !second) return saveZone(campusId, body);
  if (root === "wage-zones" && second && method === "PATCH") return saveZone(campusId, body, second);
  if (root === "wage-skills" && method === "POST" && !second) return saveSkill(campusId, body);
  if (root === "wage-skills" && second && method === "PATCH") return saveSkill(campusId, body, second);
  if (root === "wage-rates" && method === "POST" && !second) return saveRate(campusId, body);
  if (root === "wage-rates" && second && method === "PATCH") return saveRate(campusId, body, second);
  if ((root === "wage-zones" || root === "wage-skills" || root === "wage-rates") && second && method === "DELETE") {
    return deleteWage(campusId, root === "wage-zones" ? "zones" : root === "wage-skills" ? "skills" : "rates", second);
  }
  if (root === "wage-assignments" && method === "PUT") return saveAssignments(campusId, body);
  if (root === "leave-packages" && method === "GET" && !second) return leavePackages(campusId);
  if (root === "leave-packages" && second === "assign" && method === "POST") return assignLeave(campusId, body);
  if (root === "leave-package-policies" && method === "POST" && !second) return saveLeavePackage(campusId, body);
  if (root === "leave-package-policies" && second && method === "PATCH") return saveLeavePackage(campusId, body, second);
  if (root === "leave-package-policies" && second && method === "DELETE") return deleteLeavePackage(campusId, second);
  if (root === "benefit-schedules" && method === "GET") return benefitSchedules(campusId, url);
  if (root === "benefits" && method === "GET" && !second) return benefits(campusId, url);
  if (root === "benefits" && second === "lock" && method === "POST") return lockBenefits(campusId, body);
  if (root === "benefits" && (second === "pdf" || second === "export") && method === "GET") {
    const report = await benefits(campusId, url);
    const lines = [`${url.searchParams.get("kind") || "benefit"} ${url.searchParams.get("as_of") || ""}`, ...report.entries.map((row) => `${row.employee_code || ""} ${row.employee_name || ""} ${row.amount || ""}`)];
    if (second === "pdf") return pdfFile(lines, `benefits-${url.searchParams.get("kind") || "report"}.pdf`);
    return csvFile([["code", "name", "amount"], ...report.entries.map((row) => [row.employee_code || "", row.employee_name || "", row.amount || ""])], "benefits.csv");
  }
  if ((root === "mappings" || (root === "records" && second === "mappings")) && method === "GET" && !third) return mappings(campusId);
  if ((root === "mappings" || (root === "records" && second === "mappings")) && method === "POST" && !third) return saveMapping(campusId, body);
  if (root === "mappings" && second && method === "PATCH") return saveMapping(campusId, body, second);
  if (root === "records" && second === "mappings" && third && method === "PATCH") return saveMapping(campusId, body, third);
  if ((root === "muster" || root === "salary-register" || root === "challans" || root === "export") && method === "GET") {
    const payload = await reportRows(campusId, url);
    const file = reportFile(root === "salary-register" || root === "export" ? "register" : root === "challans" ? "challan" : "muster", payload, url);
    if (file) return file;
    if (root === "muster") return payload.muster;
    if (root === "challans") return { rows: filtered(payload.register, url), totals_by_currency: {}, days: payload.muster.days };
    return { rows: filtered(payload.register, url), days: payload.muster.days };
  }
  if (root === "bill-book" && second === "salary-journal.pdf" && method === "GET") return salaryJournal(campusId, url);
  return null;
}

