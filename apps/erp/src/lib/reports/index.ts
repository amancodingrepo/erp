import { InvoiceStatus, StudentStatus } from "@prisma/client";
import { parseDateOnly } from "@/lib/campus";
import { prisma } from "@/lib/db";
import { notFound } from "@/lib/errors";
import { monthlyReport } from "@/lib/services/attendance";
import { dueSearch } from "@/lib/services/fees";
import { CHEQUE_BOUNCES_KEY, parseChequeBounces } from "@/lib/services/fees-cheque";
import { listConcessions } from "@/lib/services/fees-concessions";
import { isContraNote, isRefundNote } from "@/lib/services/fees-refund";
import {
  completedYears,
  countBy,
  dailyAttendanceRows,
  libraryIssueRows,
  noticeViewRows,
  orderRows,
  payrollSlipRows,
  staffAttendanceSummary,
  storeOrderRows,
  strengthRows,
  subtotalRow,
  sumBy,
  visitorRows,
  resultSummaryRows,
  examAbsentRows,
  consolidatedPerformanceRows,
  reportCardRows,
  portalCode,
  udiseEnrolmentRows,
  udiseGaps,
  daycareRows,
  daycareVisitRows,
  hostelRoomRows,
  labelMatches,
  libraryStockRows,
  messageRows,
  payrollElementRows,
  storeCategoryRows,
  timetableRows,
  fuelLogRows,
} from "./aggregate";
import { listFuelLogs } from "@/lib/services/campus-transport-ops";
import { parseWeedoutRows, weededQtyFor } from "@/lib/services/library";
import { listStaffExtras } from "@/lib/services/hr-transport";
import { listStoreOrders } from "@/lib/services/engagement";
import { listCoScholastic } from "@/lib/services/campus-coscholastic";
import { REGISTER_BY_KIND } from "@/lib/services/registers";
import { listRegister } from "@/lib/services/registers-store";
import { admissionTestReportGrain } from "@/lib/services/campus-admission-tests";
import { attendanceVariant, definitionFor, examVariant, feeVariant, moduleVariant, readReportSettings, statutoryVariant, studentVariant, type AttendanceVariant, type ExamVariant, type FeeVariant, type ModuleVariant, type StatutoryVariant, type StudentVariant } from "./definitions";
import { type ReportResult } from "./keys";
import { assertReportFilters } from "./access";
import { pickReportColumns, reportDayBounds, resolveReportKey } from "./schema";

export type { ReportKey, ReportResult } from "./keys";
export { REPORT_KEYS, isReportKey } from "./keys";
export {
  listReportCatalog,
  parseReportFilters,
  pickReportColumns,
  reportSchema,
  resolveReportKey,
  toCsv,
  toPdf,
  toXlsx,
  pdfFilename,
  csvFilename,
  xlsxFilename,
} from "./schema";
export {
  readReportSettings,
  saveReportSettings,
  seedDefinitions,
} from "./definitions";
export { reportBanner, reportPdfDocument } from "./document";

type Filters = {
  classId?: string;
  sectionId?: string;
  from?: string;
  to?: string;
  feeGroupId?: string;
  category?: string;
};

function cutRows<T>(rows: T[], limit: number) {
  if (rows.length <= limit) return { rows, truncated: false };
  return { rows: rows.slice(0, limit), truncated: true };
}

const STRENGTH_GROUP = ["class", "section", "gender"];

function strengthGroup(groupBy?: string[]) {
  if (groupBy?.length && groupBy.every((field) => STRENGTH_GROUP.includes(field))) return groupBy;
  return STRENGTH_GROUP;
}

function presentReport(
  report: ReportResult,
  definition: { title: string; columns: string[]; sort: string[]; subtotal: boolean },
): ReportResult {
  const picked = pickReportColumns({ ...report, title: definition.title }, definition.columns);
  const rows = orderRows(picked.rows, picked.columns, definition.sort);
  const total = definition.subtotal ? subtotalRow(rows, picked.columns) : null;
  return {
    ...picked,
    rows: total ? [...rows, total] : rows,
    ...(report.truncated ? { truncated: true } : {}),
  };
}

export async function runReport(
  key: string,
  campusId: string,
  filters: Filters,
  groupBy?: string[],
): Promise<ReportResult> {
  await assertReportFilters(campusId, filters);
  const variant = studentVariant(key);
  if (variant) return runStudentVariant(variant, campusId, filters, groupBy);
  const fee = feeVariant(key);
  if (fee) return runFeeVariant(fee, campusId, filters);
  const attendance = attendanceVariant(key);
  if (attendance) return runAttendanceVariant(attendance, campusId, filters, groupBy);
  const exam = examVariant(key);
  if (exam) return runExamVariant(exam, campusId, filters);
  const statutory = statutoryVariant(key);
  if (statutory) return runStatutoryVariant(statutory, campusId, filters);
  const moduleReport = moduleVariant(key);
  if (moduleReport) return runModuleVariant(moduleReport, campusId, filters);
  const resolved = resolveReportKey(key);
  switch (resolved) {
    case "students":
      return studentInfo(campusId, filters);
    case "strength":
      return strength(campusId, filters, groupBy);
    case "daily-collection":
      return dailyCollection(campusId, filters);
    case "head-collection":
      return headCollection(campusId, filters);
    case "dues":
      return dues(campusId, filters);
    case "attendance-register":
      return attendanceRegister(campusId, filters);
    case "daily-attendance":
      return dailyAttendance(campusId, filters);
    case "attendance-percent":
      return attendancePercent(campusId, filters);
    case "notice-views":
      return noticeViews(campusId);
    case "exam-results":
      return examResults(campusId);
    case "user-log":
      return userLog(campusId);
    case "payment-log":
      return paymentLog(campusId, filters);
    case "audit":
      return auditTrail(campusId);
    case "staff":
      return staffDirectory(campusId);
    case "disabled-students":
      return disabledStudents(campusId);
    case "library-issues":
      return libraryIssues(campusId);
    case "payroll":
      return payroll(campusId);
    case "visitors":
      return visitors(campusId);
    case "store-orders":
      return storeOrders(campusId);
    case "result-summary":
      return resultSummary(campusId);
    case "exam-absent":
      return examAbsent(campusId);
    case "consolidated-performance":
      return consolidatedPerformance(campusId);
    case "admission-tests":
      return admissionTests(campusId);
    case "fuel-logs":
      return fuelLogs(campusId);
    case "transport-students":
      return transportStudents(campusId, filters);
    case "hostel-students":
      return hostelStudents(campusId, filters);
    case "student-log":
      return studentLog(campusId, filters);
    case "backlog":
      return backlog(campusId, filters);
    case "admission-summary":
      return admissionSummary(campusId, filters);
  }
}

export async function runPresentedReport(
  key: string,
  campusId: string,
  filters: Filters,
) {
  const variant = studentVariant(key);
  const fee = feeVariant(key);
  const attendance = attendanceVariant(key);
  const exam = examVariant(key);
  const statutory = statutoryVariant(key);
  const moduleReport = moduleVariant(key);
  if (variant?.mode === "blocked" || fee?.mode === "blocked" || attendance?.mode === "blocked" || exam?.mode === "blocked" || moduleReport?.mode === "blocked") throw notFound("report");
  const resolved = variant ? variant.key : fee ? fee.key : attendance ? attendance.key : exam ? exam.key : statutory ? statutory.key : moduleReport ? moduleReport.key : resolveReportKey(key);
  const definition = await definitionFor(campusId, resolved);
  const report = await runReport(resolved, campusId, filters, definition.groupBy);
  return presentReport(report, definition);
}

async function strength(
  campusId: string,
  filters: Filters,
  groupBy?: string[],
): Promise<ReportResult> {
  const fields = strengthGroup(groupBy);
  if (fields.length === 3 && fields[0] === "class" && fields[1] === "section" && fields[2] === "gender") {
    const enrollments = await prisma.studentEnrollment.findMany({
      where: {
        isCurrent: true,
        ...(filters.classId ? { classId: filters.classId } : {}),
        ...(filters.sectionId ? { sectionId: filters.sectionId } : {}),
        student: { campusId, status: StudentStatus.ACTIVE },
      },
      include: {
        class: { select: { name: true } },
        section: { select: { name: true } },
        student: { select: { gender: true } },
      },
    });
    const rows = strengthRows(
      enrollments.map((row) => ({
        className: row.class.name,
        sectionName: row.section.name,
        gender: row.student.gender,
      })),
    );
    return {
      title: "Student strength",
      columns: ["class", "section", "gender", "count"],
      rows,
    };
  }
  return strengthFacts(campusId, filters, fields, false);
}

function enrollmentWhere(filters: Filters) {
  return {
    isCurrent: true,
    ...(filters.classId ? { classId: filters.classId } : {}),
    ...(filters.sectionId ? { sectionId: filters.sectionId } : {}),
  };
}

async function workingSession(campusId: string) {
  const campus = await prisma.campus.findUnique({
    where: { id: campusId },
    select: { currentSessionId: true, timezone: true },
  });
  const session = campus?.currentSessionId
    ? await prisma.academicSession.findFirst({
        where: { id: campus.currentSessionId, campusId },
        select: { id: true, startDate: true },
      })
    : null;
  const fallback = session
    ? null
    : await prisma.academicSession.findFirst({
        where: { campusId, isCurrent: true },
        select: { id: true, startDate: true },
      });
  return { session: session ?? fallback, timeZone: campus?.timezone ?? "" };
}

function asOfDate(start: Date | null | undefined, timeZone: string, now: Date) {
  if (start) return start.toISOString().slice(0, 10);
  if (!timeZone) return now.toISOString().slice(0, 10);
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
    const token = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
    const year = token("year");
    const month = token("month");
    const day = token("day");
    if (!year || !month || !day) return now.toISOString().slice(0, 10);
    return `${year}-${month}-${day}`;
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

function studentName(row: { firstName: string; lastName: string | null }) {
  return [row.firstName, row.lastName].filter(Boolean).join(" ");
}

async function strengthFacts(
  campusId: string,
  filters: Filters,
  groupBy: string[],
  rteOnly: boolean,
): Promise<ReportResult> {
  const { session, timeZone } = await workingSession(campusId);
  const asOf = asOfDate(session?.startDate, timeZone, new Date());
  const enrollments = await prisma.studentEnrollment.findMany({
    where: {
      ...enrollmentWhere(filters),
      student: {
        campusId,
        status: StudentStatus.ACTIVE,
        ...(rteOnly ? { isRte: true } : {}),
      },
    },
    include: {
      class: { select: { name: true } },
      section: { select: { name: true } },
      student: {
        select: {
          gender: true,
          dob: true,
          religion: true,
          nationality: true,
          house: { select: { name: true } },
          category: { select: { name: true } },
        },
      },
    },
  });
  const facts = enrollments.map((row) => ({
    class: row.class.name,
    section: row.section.name,
    gender: row.student.gender ?? "",
    house: row.student.house?.name ?? "",
    category: row.student.category?.name ?? "",
    religion: row.student.religion ?? "",
    nationality: row.student.nationality ?? "",
    age: row.student.dob ? completedYears(row.student.dob.toISOString(), asOf) : "",
  }));
  return {
    title: "Student strength",
    columns: [...groupBy, "count"],
    rows: countBy(facts, groupBy),
  };
}

async function rteStudents(campusId: string, filters: Filters): Promise<ReportResult> {
  const rows = await prisma.student.findMany({
    where: {
      campusId,
      status: StudentStatus.ACTIVE,
      isRte: true,
      ...(filters.classId || filters.sectionId
        ? { enrollments: { some: enrollmentWhere(filters) } }
        : {}),
    },
    include: {
      enrollments: {
        where: { isCurrent: true },
        include: { class: true, section: true },
        take: 1,
      },
    },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    take: 501,
  });
  const limited = cutRows(rows, 500);
  return {
    title: "RTE students",
    columns: ["admissionNo", "name", "class", "section", "mobile"],
    ...(limited.truncated ? { truncated: true } : {}),
    rows: limited.rows.map((row) => ({
      admissionNo: row.admissionNo,
      name: studentName(row),
      class: row.enrollments[0]?.class.name ?? null,
      section: row.enrollments[0]?.section.name ?? null,
      mobile: row.mobile,
    })),
  };
}

async function studentsWithoutInvoice(campusId: string, filters: Filters): Promise<ReportResult> {
  const { session } = await workingSession(campusId);
  const columns = ["admissionNo", "name", "class", "section", "mobile"];
  if (!session) return { title: "Students without a fee invoice", columns, rows: [] };
  const rows = await prisma.student.findMany({
    where: {
      campusId,
      status: StudentStatus.ACTIVE,
      enrollments: { some: { ...enrollmentWhere(filters), sessionId: session.id } },
      invoices: { none: { sessionId: session.id } },
    },
    include: {
      enrollments: {
        where: { isCurrent: true, sessionId: session.id },
        include: { class: true, section: true },
        take: 1,
      },
    },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    take: 501,
  });
  const limited = cutRows(rows, 500);
  return {
    title: "Students without a fee invoice",
    columns,
    ...(limited.truncated ? { truncated: true } : {}),
    rows: limited.rows.map((row) => ({
      admissionNo: row.admissionNo,
      name: studentName(row),
      class: row.enrollments[0]?.class.name ?? null,
      section: row.enrollments[0]?.section.name ?? null,
      mobile: row.mobile,
    })),
  };
}

async function siblingReport(campusId: string, filters: Filters): Promise<ReportResult> {
  const links = await prisma.studentGuardian.findMany({
    where: {
      student: {
        campusId,
        status: StudentStatus.ACTIVE,
        ...(filters.classId || filters.sectionId
          ? { enrollments: { some: enrollmentWhere(filters) } }
          : {}),
      },
    },
    include: {
      guardian: {
        select: {
          name: true,
          links: {
            where: { student: { campusId, status: StudentStatus.ACTIVE } },
            select: { studentId: true, student: { select: { admissionNo: true } } },
          },
        },
      },
      student: {
        select: {
          id: true,
          admissionNo: true,
          firstName: true,
          lastName: true,
          enrollments: {
            where: { isCurrent: true },
            include: { class: { select: { name: true } }, section: { select: { name: true } } },
            take: 1,
          },
        },
      },
    },
    take: 501,
  });
  const limited = cutRows(links, 500);
  const rows = limited.rows.flatMap((link) => {
    const siblings = link.guardian.links.filter((other) => other.studentId !== link.student.id);
    if (!siblings.length) return [];
    return [{
      admissionNo: link.student.admissionNo,
      name: studentName(link.student),
      class: link.student.enrollments[0]?.class.name ?? null,
      section: link.student.enrollments[0]?.section.name ?? null,
      guardian: link.guardian.name,
      relation: link.relation,
      siblingAdmissionNo: siblings.map((other) => other.student.admissionNo).filter(Boolean).join(", "),
    }];
  });
  return {
    title: "Parent and sibling",
    columns: ["admissionNo", "name", "class", "section", "guardian", "relation", "siblingAdmissionNo"],
    rows,
    ...(limited.truncated ? { truncated: true } : {}),
  };
}

async function runStudentVariant(
  variant: StudentVariant,
  campusId: string,
  filters: Filters,
  groupBy?: string[],
): Promise<ReportResult> {
  if (variant.mode === "blocked") throw notFound("report");
  if (variant.mode === "rte") return rteStudents(campusId, filters);
  if (variant.mode === "no-fee-invoice") return studentsWithoutInvoice(campusId, filters);
  if (variant.mode === "siblings") return siblingReport(campusId, filters);
  const supported = variant.columns.filter((column) => column !== "count") as readonly string[];
  const requested = groupBy?.length && groupBy.every((field) => supported.includes(field))
    ? groupBy
    : [...variant.groupBy];
  return strengthFacts(campusId, filters, requested, variant.mode === "rte-count");
}

function paidAtRange(filters: Filters) {
  const paidAt = reportDayBounds(filters.from, filters.to);
  return paidAt ? { paidAt } : {};
}

function invoiceStudentWhere(campusId: string, filters: Filters) {
  return {
    campusId,
    ...(filters.classId || filters.sectionId
      ? { enrollments: { some: enrollmentWhere(filters) } }
      : {}),
  };
}

function openInvoiceWhere(campusId: string, filters: Filters) {
  return {
    status: { in: [InvoiceStatus.DUE, InvoiceStatus.PARTIAL] },
    ...(filters.feeGroupId ? { master: { groupId: filters.feeGroupId } } : {}),
    student: invoiceStudentWhere(campusId, filters),
  };
}

/** Stored Decimal(12,2) back to paise, so a float does not invent a due. */
function rupees(value: { toString(): string }) {
  const n = Number(value.toString());
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

function lineBalance(line: { amount: { toString(): string }; fine: { toString(): string }; discount: { toString(): string }; paid: { toString(): string } }) {
  return Math.round((rupees(line.amount) + rupees(line.fine) - rupees(line.discount) - rupees(line.paid)) * 100) / 100;
}

function dayInRange(iso: string, filters: Filters) {
  const day = iso.slice(0, 10);
  if (filters.from && day < filters.from.slice(0, 10)) return false;
  if (filters.to && day > filters.to.slice(0, 10)) return false;
  return true;
}

async function runFeeVariant(variant: FeeVariant, campusId: string, filters: Filters): Promise<ReportResult> {
  if (variant.mode === "blocked") throw notFound("report");
  if (variant.mode === "collection-date") return collectionByDate(campusId, filters);
  if (variant.mode === "collection-method") return collectionByMethod(campusId, filters);
  if (variant.mode === "head-outstanding") return headOutstanding(campusId, filters);
  if (variant.mode === "dues-class") return duesByClass(campusId, filters);
  if (variant.mode === "refunds") return notedPayments(campusId, filters, "refund");
  if (variant.mode === "reversals") return notedPayments(campusId, filters, "contra");
  if (variant.mode === "bounces") return chequeBounces(campusId, filters);
  if (variant.mode === "concessions") return feeConcessions(campusId, filters);
  if (variant.mode === "structure") return feeStructure(campusId, filters);
  return routeDues(campusId, filters);
}

async function collectedPayments(campusId: string, filters: Filters) {
  return prisma.payment.findMany({
    where: {
      cancelledAt: null,
      amount: { gt: 0 },
      ...paidAtRange(filters),
      invoice: {
        ...(filters.feeGroupId ? { master: { groupId: filters.feeGroupId } } : {}),
        student: invoiceStudentWhere(campusId, filters),
      },
    },
    select: { amount: true, method: true, paidAt: true },
  });
}

async function collectionByDate(campusId: string, filters: Filters): Promise<ReportResult> {
  const payments = await collectedPayments(campusId, filters);
  return {
    title: "Collection by date",
    columns: ["paidAt", "amount", "count"],
    rows: sumBy(
      payments.map((row) => ({
        paidAt: row.paidAt.toISOString().slice(0, 10),
        amount: rupees(row.amount),
      })),
      ["paidAt"],
      ["amount"],
    ),
  };
}

async function collectionByMethod(campusId: string, filters: Filters): Promise<ReportResult> {
  const payments = await collectedPayments(campusId, filters);
  return {
    title: "Collection by method",
    columns: ["method", "amount", "count"],
    rows: sumBy(
      payments.map((row) => ({ method: row.method, amount: rupees(row.amount) })),
      ["method"],
      ["amount"],
    ),
  };
}

async function headOutstanding(campusId: string, filters: Filters): Promise<ReportResult> {
  const lines = await prisma.feeInvoiceLine.findMany({
    where: { invoice: openInvoiceWhere(campusId, filters) },
    select: { description: true, amount: true, fine: true, discount: true, paid: true },
  });
  return {
    title: "Fee head outstanding",
    columns: ["head", "balance", "count"],
    rows: sumBy(
      lines
        .map((line) => ({ head: line.description, balance: lineBalance(line) }))
        .filter((line) => line.balance > 0),
      ["head"],
      ["balance"],
    ),
  };
}

async function duesByClass(campusId: string, filters: Filters): Promise<ReportResult> {
  const lines = await prisma.feeInvoiceLine.findMany({
    where: { invoice: openInvoiceWhere(campusId, filters) },
    select: {
      amount: true,
      fine: true,
      discount: true,
      paid: true,
      invoice: {
        select: {
          student: {
            select: {
              enrollments: {
                where: { isCurrent: true },
                select: { class: { select: { name: true } } },
                take: 1,
              },
            },
          },
        },
      },
    },
  });
  return {
    title: "Dues by class",
    columns: ["class", "balance", "count"],
    rows: sumBy(
      lines
        .map((line) => ({
          class: line.invoice.student.enrollments[0]?.class.name ?? "",
          balance: lineBalance(line),
        }))
        .filter((line) => line.balance > 0),
      ["class"],
      ["balance"],
    ),
  };
}

async function notedPayments(campusId: string, filters: Filters, kind: "refund" | "contra"): Promise<ReportResult> {
  const payments = await prisma.payment.findMany({
    where: {
      note: {
        startsWith: kind === "refund" ? "refund of " : "contra of",
        mode: "insensitive",
      },
      ...paidAtRange(filters),
      invoice: { student: invoiceStudentWhere(campusId, filters) },
    },
    include: { invoice: { include: { student: true } } },
    orderBy: { paidAt: "desc" },
    take: 501,
  });
  const limited = cutRows(payments, 500);
  const rows = limited.rows
    .filter((row) => (kind === "refund" ? isRefundNote(row.note) : isContraNote(row.note)))
    .map((row) => ({
      paidAt: row.paidAt.toISOString().slice(0, 10),
      receiptNo: row.receiptNo,
      admissionNo: row.invoice.student.admissionNo,
      name: studentName(row.invoice.student),
      amount: rupees(row.amount),
      method: row.method,
      note: row.note ?? "",
      cancelled: row.cancelledAt ? "yes" : "no",
    }));
  return {
    title: kind === "refund" ? "Fee refunds" : "Fee reversals",
    columns: ["paidAt", "receiptNo", "admissionNo", "name", "amount", "method", "note", "cancelled"],
    rows,
    ...(limited.truncated ? { truncated: true } : {}),
  };
}

async function chequeBounces(campusId: string, filters: Filters): Promise<ReportResult> {
  const setting = await prisma.setting.findUnique({
    where: { campusId_key: { campusId, key: CHEQUE_BOUNCES_KEY } },
  });
  const bounces = parseChequeBounces(setting?.value).filter((row) => dayInRange(row.at, filters));
  const payments = bounces.length
    ? await prisma.payment.findMany({
        where: {
          id: { in: bounces.map((row) => row.paymentId) },
          invoice: { student: { campusId } },
        },
        include: { invoice: { include: { student: true } } },
      })
    : [];
  const byId = new Map(payments.map((row) => [row.id, row]));
  return {
    title: "Cheque bounces",
    columns: ["at", "receiptNo", "reason", "admissionNo", "name", "amount"],
    rows: bounces.map((row) => {
      const payment = byId.get(row.paymentId);
      return {
        at: row.at.slice(0, 10),
        receiptNo: row.receiptNo,
        reason: row.reason,
        admissionNo: payment?.invoice.student.admissionNo ?? "",
        name: payment ? studentName(payment.invoice.student) : "",
        amount: payment ? rupees(payment.amount) : null,
      };
    }),
  };
}

async function feeConcessions(campusId: string, filters: Filters): Promise<ReportResult> {
  const assigned = await listConcessions(campusId);
  const students = assigned.length
    ? await prisma.student.findMany({
        where: {
          campusId,
          id: { in: assigned.map((row) => row.studentId) },
          ...(filters.classId || filters.sectionId
            ? { enrollments: { some: enrollmentWhere(filters) } }
            : {}),
        },
        select: { id: true, admissionNo: true, firstName: true, lastName: true },
      })
    : [];
  const byId = new Map(students.map((row) => [row.id, row]));
  return {
    title: "Fee concessions",
    columns: ["admissionNo", "name", "discount", "note"],
    rows: assigned
      .filter((row) => byId.has(row.studentId))
      .map((row) => {
        const student = byId.get(row.studentId)!;
        return {
          admissionNo: student.admissionNo,
          name: studentName(student),
          discount: row.discount,
          note: row.note,
        };
      }),
  };
}

async function feeStructure(campusId: string, filters: Filters): Promise<ReportResult> {
  const { session } = await workingSession(campusId);
  const columns = ["session", "group", "class", "name", "head", "installment", "amount", "active"];
  if (!session) return { title: "Fee structure", columns, rows: [] };
  const masters = await prisma.feeMaster.findMany({
    where: {
      campusId,
      sessionId: session.id,
      ...(filters.feeGroupId ? { groupId: filters.feeGroupId } : {}),
      ...(filters.classId ? { OR: [{ classId: filters.classId }, { classId: null }] } : {}),
    },
    include: {
      session: { select: { name: true } },
      group: { select: { name: true } },
      class: { select: { name: true } },
      lines: {
        include: { feeType: { select: { name: true } } },
        orderBy: { displayOrder: "asc" },
      },
    },
    orderBy: { name: "asc" },
  });
  return {
    title: "Fee structure",
    columns,
    rows: masters.flatMap((master) =>
      master.lines.map((line) => ({
        session: master.session.name,
        group: master.group.name,
        class: master.class?.name ?? "",
        name: master.name,
        head: line.feeType.name,
        installment: line.installmentName,
        amount: rupees(line.amount),
        active: master.isActive ? "yes" : "no",
      })),
    ),
  };
}

async function routeDues(campusId: string, filters: Filters): Promise<ReportResult> {
  const lines = await prisma.feeInvoiceLine.findMany({
    where: {
      invoice: {
        ...openInvoiceWhere(campusId, filters),
        student: {
          ...invoiceStudentWhere(campusId, filters),
          transport: { isNot: null },
        },
      },
    },
    select: {
      description: true,
      amount: true,
      fine: true,
      discount: true,
      paid: true,
      invoice: {
        select: {
          student: {
            select: {
              admissionNo: true,
              firstName: true,
              lastName: true,
              transport: { select: { route: { select: { name: true } } } },
            },
          },
        },
      },
    },
  });
  return {
    title: "Route-wise dues",
    columns: ["admissionNo", "name", "route", "head", "balance"],
    rows: lines.flatMap((line) => {
      const balance = lineBalance(line);
      if (!(balance > 0)) return [];
      const student = line.invoice.student;
      return [{
        admissionNo: student.admissionNo,
        name: studentName(student),
        route: student.transport?.route.name ?? "",
        head: line.description,
        balance,
      }];
    }),
  };
}

async function staffMarks(campusId: string, filters: Filters, limit?: number) {
  const attended = reportDayBounds(filters.from, filters.to);
  const extras = await listStaffExtras(campusId);
  const wanted = filters.category?.trim().toLowerCase() ?? "";
  const categoryByStaff = new Map(extras.map((row) => [row.staffId, row.category]));
  const matching = wanted
    ? extras.filter((row) => row.category.toLowerCase() === wanted).map((row) => row.staffId)
    : null;
  if (matching && !matching.length) return [];
  const marks = await prisma.staffAttendance.findMany({
    where: {
      ...(matching ? { staffId: { in: matching } } : {}),
      staff: { campusId },
      ...(attended ? { date: attended } : {}),
    },
    include: {
      staff: { include: { department: true, designation: true } },
    },
    orderBy: [{ date: "asc" }, { staff: { firstName: "asc" } }],
    ...(limit ? { take: limit + 1 } : {}),
  });
  return marks.map((row) => ({
    date: row.date.toISOString().slice(0, 10),
    employeeId: row.staff.employeeId,
    name: studentName(row.staff),
    category: categoryByStaff.get(row.staffId) ?? "",
    department: row.staff.department?.name ?? "",
    designation: row.staff.designation?.name ?? "",
    status: row.status,
    inTime: row.inTime ?? "",
    outTime: row.outTime ?? "",
  }));
}

async function runAttendanceVariant(
  variant: AttendanceVariant,
  campusId: string,
  filters: Filters,
  groupBy?: string[],
): Promise<ReportResult> {
  if (variant.mode === "blocked") throw notFound("report");
  const marks = await staffMarks(campusId, filters, variant.mode === "register" ? 1000 : undefined);
  if (variant.mode === "summary") {
    const supported = ["date", "category", "status"];
    const fields = groupBy?.length && groupBy.every((field) => supported.includes(field))
      ? groupBy
      : [...variant.groupBy];
    return {
      title: "Staff attendance summary",
      columns: [...fields, "count"],
      rows: staffAttendanceSummary(marks, fields),
    };
  }
  const limited = cutRows(marks, 1000);
  return {
    title: "Staff attendance",
    columns: ["date", "employeeId", "name", "category", "department", "designation", "status", "inTime", "outTime"],
    rows: limited.rows,
    ...(limited.truncated ? { truncated: true } : {}),
  };
}

async function runExamVariant(
  variant: ExamVariant,
  campusId: string,
  filters: Filters,
): Promise<ReportResult> {
  if (variant.mode === "blocked") throw notFound("report");
  const bounds = reportDayBounds(filters.from, filters.to);
  const marks = await prisma.examMark.findMany({
    where: {
      student: {
        campusId,
        status: StudentStatus.ACTIVE,
        ...currentEnrollmentFilter(filters),
      },
    },
    include: {
      student: { include: currentEnrollment },
      examSubject: {
        include: { exam: { include: { group: { select: { startDate: true, name: true } } } } },
      },
    },
    orderBy: [{ student: { lastName: "asc" } }, { student: { firstName: "asc" } }],
    take: 5001,
  });
  const markCap = cutRows(marks, 5000);
  const dated = markCap.rows.filter((mark) => {
    if (!bounds) return true;
    const date = mark.examSubject.dateFrom ?? mark.examSubject.exam.group.startDate;
    if (!date) return false;
    if (bounds.gte && date < bounds.gte) return false;
    if (bounds.lt && date >= bounds.lt) return false;
    return true;
  });
  const subjectIds = [...new Set(dated.map((mark) => mark.examSubject.subjectId))];
  const [subjects, grades, terms, remarkRows, coScholastic, presentDays] = await Promise.all([
    subjectIds.length
      ? prisma.subject.findMany({
          where: { campusId, id: { in: subjectIds } },
          select: { id: true, name: true },
        })
      : Promise.resolve([]),
    prisma.grade.findMany({
      where: { campusId },
      select: { id: true, letter: true, minPct: true, maxPct: true },
    }),
    (async () => {
      const users = await prisma.user.findMany({ where: { campusId }, select: { id: true } });
      if (!users.length) return [];
      const assignments = await prisma.schoolTemplateAssignment.findMany({
        where: { userId: { in: users.map((row) => row.id) }, template: { isActive: true } },
        select: { templateId: true },
      });
      const templateIds = [...new Set(assignments.map((row) => row.templateId))];
      if (!templateIds.length) return [];
      return prisma.performanceTemplateTerm.findMany({
        where: { templateId: { in: templateIds } },
        orderBy: [{ sortOrder: "asc" }, { termName: "asc" }],
        select: { termName: true },
      });
    })(),
    (async () => {
      const kind = REGISTER_BY_KIND.get("result-remarks");
      return kind ? listRegister(campusId, kind) : [];
    })(),
    listCoScholastic(campusId),
    prisma.studentAttendance.groupBy({
      by: ["studentId"],
      where: {
        subjectId: null,
        status: "PRESENT",
        student: { campusId, status: StudentStatus.ACTIVE, ...currentEnrollmentFilter(filters) },
        ...(bounds ? { date: bounds } : {}),
      },
      _count: { _all: true },
    }),
  ]);
  const subjectName = new Map(subjects.map((row) => [row.id, row.name]));
  const gradeById = new Map(grades.map((row) => [row.id, row.letter]));
  const daysByStudent = new Map(presentDays.map((row) => [row.studentId, row._count._all]));
  const seen = new Set<string>();
  let extraStudents = false;
  const students: Parameters<typeof reportCardRows>[0] = [];
  for (const mark of dated) {
    if (seen.has(mark.studentId)) continue;
    if (seen.size >= 500) {
      extraStudents = true;
      continue;
    }
    seen.add(mark.studentId);
    const enrollment = mark.student.enrollments[0];
    const own = dated.filter((row) => row.studentId === mark.studentId);
    students.push({
      admissionNo: mark.student.admissionNo,
      name: studentName(mark.student),
      className: enrollment?.class.name ?? "",
      section: enrollment?.section.name ?? "",
      attendanceDays: daysByStudent.get(mark.studentId) ?? 0,
      subjects: own.map((row) => ({
        exam: row.examSubject.exam.name,
        subject: subjectName.get(row.examSubject.subjectId) ?? row.examSubject.subjectId,
        maxMarks: Number(row.examSubject.maxMarks),
        marks: row.marks == null ? null : Number(row.marks),
        absent: row.isAbsent,
        grade: row.gradeId ? gradeById.get(row.gradeId) ?? "" : "",
      })),
      coScholastic: coScholastic
        .filter((row) => row.studentId === mark.studentId)
        .map((row) => ({ aspect: row.aspect, grade: row.grade, remark: row.remark })),
    });
  }
  const remarkBands = remarkRows.flatMap((row) => {
    const rec = row as Record<string, unknown>;
    const minPct = Number(rec.minPct);
    const maxPct = Number(rec.maxPct);
    const remark = String(rec.remark ?? "").trim();
    if (!remark || !Number.isFinite(minPct) || !Number.isFinite(maxPct)) return [];
    return [{ minPct, maxPct, remark }];
  });
  return {
    title: "Term report card",
    columns: ["admissionNo", "name", "class", "section", "term", "line", "subject", "maxMarks", "marks", "grade", "attendanceDays", "remarks"],
    ...(markCap.truncated || extraStudents ? { truncated: true } : {}),
    rows: reportCardRows(
      students,
      grades.map((row) => ({ letter: row.letter, minPct: Number(row.minPct), maxPct: Number(row.maxPct) })),
      terms.map((row) => row.termName),
      remarkBands,
    ),
  };
}

function dayText(value: Date | null) {
  return value ? value.toISOString().slice(0, 10) : "";
}

function guardianName(
  links: Array<{ relation: string; guardian: { name: string } }>,
  relation: string,
) {
  const named = links.find((link) => link.relation.trim().toLowerCase() === relation);
  return named?.guardian.name ?? "";
}

async function statutoryStudents(campusId: string, filters: Filters, register: boolean, take?: number) {
  const admitted = reportDayBounds(filters.from, filters.to);
  const classFilter = filters.classId || filters.sectionId ? { some: enrollmentWhere(filters) } : null;
  return prisma.student.findMany({
    where: {
      campusId,
      ...(register ? {} : { status: StudentStatus.ACTIVE, enrollments: { some: enrollmentWhere(filters) } }),
      ...(register && classFilter ? { enrollments: classFilter } : {}),
      ...(register && admitted ? { admissionDate: admitted } : {}),
    },
    include: {
      category: { select: { name: true } },
      guardians: { select: { relation: true, guardian: { select: { name: true } } } },
      enrollments: {
        where: { isCurrent: true },
        include: { class: { select: { name: true } }, section: { select: { name: true } } },
        take: 1,
      },
    },
    orderBy: [{ admissionNo: "asc" }],
    ...(take ? { take: take + 1 } : {}),
  });
}

async function runStatutoryVariant(
  variant: StatutoryVariant,
  campusId: string,
  filters: Filters,
): Promise<ReportResult> {
  const settings = await readReportSettings(campusId);
  const maps = settings.boardProfile.maps;
  const fetched = await statutoryStudents(
    campusId,
    filters,
    variant.mode === "register",
    variant.mode === "enrolment" || variant.mode === "exceptions" ? undefined : 500,
  );
  const studentCap = variant.mode === "enrolment" || variant.mode === "exceptions"
    ? { rows: fetched, truncated: false }
    : cutRows(fetched, 500);
  const students = studentCap.rows;
  const facts = students.map((row) => {
    const enrollment = row.enrollments[0];
    return {
      admissionNo: row.admissionNo,
      name: studentName(row),
      className: enrollment?.class.name ?? "",
      section: enrollment?.section.name ?? "",
      gender: row.gender ?? "",
      category: row.category?.name ?? "",
      minority: row.minority ?? "",
      dob: dayText(row.dob),
      pen: row.pen ?? "",
      apaarId: row.apaarId ?? "",
      rte: row.isRte ? "yes" : "no",
      admissionDate: dayText(row.admissionDate),
      admittedClass: row.admittedClass ?? "",
      guardian: guardianName(row.guardians, "father") || row.guardians[0]?.guardian.name || "",
      religion: row.religion ?? "",
    };
  });
  if (variant.mode === "enrolment") {
    return {
      title: "UDISE enrolment",
      columns: ["class", "gender", "category", "count"],
      rows: udiseEnrolmentRows(facts, maps),
    };
  }
  if (variant.mode === "exceptions") {
    const gaps = cutRows(facts.flatMap((row) =>
      udiseGaps(row, maps).map((gap) => ({
        admissionNo: row.admissionNo,
        name: row.name,
        class: row.className,
        section: row.section,
        field: gap.field,
        stored: gap.stored,
      })),
    ), 500);
    return {
      title: "UDISE exceptions",
      columns: ["admissionNo", "name", "class", "section", "field", "stored"],
      rows: gaps.rows,
      ...(gaps.truncated ? { truncated: true } : {}),
    };
  }
  if (variant.mode === "identity") {
    return {
      title: "UDISE students",
      columns: ["admissionNo", "name", "dob", "pen", "apaarId", "class", "section", "gender", "category", "minority", "rte", "admissionDate"],
      rows: facts.map((row) => ({
        admissionNo: row.admissionNo,
        name: row.name,
        dob: row.dob,
        pen: row.pen,
        apaarId: row.apaarId,
        class: row.className,
        section: row.section,
        gender: portalCode(row.gender, maps.gender),
        category: portalCode(row.category, maps.category),
        minority: row.minority.trim() ? portalCode(row.minority, maps.minority) : "",
        rte: row.rte,
        admissionDate: row.admissionDate,
      })),
      ...(studentCap.truncated ? { truncated: true } : {}),
    };
  }
  return {
    title: "Admission register",
    columns: ["admissionNo", "name", "dob", "gender", "category", "admissionDate", "admittedClass", "class", "section", "guardian", "religion", "pen"],
    rows: facts.map((row) => ({
      admissionNo: row.admissionNo,
      name: row.name,
      dob: row.dob,
      gender: row.gender,
      category: row.category,
      admissionDate: row.admissionDate,
      admittedClass: row.admittedClass,
      class: row.className,
      section: row.section,
      guardian: row.guardian,
      religion: row.religion,
      pen: row.pen,
    })),
    ...(studentCap.truncated ? { truncated: true } : {}),
  };
}

function slipLines(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const rec = row as Record<string, unknown>;
    const code = String(rec.code ?? "").trim();
    if (!code) return [];
    return [{ code, amount: String(rec.amount ?? "") }];
  });
}

async function runModuleVariant(
  variant: ModuleVariant,
  campusId: string,
  filters: Filters,
): Promise<ReportResult> {
  if (variant.mode === "blocked") throw notFound("report");
  if (variant.mode === "class" || variant.mode === "teacher") {
    const { session } = await workingSession(campusId);
    const slots = session
      ? await prisma.timetableSlot.findMany({
          where: {
            sessionId: session.id,
            ...(filters.classId ? { classId: filters.classId } : {}),
            ...(filters.sectionId ? { sectionId: filters.sectionId } : {}),
          },
        })
      : [];
    const classIds = [...new Set(slots.map((row) => row.classId))];
    const sectionIds = [...new Set(slots.map((row) => row.sectionId))];
    const periodIds = [...new Set(slots.map((row) => row.periodId))];
    const subjectIds = [...new Set(slots.flatMap((row) => (row.subjectId ? [row.subjectId] : [])))];
    const staffIds = [...new Set(slots.flatMap((row) => (row.staffId ? [row.staffId] : [])))];
    const [classes, sections, periods, subjects, staff] = await Promise.all([
      classIds.length ? prisma.class.findMany({ where: { id: { in: classIds } }, select: { id: true, name: true } }) : [],
      sectionIds.length ? prisma.section.findMany({ where: { id: { in: sectionIds } }, select: { id: true, name: true } }) : [],
      periodIds.length ? prisma.period.findMany({ where: { campusId, id: { in: periodIds } }, select: { id: true, name: true } }) : [],
      subjectIds.length ? prisma.subject.findMany({ where: { campusId, id: { in: subjectIds } }, select: { id: true, name: true } }) : [],
      staffIds.length ? prisma.staff.findMany({ where: { campusId, id: { in: staffIds } }, select: { id: true, firstName: true, lastName: true } }) : [],
    ]);
    const className = new Map(classes.map((row) => [row.id, row.name]));
    const sectionName = new Map(sections.map((row) => [row.id, row.name]));
    const periodName = new Map(periods.map((row) => [row.id, row.name]));
    const subjectName = new Map(subjects.map((row) => [row.id, row.name]));
    const staffName = new Map(staff.map((row) => [row.id, [row.firstName, row.lastName].filter(Boolean).join(" ")]));
    const columns = variant.mode === "teacher"
      ? ["staff", "weekday", "period", "class", "section", "subject", "room"]
      : ["class", "section", "weekday", "period", "subject", "staff", "room"];
    return {
      title: variant.mode === "teacher" ? "Teacher timetable" : "Class timetable",
      columns,
      rows: timetableRows(
        slots.map((row) => ({
          className: className.get(row.classId) ?? "",
          section: sectionName.get(row.sectionId) ?? "",
          weekday: row.weekday,
          period: periodName.get(row.periodId) ?? "",
          subject: row.subjectId ? subjectName.get(row.subjectId) ?? "" : "",
          staff: row.staffId ? staffName.get(row.staffId) ?? "" : "",
          room: row.room ?? "",
        })),
        variant.mode,
      ),
    };
  }
  if (variant.mode === "stock") {
    const [books, weededSetting, lostSetting] = await Promise.all([
      prisma.book.findMany({
        where: { campusId },
        orderBy: { title: "asc" },
        take: 501,
        include: { issues: { where: { returnedAt: null }, select: { id: true } } },
      }),
      prisma.setting.findUnique({ where: { campusId_key: { campusId, key: "library.weedout" } } }),
      prisma.setting.findUnique({ where: { campusId_key: { campusId, key: "library.lost" } } }),
    ]);
    const limited = cutRows(books, 500);
    const weeded = parseWeedoutRows(weededSetting?.value);
    const lost = parseWeedoutRows(lostSetting?.value);
    const rows = libraryStockRows(
      limited.rows.map((book) => ({
        title: book.title,
        author: book.author,
        publisher: book.publisher,
        qty: book.qty,
        weeded: weededQtyFor(weeded, book.id),
        lost: weededQtyFor(lost, book.id),
        open: book.issues.length,
      })),
    ).filter((row) => labelMatches(String(row.status ?? ""), filters.category));
    return {
      title: "Library stock",
      columns: ["title", "author", "publisher", "qty", "weeded", "lost", "available", "status"],
      rows,
      ...(limited.truncated ? { truncated: true } : {}),
    };
  }
  if (variant.mode === "elements") {
    const [slips, elements] = await Promise.all([
      prisma.payrollSlip.findMany({
        where: { run: { campusId } },
        include: { staff: true, run: true },
        take: 501,
      }),
      prisma.payElement.findMany({ where: { campusId } }),
    ]);
    const limited = cutRows(slips, 500);
    const expanded = payrollElementRows(
      limited.rows.map((row) => ({
        employeeId: row.staff.employeeId,
        name: [row.staff.firstName, row.staff.lastName].filter(Boolean).join(" "),
        period: `${row.run.year}-${String(row.run.month).padStart(2, "0")}`,
        lines: slipLines(row.lines),
        pf: row.pf.toString(),
        esi: row.esi.toString(),
        pt: row.pt.toString(),
        tds: row.tds.toString(),
      })),
      elements.map((row) => ({ code: row.code, name: row.name, kind: row.kind })),
    ).filter((row) => labelMatches(String(row.element ?? ""), filters.category));
    const rows = expanded.slice(0, 500);
    return {
      title: "Payroll elements",
      columns: ["employeeId", "name", "period", "element", "kind", "amount"],
      rows,
      ...(limited.truncated || expanded.length > 500 ? { truncated: true } : {}),
    };
  }
  if (variant.mode === "store") {
    const orders = await listStoreOrders(campusId);
    const itemIds = [...new Set(orders.map((row) => row.itemId))];
    const items = itemIds.length
      ? await prisma.inventoryItem.findMany({
          where: { campusId, id: { in: itemIds } },
          include: { category: { select: { name: true } } },
        })
      : [];
    const categoryName = new Map(items.map((row) => [row.id, row.category?.name ?? ""]));
    const rows = storeCategoryRows(
      orders.map((row) => ({
        studentId: row.studentId,
        itemId: row.itemId,
        category: categoryName.get(row.itemId) ?? "",
        qty: row.qty,
        amount: row.amount,
        source: row.source,
        status: row.status,
      })),
      filters.category,
    );
    const shown = rows.slice(0, 500);
    return {
      title: "Store orders by category",
      columns: ["studentId", "itemId", "category", "qty", "amount", "source", "status"],
      rows: shown,
      ...(rows.length > 500 ? { truncated: true } : {}),
    };
  }
  if (variant.mode === "daycare") {
    const rows = await prisma.studentDaycare.findMany({
      where: { student: { campusId, status: StudentStatus.ACTIVE, ...currentEnrollmentFilter(filters) } },
      include: { student: { include: currentEnrollment } },
      take: 501,
    });
    const limited = cutRows(rows, 500);
    return {
      title: "Day care roll",
      columns: ["admissionNo", "name", "class", "section", "enrolled", "checkIn", "checkOut"],
      rows: daycareRows(
        limited.rows.map((row) => ({
          admissionNo: row.student.admissionNo,
          name: studentName(row.student),
          className: row.student.enrollments[0]?.class.name ?? "",
          section: row.student.enrollments[0]?.section.name ?? "",
          enrolled: row.enrolled,
          checkIn: row.checkIn,
          checkOut: row.checkOut,
        })),
      ),
      ...(limited.truncated ? { truncated: true } : {}),
    };
  }
  if (variant.mode === "visits") {
    const range = dateRange(filters);
    const rows = await prisma.daycareVisit.findMany({
      where: {
        daycare: { student: { campusId, status: StudentStatus.ACTIVE, ...currentEnrollmentFilter(filters) } },
        ...(range ? { checkedInAt: range } : {}),
      },
      include: { daycare: { include: { student: true } } },
      orderBy: { checkedInAt: "desc" },
      take: 501,
    });
    const limited = cutRows(rows, 500);
    return {
      title: "Day care visits",
      columns: ["admissionNo", "name", "checkedInAt", "checkedOutAt"],
      rows: daycareVisitRows(
        limited.rows.map((row) => ({
          admissionNo: row.daycare.student.admissionNo,
          name: studentName(row.daycare.student),
          checkedInAt: row.checkedInAt,
          checkedOutAt: row.checkedOutAt,
        })),
      ),
      ...(limited.truncated ? { truncated: true } : {}),
    };
  }
  if (variant.mode === "rooms") {
    const rooms = await prisma.hostelRoom.findMany({
      where: { hostel: { campusId } },
      include: {
        hostel: { select: { name: true } },
        allocations: { where: { leftAt: null }, select: { id: true } },
      },
      take: 501,
    });
    const limited = cutRows(rooms, 500);
    return {
      title: "Hostel rooms",
      columns: ["hostel", "room", "roomType", "capacity", "occupied"],
      rows: hostelRoomRows(
        limited.rows.map((row) => ({
          hostel: row.hostel.name,
          room: row.number,
          roomType: row.roomType,
          capacity: row.capacity,
          occupied: row.allocations.length,
        })),
      ),
      ...(limited.truncated ? { truncated: true } : {}),
    };
  }
  const range = dateRange(filters);
  const messages = await prisma.message.findMany({
    where: { campusId, ...(range ? { sentAt: range } : {}) },
    orderBy: { sentAt: "desc" },
    take: 501,
    include: { _count: { select: { recipients: true } } },
  });
  const limited = cutRows(messages, 500);
  return {
    title: "Messages",
    columns: ["subject", "status", "sentAt", "recipients"],
    rows: messageRows(
      limited.rows.map((row) => ({
        subject: row.subject,
        status: row.status,
        sentAt: row.sentAt,
        recipients: row._count.recipients,
      })),
    ),
    ...(limited.truncated ? { truncated: true } : {}),
  };
}

async function dailyAttendance(
  campusId: string,
  filters: Filters,
): Promise<ReportResult> {
  const attended = reportDayBounds(filters.from, filters.to);
  const marks = await prisma.studentAttendance.findMany({
    where: {
      student: {
        campusId,
        ...(filters.classId || filters.sectionId
          ? {
              enrollments: {
                some: {
                  isCurrent: true,
                  ...(filters.classId ? { classId: filters.classId } : {}),
                  ...(filters.sectionId ? { sectionId: filters.sectionId } : {}),
                },
              },
            }
          : {}),
      },
      ...(attended ? { date: attended } : {}),
    },
    include: {
      student: {
        include: {
          enrollments: {
            where: { isCurrent: true },
            include: {
              class: { select: { name: true } },
              section: { select: { name: true } },
            },
            take: 1,
          },
        },
      },
    },
    take: 5001,
  });
  const limited = cutRows(marks, 5000);
  const rows = dailyAttendanceRows(
    limited.rows.map((mark) => ({
      date: mark.date,
      className: mark.student.enrollments[0]?.class.name ?? "",
      sectionName: mark.student.enrollments[0]?.section.name ?? "",
      status: mark.status,
    })),
  );
  return {
    title: "Daily class attendance",
    columns: ["date", "class", "section", "status", "count"],
    rows,
    ...(limited.truncated ? { truncated: true } : {}),
  };
}

async function noticeViews(campusId: string): Promise<ReportResult> {
  const notices = await prisma.notice.findMany({
    where: { campusId, isPublished: true },
    orderBy: { publishAt: "desc" },
    take: 201,
  });
  const limited = cutRows(notices, 200);
  const reads = await prisma.noticeRead.findMany({
    where: { noticeId: { in: limited.rows.map((notice) => notice.id) } },
    select: { noticeId: true },
  });
  return {
    title: "Notice views",
    columns: ["title", "channel", "type", "publishAt", "readCount"],
    rows: noticeViewRows(limited.rows, reads),
    ...(limited.truncated ? { truncated: true } : {}),
  };
}

async function studentInfo(campusId: string, filters: Filters): Promise<ReportResult> {
  const rows = await prisma.student.findMany({
    where: {
      campusId,
      status: StudentStatus.ACTIVE,
      ...(filters.classId || filters.sectionId
        ? {
            enrollments: {
              some: {
                isCurrent: true,
                ...(filters.classId ? { classId: filters.classId } : {}),
                ...(filters.sectionId ? { sectionId: filters.sectionId } : {}),
              },
            },
          }
        : {}),
    },
    include: {
      enrollments: {
        where: { isCurrent: true },
        include: { class: true, section: true },
        take: 1,
      },
    },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    take: 501,
  });
  const limited = cutRows(rows, 500);
  return {
    title: "Student information",
    columns: ["admissionNo", "name", "class", "section", "mobile"],
    rows: limited.rows.map((s) => ({
      admissionNo: s.admissionNo,
      name: [s.firstName, s.lastName].filter(Boolean).join(" "),
      class: s.enrollments[0]?.class.name ?? null,
      section: s.enrollments[0]?.section.name ?? null,
      mobile: s.mobile,
    })),
    ...(limited.truncated ? { truncated: true } : {}),
  };
}

async function dailyCollection(campusId: string, filters: Filters): Promise<ReportResult> {
  const paidAt = reportDayBounds(filters.from, filters.to);
  const payments = await prisma.payment.findMany({
    where: {
      cancelledAt: null,
      amount: { gt: 0 },
      invoice: { student: { campusId } },
      ...(paidAt ? { paidAt } : {}),
    },
    include: { invoice: { include: { student: true } } },
    orderBy: { paidAt: "desc" },
    take: 501,
  });
  const limited = cutRows(payments, 500);
  return {
    title: "Daily fee collection",
    columns: ["paidAt", "receiptNo", "admissionNo", "name", "amount", "method"],
    rows: limited.rows.map((p) => ({
      paidAt: p.paidAt.toISOString().slice(0, 10),
      receiptNo: p.receiptNo,
      admissionNo: p.invoice.student.admissionNo,
      name: [p.invoice.student.firstName, p.invoice.student.lastName]
        .filter(Boolean)
        .join(" "),
      amount: p.amount.toString(),
      method: p.method,
    })),
    ...(limited.truncated ? { truncated: true } : {}),
  };
}

async function headCollection(campusId: string, filters: Filters): Promise<ReportResult> {
  const lines = await prisma.feeInvoiceLine.findMany({
    where: {
      invoice: {
        student: { campusId },
        status: { in: [InvoiceStatus.PARTIAL, InvoiceStatus.PAID, InvoiceStatus.DUE] },
        ...(filters.feeGroupId ? { master: { groupId: filters.feeGroupId } } : {}),
      },
    },
  });
  const grouped = new Map<string, { paid: number; amount: number }>();
  for (const line of lines) {
    const bucket = grouped.get(line.description) ?? { paid: 0, amount: 0 };
    bucket.paid += Number(line.paid);
    bucket.amount += Number(line.amount);
    grouped.set(line.description, bucket);
  }
  return {
    title: "Head-wise collection",
    columns: ["head", "amount", "paid"],
    rows: [...grouped.entries()].map(([head, v]) => ({
      head,
      amount: v.amount,
      paid: v.paid,
    })),
  };
}

async function dues(campusId: string, filters: Filters): Promise<ReportResult> {
  const result = await dueSearch({
    campusId,
    classId: filters.classId,
    sectionId: filters.sectionId,
    feeGroupIds: filters.feeGroupId ? [filters.feeGroupId] : [],
  });
  return {
    title: "Balance / due fees",
    columns: ["admissionNo", "name", "feeGroup", "description", "balance"],
    rows: result.data.map((row) => ({
      admissionNo: row.admissionNo,
      name: row.name,
      feeGroup: row.feeGroup,
      description: row.description,
      balance: row.balance,
    })),
  };
}

async function attendanceRegister(campusId: string, filters: Filters): Promise<ReportResult> {
  const attended = reportDayBounds(filters.from, filters.to);
  const rows = await prisma.studentAttendance.findMany({
    where: {
      student: {
        campusId,
        ...currentEnrollmentFilter(filters),
      },
      ...(attended ? { date: attended } : {}),
    },
    include: { student: true },
    orderBy: [{ date: "asc" }, { student: { lastName: "asc" } }],
    take: 1001,
  });
  const limited = cutRows(rows, 1000);
  return {
    title: "Attendance monthly register",
    columns: ["date", "admissionNo", "name", "status"],
    rows: limited.rows.map((r) => ({
      date: r.date.toISOString().slice(0, 10),
      admissionNo: r.student.admissionNo,
      name: [r.student.firstName, r.student.lastName].filter(Boolean).join(" "),
      status: r.status,
    })),
    ...(limited.truncated ? { truncated: true } : {}),
  };
}

async function attendancePercent(campusId: string, filters: Filters): Promise<ReportResult> {
  const result = await monthlyReport({
    campusId,
    classId: filters.classId,
    sectionId: filters.sectionId,
    from: filters.from,
    to: filters.to,
  });
  return {
    title: "Class attendance %",
    columns: ["name", "present", "total", "percent"],
    rows: result.data.map((r) => ({
      name: r.name,
      present: r.present,
      total: r.total,
      percent: r.percent,
    })),
  };
}

async function examResults(campusId: string): Promise<ReportResult> {
  const marks = await prisma.examMark.findMany({
    where: { student: { campusId } },
    include: {
      student: true,
      examSubject: { include: { exam: { include: { group: true } } } },
    },
    take: 501,
    orderBy: { student: { lastName: "asc" } },
  });
  const limited = cutRows(marks, 500);
  return {
    title: "Exam result list",
    columns: ["admissionNo", "name", "group", "exam", "marks", "status"],
    rows: limited.rows.map((m) => ({
      admissionNo: m.student.admissionNo,
      name: [m.student.firstName, m.student.lastName].filter(Boolean).join(" "),
      group: m.examSubject.exam.group.name,
      exam: m.examSubject.exam.name,
      marks: m.isAbsent ? "AB" : m.marks?.toString() ?? "",
      status: m.isBlocked ? "withheld" : m.finalizedAt ? "final" : "draft",
    })),
    ...(limited.truncated ? { truncated: true } : {}),
  };
}

async function userLog(campusId: string): Promise<ReportResult> {
  const users = await prisma.user.findMany({
    where: { campusId },
    orderBy: { lastLoginAt: "desc" },
    take: 201,
  });
  const limited = cutRows(users, 200);
  return {
    title: "User log",
    columns: ["username", "actorType", "lastLoginAt", "isActive"],
    rows: limited.rows.map((u) => ({
      username: u.username,
      actorType: u.actorType,
      lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
      isActive: u.isActive ? "yes" : "no",
    })),
    ...(limited.truncated ? { truncated: true } : {}),
  };
}

async function paymentLog(campusId: string, filters: Filters): Promise<ReportResult> {
  const payments = await prisma.payment.findMany({
    where: {
      invoice: { student: { campusId } },
      ...paidAtRange(filters),
    },
    include: { invoice: { include: { student: true } } },
    orderBy: { paidAt: "desc" },
    take: 501,
  });
  const limited = cutRows(payments, 500);
  return {
    title: "Payment log",
    columns: ["receiptNo", "paidAt", "admissionNo", "amount", "method", "cancelled"],
    rows: limited.rows.map((p) => ({
      receiptNo: p.receiptNo,
      paidAt: p.paidAt.toISOString(),
      admissionNo: p.invoice.student.admissionNo,
      amount: p.amount.toString(),
      method: p.method,
      cancelled: p.cancelledAt ? "yes" : "no",
    })),
    ...(limited.truncated ? { truncated: true } : {}),
  };
}

async function auditTrail(campusId: string): Promise<ReportResult> {
  const rows = await prisma.auditLog.findMany({
    where: { campusId },
    include: { user: true },
    orderBy: { createdAt: "desc" },
    take: 301,
  });
  const limited = cutRows(rows, 300);
  return {
    title: "Audit trail",
    columns: ["createdAt", "user", "action", "entity", "entityId"],
    rows: limited.rows.map((r) => ({
      createdAt: r.createdAt.toISOString(),
      user: r.user?.username ?? "",
      action: r.action,
      entity: r.entity,
      entityId: r.entityId,
    })),
    ...(limited.truncated ? { truncated: true } : {}),
  };
}

async function staffDirectory(campusId: string): Promise<ReportResult> {
  const rows = await prisma.staff.findMany({
    where: { campusId },
    include: { department: true, designation: true },
    orderBy: { firstName: "asc" },
  });
  return {
    title: "Staff directory",
    columns: ["employeeId", "name", "department", "designation", "phone"],
    rows: rows.map((s) => ({
      employeeId: s.employeeId,
      name: [s.firstName, s.lastName].filter(Boolean).join(" "),
      department: s.department?.name ?? null,
      designation: s.designation?.name ?? null,
      phone: s.phone,
    })),
  };
}

async function libraryIssues(campusId: string): Promise<ReportResult> {
  const issues = await prisma.bookIssue.findMany({
    where: { book: { campusId } },
    include: { book: true, member: true },
    orderBy: { issuedAt: "desc" },
    take: 501,
  });
  const limited = cutRows(issues, 500);
  return {
    title: "Library issues",
    columns: ["title", "memberNo", "issuedAt", "dueOn", "returned", "fine"],
    rows: libraryIssueRows(
      limited.rows.map((row) => ({
        title: row.book.title,
        memberNo: row.member.memberNo,
        issuedAt: row.issuedAt,
        dueOn: row.dueOn,
        returnedAt: row.returnedAt,
        fine: row.fine.toString(),
      })),
    ),
    ...(limited.truncated ? { truncated: true } : {}),
  };
}

async function payroll(campusId: string): Promise<ReportResult> {
  const slips = await prisma.payrollSlip.findMany({
    where: { run: { campusId } },
    include: { staff: true, run: true },
    take: 501,
  });
  const limited = cutRows(slips, 500);
  return {
    title: "Payroll slips",
    columns: ["employeeId", "name", "period", "gross", "pf", "esi", "tds", "net"],
    rows: payrollSlipRows(
      limited.rows.map((row) => ({
        employeeId: row.staff.employeeId,
        name: [row.staff.firstName, row.staff.lastName].filter(Boolean).join(" "),
        year: row.run.year,
        month: row.run.month,
        gross: row.gross.toString(),
        pf: row.pf.toString(),
        esi: row.esi.toString(),
        tds: row.tds.toString(),
        net: row.net.toString(),
      })),
    ),
    ...(limited.truncated ? { truncated: true } : {}),
  };
}

async function visitors(campusId: string): Promise<ReportResult> {
  const rows = await prisma.visitor.findMany({
    where: { campusId },
    orderBy: { inAt: "desc" },
    take: 501,
  });
  const limited = cutRows(rows, 500);
  return {
    title: "Visitor register",
    columns: ["name", "purpose", "inAt", "outAt"],
    rows: visitorRows(limited.rows),
    ...(limited.truncated ? { truncated: true } : {}),
  };
}

async function storeOrders(campusId: string): Promise<ReportResult> {
  const orders = await listStoreOrders(campusId);
  return {
    title: "Store orders",
    columns: ["studentId", "itemId", "qty", "amount", "source", "status"],
    rows: storeOrderRows(orders),
  };
}

async function disabledStudents(campusId: string): Promise<ReportResult> {
  const rows = await prisma.student.findMany({
    where: { campusId, status: StudentStatus.DISABLED },
    orderBy: { lastName: "asc" },
  });
  return {
    title: "Disabled students",
    columns: ["admissionNo", "name", "mobile"],
    rows: rows.map((s) => ({
      admissionNo: s.admissionNo,
      name: [s.firstName, s.lastName].filter(Boolean).join(" "),
      mobile: s.mobile,
    })),
  };
}

async function examMarksForCampus(campusId: string) {
  const marks = await prisma.examMark.findMany({
    where: { student: { campusId } },
    include: {
      student: { select: { firstName: true, lastName: true } },
      examSubject: { include: { exam: { select: { name: true } } } },
    },
    take: 5001,
  });
  const limited = cutRows(marks, 5000);
  const subjectIds = [...new Set(limited.rows.map((row) => row.examSubject.subjectId))];
  const subjects = subjectIds.length
    ? await prisma.subject.findMany({
        where: { campusId, id: { in: subjectIds } },
        select: { id: true, name: true },
      })
    : [];
  const subjectName = new Map(subjects.map((row) => [row.id, row.name]));
  return {
    truncated: limited.truncated,
    rows: limited.rows.map((row) => ({
      student: [row.student.firstName, row.student.lastName]
        .filter(Boolean)
        .join(" "),
      exam: row.examSubject.exam.name,
      subject: subjectName.get(row.examSubject.subjectId) ?? row.examSubject.subjectId,
      marks: row.marks == null ? null : Number(row.marks),
      isAbsent: row.isAbsent,
    })),
  };
}

async function resultSummary(campusId: string): Promise<ReportResult> {
  const marks = await examMarksForCampus(campusId);
  return {
    title: "Result summary",
    columns: ["exam", "subject", "students", "present", "absent", "average"],
    rows: resultSummaryRows(marks.rows),
    ...(marks.truncated ? { truncated: true } : {}),
  };
}

async function examAbsent(campusId: string): Promise<ReportResult> {
  const marks = await examMarksForCampus(campusId);
  return {
    title: "Exam absents",
    columns: ["student", "exam", "subject"],
    rows: examAbsentRows(marks.rows),
    ...(marks.truncated ? { truncated: true } : {}),
  };
}

async function consolidatedPerformance(campusId: string): Promise<ReportResult> {
  const marks = await examMarksForCampus(campusId);
  return {
    title: "Consolidated performance",
    columns: ["student", "exam", "total", "count", "average", "absences"],
    rows: consolidatedPerformanceRows(marks.rows),
    ...(marks.truncated ? { truncated: true } : {}),
  };
}

async function admissionTests(campusId: string): Promise<ReportResult> {
  return {
    title: "Admission tests",
    columns: ["test", "date", "applicationNo", "name", "score", "appeared"],
    rows: await admissionTestReportGrain(campusId),
  };
}

async function fuelLogs(campusId: string): Promise<ReportResult> {
  return {
    title: "Transport fuel logs",
    columns: ["vehicleId", "litres", "amount", "odometer", "at", "note"],
    rows: fuelLogRows(await listFuelLogs(campusId)),
  };
}


function currentEnrollmentFilter(filters: Filters) {
  return filters.classId || filters.sectionId
    ? {
        enrollments: {
          some: {
            isCurrent: true,
            ...(filters.classId ? { classId: filters.classId } : {}),
            ...(filters.sectionId ? { sectionId: filters.sectionId } : {}),
          },
        },
      }
    : {};
}

const currentEnrollment = {
  enrollments: {
    where: { isCurrent: true },
    include: { class: { select: { name: true } }, section: { select: { name: true } } },
    take: 1,
  },
} as const;

async function transportStudents(campusId: string, filters: Filters): Promise<ReportResult> {
  const rows = await prisma.studentTransport.findMany({
    where: { route: { campusId }, student: { campusId, status: StudentStatus.ACTIVE, ...currentEnrollmentFilter(filters) } },
    include: {
      student: { include: currentEnrollment },
      route: { include: { vehicles: { select: { registrationNo: true } } } },
      pickup: { select: { name: true } },
      outRoute: { select: { name: true } },
      outPickup: { select: { name: true } },
    },
    take: 5001,
  });
  const limited = cutRows(rows, 5000);
  limited.rows.sort((a, b) => a.route.name.localeCompare(b.route.name) || a.student.admissionNo.localeCompare(b.student.admissionNo));
  return {
    title: "Student transport",
    columns: ["admissionNo", "name", "class", "section", "route", "pickup", "returnRoute", "returnPickup", "vehicles", "routeFee"],
    rows: limited.rows.map((row) => ({
      admissionNo: row.student.admissionNo,
      name: [row.student.firstName, row.student.lastName].filter(Boolean).join(" "),
      class: row.student.enrollments[0]?.class.name ?? null,
      section: row.student.enrollments[0]?.section.name ?? null,
      route: row.route.name,
      pickup: row.pickup.name,
      returnRoute: row.outRoute?.name ?? null,
      returnPickup: row.outPickup?.name ?? null,
      vehicles: row.route.vehicles.map((v) => v.registrationNo).join(", ") || null,
      routeFee: Number(row.route.feeAmount),
    })),
    ...(limited.truncated ? { truncated: true } : {}),
  };
}

async function hostelStudents(campusId: string, filters: Filters): Promise<ReportResult> {
  const rows = await prisma.hostelAllocation.findMany({
    where: { leftAt: null, room: { hostel: { campusId } }, student: { campusId, status: StudentStatus.ACTIVE, ...currentEnrollmentFilter(filters) } },
    include: { student: { include: currentEnrollment }, room: { include: { hostel: true } } },
    take: 5001,
  });
  const limited = cutRows(rows, 5000);
  limited.rows.sort((a, b) => a.room.hostel.name.localeCompare(b.room.hostel.name) || a.room.number.localeCompare(b.room.number, undefined, { numeric: true }));
  return {
    title: "Student hostel",
    columns: ["admissionNo", "name", "class", "section", "hostel", "room", "roomType", "since", "hostelFee"],
    rows: limited.rows.map((row) => ({
      admissionNo: row.student.admissionNo,
      name: [row.student.firstName, row.student.lastName].filter(Boolean).join(" "),
      class: row.student.enrollments[0]?.class.name ?? null,
      section: row.student.enrollments[0]?.section.name ?? null,
      hostel: row.room.hostel.name,
      room: row.room.number,
      roomType: row.room.roomType,
      since: row.fromDate.toISOString().slice(0, 10),
      hostelFee: Number(row.room.hostel.feeAmount),
    })),
    ...(limited.truncated ? { truncated: true } : {}),
  };
}

function dateRange(filters: Filters) {
  return reportDayBounds(filters.from, filters.to);
}

function describeChanges(before: unknown, after: unknown) {
  const a = (after && typeof after === "object" ? after : {}) as Record<string, unknown>;
  const b = (before && typeof before === "object" ? before : {}) as Record<string, unknown>;
  const keys = [...new Set([...Object.keys(b), ...Object.keys(a)])].filter((key) => JSON.stringify(b[key] ?? null) !== JSON.stringify(a[key] ?? null));
  const show = (value: unknown) => (value == null || value === "" ? "-" : typeof value === "object" ? JSON.stringify(value) : String(value));
  return keys.map((key) => key + ": " + show(b[key]) + " -> " + show(a[key])).join("; ") || null;
}

async function studentLog(campusId: string, filters: Filters): Promise<ReportResult> {
  const range = dateRange(filters);
  const rows = await prisma.auditLog.findMany({
    where: { campusId, entity: { in: ["Student", "student"] }, ...(range ? { createdAt: range } : {}) },
    include: { user: { select: { username: true } } },
    orderBy: { createdAt: "desc" },
    take: 2001,
  });
  const limited = cutRows(rows, 2000);
  const ids = [...new Set(limited.rows.map((r) => r.entityId).filter((id): id is string => Boolean(id)))];
  const students = ids.length
    ? await prisma.student.findMany({ where: { id: { in: ids }, campusId }, select: { id: true, admissionNo: true, firstName: true, lastName: true } })
    : [];
  const byId = new Map(students.map((s) => [s.id, s]));
  return {
    title: "Student log update",
    columns: ["at", "by", "action", "admissionNo", "name", "changes"],
    rows: limited.rows.map((r) => {
      const s = r.entityId ? byId.get(r.entityId) : undefined;
      return {
        at: r.createdAt.toISOString(),
        by: r.user?.username ?? null,
        action: r.action,
        admissionNo: s?.admissionNo ?? null,
        name: s ? [s.firstName, s.lastName].filter(Boolean).join(" ") : null,
        changes: describeChanges(r.before, r.after),
      };
    }),
    ...(limited.truncated ? { truncated: true } : {}),
  };
}

/** Finalised marks below the paper's pass marks, or absent: the papers a student must clear again. */
async function backlog(campusId: string, filters: Filters): Promise<ReportResult> {
  const marks = await prisma.examMark.findMany({
    where: {
      finalizedAt: { not: null },
      student: { campusId, status: StudentStatus.ACTIVE, ...currentEnrollmentFilter(filters) },
      examSubject: { exam: { group: { campusId } } },
    },
    include: {
      student: { include: currentEnrollment },
      examSubject: { include: { exam: { include: { group: { select: { name: true } } } } } },
    },
    take: 20001,
  });
  const limited = cutRows(marks, 20000);
  const failed = limited.rows.filter((m) => m.isAbsent || m.marks == null || m.marks.lessThan(m.examSubject.minMarks));
  const subjectIds = [...new Set(failed.map((m) => m.examSubject.subjectId))];
  const subjects = subjectIds.length
    ? await prisma.subject.findMany({ where: { id: { in: subjectIds }, campusId }, select: { id: true, name: true } })
    : [];
  const subjectName = new Map(subjects.map((s) => [s.id, s.name]));
  failed.sort((a, b) => a.student.admissionNo.localeCompare(b.student.admissionNo));
  return {
    title: "Backlog",
    columns: ["admissionNo", "name", "class", "section", "group", "exam", "subject", "marks", "passMarks", "maxMarks"],
    rows: failed.map((m) => ({
      admissionNo: m.student.admissionNo,
      name: [m.student.firstName, m.student.lastName].filter(Boolean).join(" "),
      class: m.student.enrollments[0]?.class.name ?? null,
      section: m.student.enrollments[0]?.section.name ?? null,
      group: m.examSubject.exam.group.name,
      exam: m.examSubject.exam.name,
      subject: subjectName.get(m.examSubject.subjectId) ?? null,
      marks: m.isAbsent ? "AB" : m.marks == null ? "not entered" : Number(m.marks),
      passMarks: Number(m.examSubject.minMarks),
      maxMarks: Number(m.examSubject.maxMarks),
    })),
    ...(limited.truncated ? { truncated: true } : {}),
  };
}

const ADMISSION_COLUMNS = { APPLIED: "applied", FEE_PAID: "feePaid", ENROLLED: "enrolled", REJECTED: "rejected" } as const;
type AdmissionCounts = { applied: number; feePaid: number; enrolled: number; rejected: number; total: number; feeCollected: number };
const noCounts = (): AdmissionCounts => ({ applied: 0, feePaid: 0, enrolled: 0, rejected: 0, total: 0, feeCollected: 0 });

async function admissionSummary(campusId: string, filters: Filters): Promise<ReportResult> {
  const range = dateRange(filters);
  const apps = await prisma.application.findMany({
    where: { campusId, ...(range ? { createdAt: range } : {}) },
    select: { status: true, feePaid: true, program: { select: { name: true } } },
  });
  const groups = new Map<string, AdmissionCounts>();
  for (const app of apps) {
    const key = app.program?.name ?? "No program";
    const row = groups.get(key) ?? noCounts();
    row[ADMISSION_COLUMNS[app.status]]++;
    row.total++;
    row.feeCollected += Number(app.feePaid);
    groups.set(key, row);
  }
  const round = (row: AdmissionCounts) => ({ ...row, feeCollected: Math.round(row.feeCollected * 100) / 100 });
  const rows: Array<Record<string, string | number | null>> = [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([program, row]) => ({ program, ...round(row) }));
  if (groups.size > 1) {
    const total = [...groups.values()].reduce((sum, row) => {
      (Object.keys(sum) as Array<keyof AdmissionCounts>).forEach((key) => { sum[key] += row[key]; });
      return sum;
    }, noCounts());
    rows.push({ program: "All programs", ...round(total) });
  }
  return { title: "Admission summary", columns: ["program", "applied", "feePaid", "enrolled", "rejected", "total", "feeCollected"], rows };
}
