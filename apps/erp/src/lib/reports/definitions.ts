import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { validationError } from "@/lib/errors";
import { REPORT_KEYS, isReportKey, type ReportKey } from "./keys";
import { REPORT_ALIASES, REPORT_CATALOG, type ReportFilterName } from "./schema";

export const REPORT_DEFINITIONS_KEY = "reports.definitions";
export const REPORT_BOARD_PROFILE_KEY = "reports.boardProfile";

/** Fact readers that already run. A definition cannot name a source with no reader. */
export const REPORT_SOURCES = [
  "students",
  "attendance",
  "payments",
  "fee-invoices",
  "exam-marks",
  "staff",
  "library-issues",
  "payroll-slips",
  "visitors",
  "store-orders",
  "transport",
  "hostel",
  "notices",
  "admissions",
  "audit",
  "fee-masters",
  "timetable",
  "daycare",
  "messages",
] as const;

export type ReportSource = (typeof REPORT_SOURCES)[number];

const SOURCE_OF: Record<ReportKey, ReportSource> = {
  students: "students",
  strength: "students",
  "disabled-students": "students",
  "daily-collection": "payments",
  "head-collection": "fee-invoices",
  "payment-log": "payments",
  dues: "fee-invoices",
  "attendance-register": "attendance",
  "daily-attendance": "attendance",
  "attendance-percent": "attendance",
  "notice-views": "notices",
  "exam-results": "exam-marks",
  "result-summary": "exam-marks",
  "exam-absent": "exam-marks",
  "consolidated-performance": "exam-marks",
  backlog: "exam-marks",
  "user-log": "audit",
  audit: "audit",
  "student-log": "audit",
  staff: "staff",
  payroll: "payroll-slips",
  "library-issues": "library-issues",
  visitors: "visitors",
  "store-orders": "store-orders",
  "admission-tests": "admissions",
  "admission-summary": "admissions",
  "fuel-logs": "transport",
  "transport-students": "transport",
  "hostel-students": "hostel",
};

const PACK_OF: Record<ReportKey, string> = {
  students: "students",
  strength: "students",
  "disabled-students": "students",
  "daily-collection": "fees",
  "head-collection": "fees",
  "payment-log": "fees",
  dues: "fees",
  "attendance-register": "attendance",
  "daily-attendance": "attendance",
  "attendance-percent": "attendance",
  "notice-views": "notices",
  "exam-results": "examinations",
  "result-summary": "examinations",
  "exam-absent": "examinations",
  "consolidated-performance": "examinations",
  backlog: "examinations",
  "user-log": "audit",
  audit: "audit",
  "student-log": "audit",
  staff: "staff",
  payroll: "payroll",
  "library-issues": "library",
  visitors: "visitors",
  "store-orders": "store",
  "admission-tests": "admissions",
  "admission-summary": "admissions",
  "fuel-logs": "transport",
  "transport-students": "transport",
  "hostel-students": "hostel",
};

/** Grouping the current reader already applies. Any other groupBy is stored and not applied. */
const GROUP_OF: Partial<Record<ReportKey, string[]>> = {
  strength: ["class", "section", "gender"],
  "daily-attendance": ["date", "class", "section", "status"],
  "head-collection": ["head"],
};

const STRENGTH_FIELDS = ["class", "section", "gender"] as const;

/**
 * Run 2 variants. Titles are the default names a campus can rename.
 * Field ids are the reader contract. Category, house, religion, and nationality
 * values are read from the student row when the report runs.
 * Corporate stays blocked: Student has no corporate flag.
 */
export const STUDENT_VARIANTS = [
  { key: "strength-house", title: "House strength", mode: "strength", groupBy: ["house"], columns: ["house", "count"] },
  { key: "strength-age", title: "Age strength", mode: "strength", groupBy: ["age"], columns: ["age", "count"] },
  { key: "strength-category", title: "Category strength", mode: "strength", groupBy: ["category"], columns: ["category", "count"] },
  { key: "strength-religion", title: "Religion strength", mode: "strength", groupBy: ["religion"], columns: ["religion", "count"] },
  { key: "strength-nationality", title: "Nationality strength", mode: "strength", groupBy: ["nationality"], columns: ["nationality", "count"] },
  { key: "rte", title: "RTE students", mode: "rte", groupBy: [], columns: ["admissionNo", "name", "class", "section", "mobile"] },
  { key: "rte-count", title: "RTE count", mode: "rte-count", groupBy: ["class", "section", "gender"], columns: ["class", "section", "gender", "count"] },
  { key: "students-without-fees", title: "Students without a fee invoice", mode: "no-fee-invoice", groupBy: [], columns: ["admissionNo", "name", "class", "section", "mobile"] },
  { key: "parent-sibling", title: "Parent and sibling", mode: "siblings", groupBy: [], columns: ["admissionNo", "name", "class", "section", "guardian", "relation", "siblingAdmissionNo"] },
  { key: "corporate-students", title: "Corporate students", mode: "blocked", groupBy: [], columns: [] },
] as const;

export type StudentVariant = (typeof STUDENT_VARIANTS)[number];

export function studentVariant(key: string): StudentVariant | undefined {
  return STUDENT_VARIANTS.find((row) => row.key === key);
}

/**
 * Run 3 fee variants. Titles are defaults a campus can rename.
 * Head text is the description stored on the invoice line.
 * Refund and reversal rows are the payment notes the fee writer already stores.
 * Cheque bounces are the fees.chequeBounces setting. Concessions are fees.concessions.
 * Special collection and fee approval stay blocked: Payment has neither flag.
 */
export const FEE_VARIANTS = [
  { key: "collection-by-date", title: "Collection by date", mode: "collection-date", source: "payments", pack: "fees", groupBy: ["paidAt"], columns: ["paidAt", "amount", "count"], filters: ["from", "to", "classId", "sectionId", "feeGroupId"], subtotal: true },
  { key: "collection-by-method", title: "Collection by method", mode: "collection-method", source: "payments", pack: "fees", groupBy: ["method"], columns: ["method", "amount", "count"], filters: ["from", "to", "classId", "sectionId", "feeGroupId"], subtotal: true },
  { key: "head-outstanding", title: "Fee head outstanding", mode: "head-outstanding", source: "fee-invoices", pack: "fees", groupBy: ["head"], columns: ["head", "balance", "count"], filters: ["classId", "sectionId", "feeGroupId"], subtotal: true },
  { key: "dues-by-class", title: "Dues by class", mode: "dues-class", source: "fee-invoices", pack: "fees", groupBy: ["class"], columns: ["class", "balance", "count"], filters: ["classId", "sectionId", "feeGroupId"], subtotal: true },
  { key: "fee-refunds", title: "Fee refunds", mode: "refunds", source: "payments", pack: "fees", groupBy: [], columns: ["paidAt", "receiptNo", "admissionNo", "name", "amount", "method", "note", "cancelled"], filters: ["from", "to", "classId", "sectionId"], subtotal: false },
  { key: "fee-reversals", title: "Fee reversals", mode: "reversals", source: "payments", pack: "fees", groupBy: [], columns: ["paidAt", "receiptNo", "admissionNo", "name", "amount", "method", "note", "cancelled"], filters: ["from", "to", "classId", "sectionId"], subtotal: false },
  { key: "cheque-bounces", title: "Cheque bounces", mode: "bounces", source: "payments", pack: "fees", groupBy: [], columns: ["at", "receiptNo", "reason", "admissionNo", "name", "amount"], filters: ["from", "to"], subtotal: false },
  { key: "fee-concessions", title: "Fee concessions", mode: "concessions", source: "students", pack: "fees", groupBy: [], columns: ["admissionNo", "name", "discount", "note"], filters: ["classId", "sectionId"], subtotal: false },
  { key: "fee-structure", title: "Fee structure", mode: "structure", source: "fee-masters", pack: "fees", groupBy: [], columns: ["session", "group", "class", "name", "head", "installment", "amount", "active"], filters: ["classId", "feeGroupId"], subtotal: false },
  { key: "routewise-dues", title: "Route-wise dues", mode: "route-dues", source: "fee-invoices", pack: "fees", groupBy: [], columns: ["admissionNo", "name", "route", "head", "balance"], filters: ["classId", "sectionId", "feeGroupId"], subtotal: false },
  { key: "special-collection", title: "Special collection", mode: "blocked", source: "payments", pack: "fees", groupBy: [], columns: [], filters: ["classId", "sectionId"], subtotal: false },
  { key: "fee-approval", title: "Fee approval", mode: "blocked", source: "payments", pack: "fees", groupBy: [], columns: [], filters: ["classId", "sectionId"], subtotal: false },
] as const;

export type FeeVariant = (typeof FEE_VARIANTS)[number];

export function feeVariant(key: string): FeeVariant | undefined {
  return FEE_VARIANTS.find((row) => row.key === key);
}

/**
 * Run 4 attendance variants. Staff category is the name stored on hr.staffExtras.
 * Driver is that name when the campus saved it, not a separate report.
 * Period attendance and RFID stay blocked: marks have a status, not a period slot or a device swipe.
 */
export const ATTENDANCE_VARIANTS = [
  { key: "staff-attendance", title: "Staff attendance", mode: "register", source: "attendance", pack: "attendance", groupBy: [], columns: ["date", "employeeId", "name", "category", "department", "designation", "status", "inTime", "outTime"], filters: ["from", "to", "category"], subtotal: false },
  { key: "staff-attendance-summary", title: "Staff attendance summary", mode: "summary", source: "attendance", pack: "attendance", groupBy: ["date", "category", "status"], columns: ["date", "category", "status", "count"], filters: ["from", "to", "category"], subtotal: true },
  { key: "period-attendance", title: "Period attendance", mode: "blocked", source: "attendance", pack: "attendance", groupBy: [], columns: [], filters: ["from", "to"], subtotal: false },
  { key: "rfid-attendance", title: "RFID attendance", mode: "blocked", source: "attendance", pack: "attendance", groupBy: [], columns: [], filters: ["from", "to"], subtotal: false },
] as const;

export type AttendanceVariant = (typeof ATTENDANCE_VARIANTS)[number];

export function attendanceVariant(key: string): AttendanceVariant | undefined {
  return ATTENDANCE_VARIANTS.find((row) => row.key === key);
}

/**
 * Run 5 exam variants. Grade letters and term names are read when the report runs.
 * Teacher performance stays blocked: a mark is not tied to the teacher who taught the subject.
 */
export const EXAM_VARIANTS = [
  {
    key: "term-report-card",
    title: "Term report card",
    mode: "card",
    source: "exam-marks",
    pack: "examinations",
    groupBy: [],
    columns: ["admissionNo", "name", "class", "section", "term", "line", "subject", "maxMarks", "marks", "grade", "attendanceDays", "remarks"],
    filters: ["classId", "sectionId", "from", "to"],
    subtotal: false,
  },
  {
    key: "teacher-performance",
    title: "Teacher performance",
    mode: "blocked",
    source: "exam-marks",
    pack: "examinations",
    groupBy: [],
    columns: [],
    filters: ["classId", "sectionId"],
    subtotal: false,
  },
] as const;

export type ExamVariant = (typeof EXAM_VARIANTS)[number];

export function examVariant(key: string): ExamVariant | undefined {
  return EXAM_VARIANTS.find((row) => row.key === key);
}

/**
 * Run 6 statutory variants. Portal codes come from reports.boardProfile.maps when the report runs.
 * CWSN is not a column: Student has no CWSN field, so none is guessed.
 * Medium of instruction is not a column for the same reason.
 */
export const STATUTORY_VARIANTS = [
  {
    key: "udise-enrolment",
    title: "UDISE enrolment",
    mode: "enrolment",
    source: "students",
    pack: "registers",
    groupBy: ["class", "gender", "category"],
    columns: ["class", "gender", "category", "count"],
    filters: ["classId", "sectionId"],
    subtotal: true,
  },
  {
    key: "udise-students",
    title: "UDISE students",
    mode: "identity",
    source: "students",
    pack: "registers",
    groupBy: [],
    columns: ["admissionNo", "name", "dob", "pen", "apaarId", "class", "section", "gender", "category", "minority", "rte", "admissionDate"],
    filters: ["classId", "sectionId"],
    subtotal: false,
  },
  {
    key: "udise-exceptions",
    title: "UDISE exceptions",
    mode: "exceptions",
    source: "students",
    pack: "registers",
    groupBy: [],
    columns: ["admissionNo", "name", "class", "section", "field", "stored"],
    filters: ["classId", "sectionId"],
    subtotal: false,
  },
  {
    key: "admission-register",
    title: "Admission register",
    mode: "register",
    source: "students",
    pack: "registers",
    groupBy: [],
    columns: ["admissionNo", "name", "dob", "gender", "category", "admissionDate", "admittedClass", "class", "section", "guardian", "religion", "pen"],
    filters: ["classId", "sectionId", "from", "to"],
    subtotal: false,
  },
] as const;

export type StatutoryVariant = (typeof STATUTORY_VARIANTS)[number];

export function statutoryVariant(key: string): StatutoryVariant | undefined {
  return STATUTORY_VARIANTS.find((row) => row.key === key);
}

/**
 * Run 7. These keys use the same table runner.
 * They stay hidden until the campus has rows for that module.
 * Lost, weeded, and stock are the library ledgers already stored. Uniform is not a special category.
 * Payroll amounts are the stored slip lines. This report does not apply a PF, ESI, or TDS rate.
 * Notice approval and push stay blocked: there is no approval clock and no push provider.
 */
export const MODULE_VARIANTS = [
  { key: "class-timetable", title: "Class timetable", mode: "class", source: "timetable", pack: "timetable", module: "timetable", groupBy: [], columns: ["class", "section", "weekday", "period", "subject", "staff", "room"], filters: ["classId", "sectionId"], subtotal: false },
  { key: "teacher-timetable", title: "Teacher timetable", mode: "teacher", source: "timetable", pack: "timetable", module: "timetable", groupBy: [], columns: ["staff", "weekday", "period", "class", "section", "subject", "room"], filters: ["classId", "sectionId"], subtotal: false },
  { key: "library-stock", title: "Library stock", mode: "stock", source: "library-issues", pack: "library", module: "library", groupBy: [], columns: ["title", "author", "publisher", "qty", "weeded", "lost", "available", "status"], filters: ["category"], subtotal: false },
  { key: "payroll-elements", title: "Payroll elements", mode: "elements", source: "payroll-slips", pack: "payroll", module: "payroll", groupBy: [], columns: ["employeeId", "name", "period", "element", "kind", "amount"], filters: ["category"], subtotal: false },
  { key: "store-category", title: "Store orders by category", mode: "store", source: "store-orders", pack: "store", module: "store", groupBy: [], columns: ["studentId", "itemId", "category", "qty", "amount", "source", "status"], filters: ["category"], subtotal: false },
  { key: "daycare-roll", title: "Day care roll", mode: "daycare", source: "daycare", pack: "daycare", module: "daycare", groupBy: [], columns: ["admissionNo", "name", "class", "section", "enrolled", "checkIn", "checkOut"], filters: ["classId", "sectionId"], subtotal: false },
  { key: "daycare-visits", title: "Day care visits", mode: "visits", source: "daycare", pack: "daycare", module: "daycare", groupBy: [], columns: ["admissionNo", "name", "checkedInAt", "checkedOutAt"], filters: ["classId", "sectionId", "from", "to"], subtotal: false },
  { key: "hostel-rooms", title: "Hostel rooms", mode: "rooms", source: "hostel", pack: "hostel", module: "hostel", groupBy: [], columns: ["hostel", "room", "roomType", "capacity", "occupied"], filters: [], subtotal: false },
  { key: "messages", title: "Messages", mode: "messages", source: "messages", pack: "notices", module: "notices", groupBy: [], columns: ["subject", "status", "sentAt", "recipients"], filters: ["from", "to"], subtotal: false },
  { key: "notice-approval", title: "Notice approval", mode: "blocked", source: "notices", pack: "notices", module: "notices", groupBy: [], columns: [], filters: [], subtotal: false },
  { key: "notice-push", title: "Notice push", mode: "blocked", source: "notices", pack: "notices", module: "notices", groupBy: [], columns: [], filters: [], subtotal: false },
] as const;

export type ModuleVariant = (typeof MODULE_VARIANTS)[number];
export type ModuleName = ModuleVariant["module"];

export function moduleVariant(key: string): ModuleVariant | undefined {
  return MODULE_VARIANTS.find((row) => row.key === key);
}

export const EMPTY_MODULE_PRESENCE: Record<ModuleName, boolean> = {
  timetable: false,
  library: false,
  payroll: false,
  store: false,
  daycare: false,
  hostel: false,
  notices: false,
};

export type ModulePresence = Record<ModuleName, boolean>;

/** Hidden when that module has no rows. A campus that saved hidden stays hidden when rows exist. */
export function moduleHidden(spec: ModuleVariant, savedHidden: boolean | undefined, presence: ModulePresence) {
  if (spec.mode === "blocked") return false;
  if (!presence[spec.module]) return true;
  return savedHidden === true;
}

function moduleDefinition(spec: ModuleVariant, presence: ModulePresence): ReportDefinition {
  const blocked = spec.mode === "blocked";
  return {
    key: spec.key,
    title: spec.title,
    pack: spec.pack,
    boards: [],
    source: spec.source,
    groupBy: [...spec.groupBy],
    filters: [...spec.filters],
    columns: [...spec.columns],
    sort: [],
    subtotal: spec.subtotal,
    hidden: moduleHidden(spec, undefined, presence),
    blocked,
    pending: blocked ? ["source"] : [],
    aliases: [],
  };
}

function statutoryDefinition(spec: StatutoryVariant): ReportDefinition {
  return {
    key: spec.key,
    title: spec.title,
    pack: spec.pack,
    boards: [],
    source: spec.source,
    groupBy: [...spec.groupBy],
    filters: [...spec.filters],
    columns: [...spec.columns],
    sort: [],
    subtotal: spec.subtotal,
    hidden: false,
    blocked: false,
    pending: [],
    aliases: [],
  };
}

function examDefinition(spec: ExamVariant): ReportDefinition {
  const blocked = spec.mode === "blocked";
  return {
    key: spec.key,
    title: spec.title,
    pack: spec.pack,
    boards: [],
    source: spec.source,
    groupBy: [...spec.groupBy],
    filters: [...spec.filters],
    columns: [...spec.columns],
    sort: [],
    subtotal: spec.subtotal,
    hidden: false,
    blocked,
    pending: blocked ? ["source"] : [],
    aliases: [],
  };
}

function attendanceDefinition(spec: AttendanceVariant): ReportDefinition {
  const blocked = spec.mode === "blocked";
  return {
    key: spec.key,
    title: spec.title,
    pack: spec.pack,
    boards: [],
    source: spec.source,
    groupBy: [...spec.groupBy],
    filters: [...spec.filters],
    columns: [...spec.columns],
    sort: [],
    subtotal: spec.subtotal,
    hidden: false,
    blocked,
    pending: blocked ? ["source"] : [],
    aliases: [],
  };
}

function feeDefinition(spec: FeeVariant): ReportDefinition {
  const blocked = spec.mode === "blocked";
  return {
    key: spec.key,
    title: spec.title,
    pack: spec.pack,
    boards: [],
    source: spec.source,
    groupBy: [...spec.groupBy],
    filters: [...spec.filters],
    columns: [...spec.columns],
    sort: [],
    subtotal: spec.subtotal,
    hidden: false,
    blocked,
    pending: blocked ? ["source"] : [],
    aliases: [],
  };
}

function variantDefinition(spec: StudentVariant): ReportDefinition {
  const blocked = spec.mode === "blocked";
  return {
    key: spec.key,
    title: spec.title,
    pack: "students",
    boards: [],
    source: "students",
    groupBy: [...spec.groupBy],
    filters: ["classId", "sectionId"],
    columns: [...spec.columns],
    sort: [],
    subtotal: spec.mode === "strength" || spec.mode === "rte-count",
    hidden: false,
    blocked,
    pending: blocked ? ["source"] : [],
    aliases: [],
  };
}

const MAP_NAMES = ["gender", "category", "minority", "cwsn"] as const;
const MAX_DEFINITIONS = 200;

export type BoardProfile = {
  code: string;
  boards: string[];
  boardName: string;
  affiliationNo: string;
  principalName: string;
  maps: Record<(typeof MAP_NAMES)[number], Record<string, string>>;
};

export type ReportDefinition = {
  key: string;
  title: string;
  pack: string;
  boards: string[];
  source: ReportSource;
  groupBy: string[];
  filters: string[];
  columns: string[];
  sort: string[];
  subtotal: boolean;
  hidden: boolean;
  blocked: boolean;
  pending: string[];
  aliases: string[];
};

export const EMPTY_BOARD_PROFILE: BoardProfile = {
  code: "",
  boards: [],
  boardName: "",
  affiliationNo: "",
  principalName: "",
  maps: { gender: {}, category: {}, minority: {}, cwsn: {} },
};

function trim(value: unknown) {
  return String(value ?? "").trim();
}

function text(value: unknown, field: string, max: number) {
  const out = trim(value).replace(/[\u0000-\u001f]/g, "");
  if (!out || out.length > max) throw validationError({ [field]: "required" });
  return out;
}

function stringList(value: unknown, field: string, maxItem: number) {
  if (!Array.isArray(value)) throw validationError({ [field]: "array" });
  return value.map((item, index) => {
    const out = trim(item).replace(/[\u0000-\u001f]/g, "");
    if (!out || out.length > maxItem) throw validationError({ [`${field}.${index}`]: "required" });
    return out;
  });
}

function sameList(a: string[], b: string[]) {
  return a.length === b.length && a.every((item, index) => item === b[index]);
}

function sourceFields(source: ReportSource) {
  const columns = new Set<string>();
  const filters = new Set<string>();
  for (const key of REPORT_KEYS) {
    if (SOURCE_OF[key] !== source) continue;
    for (const column of REPORT_CATALOG[key].columns) columns.add(column);
    for (const filter of REPORT_CATALOG[key].filters) filters.add(filter);
  }
  return { columns, filters };
}

function isSource(value: string): value is ReportSource {
  return (REPORT_SOURCES as readonly string[]).includes(value);
}

export function seedDefinition(key: ReportKey): ReportDefinition {
  const entry = REPORT_CATALOG[key];
  return {
    key,
    title: entry.title,
    pack: PACK_OF[key],
    boards: [],
    source: SOURCE_OF[key],
    groupBy: [...(GROUP_OF[key] ?? [])],
    filters: [...entry.filters],
    columns: [...entry.columns],
    sort: [],
    subtotal: false,
    hidden: false,
    blocked: false,
    pending: [],
    aliases: Object.entries(REPORT_ALIASES)
      .filter(([, mapped]) => mapped === key)
      .map(([alias]) => alias),
  };
}

export function seedDefinitions() {
  return REPORT_KEYS.map((key) => seedDefinition(key));
}

function parseMap(value: unknown, field: string) {
  if (value === undefined) return {};
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw validationError({ [field]: "object" });
  }
  const out: Record<string, string> = {};
  for (const [rawKey, rawValue] of Object.entries(value)) {
    const key = trim(rawKey);
    const mapped = trim(rawValue);
    if (!key || !mapped) continue;
    out[key] = mapped;
  }
  return out;
}

export function parseBoardProfile(value: unknown): BoardProfile {
  const rec =
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  if (!rec) throw validationError({ boardProfile: "object" });
  const maps =
    rec.maps && typeof rec.maps === "object" && !Array.isArray(rec.maps)
      ? (rec.maps as Record<string, unknown>)
      : {};
  return {
    code: trim(rec.code),
    boards: rec.boards === undefined ? [] : stringList(rec.boards, "boards", 40),
    boardName: trim(rec.boardName),
    affiliationNo: trim(rec.affiliationNo),
    principalName: trim(rec.principalName),
    maps: {
      gender: parseMap(maps.gender, "maps.gender"),
      category: parseMap(maps.category, "maps.category"),
      minority: parseMap(maps.minority, "maps.minority"),
      cwsn: parseMap(maps.cwsn, "maps.cwsn"),
    },
  };
}

function storedShape(row: Omit<ReportDefinition, "blocked" | "pending" | "aliases">) {
  return {
    key: row.key,
    title: row.title,
    pack: row.pack,
    boards: row.boards,
    source: row.source,
    groupBy: row.groupBy,
    filters: row.filters,
    columns: row.columns,
    sort: row.sort,
    subtotal: row.subtotal,
    hidden: row.hidden,
  };
}

function parseOne(value: unknown, index: number): Omit<ReportDefinition, "blocked" | "pending" | "aliases"> {
  const field = `definitions.${index}`;
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw validationError({ [field]: "object" });
  }
  const rec = value as Record<string, unknown>;
  const key = trim(rec.key);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(key)) throw validationError({ [`${field}.key`]: "slug" });
  const source = trim(rec.source);
  if (!isSource(source)) throw validationError({ [`${field}.source`]: "unknown" });
  const variant = studentVariant(key);
  const fee = feeVariant(key);
  const attendance = attendanceVariant(key);
  const exam = examVariant(key);
  const statutory = statutoryVariant(key);
  const moduleSpec = moduleVariant(key);
  let allowed: { columns: Set<string>; filters: Set<string> };
  if (variant) {
    if (source !== "students") throw validationError({ [`${field}.source`]: "students" });
    allowed = {
      columns: new Set(variant.columns),
      filters: new Set<string>(["classId", "sectionId"]),
    };
  } else if (fee) {
    if (source !== fee.source) throw validationError({ [`${field}.source`]: fee.source });
    allowed = {
      columns: new Set(fee.columns),
      filters: new Set<string>(fee.filters),
    };
  } else if (attendance) {
    if (source !== attendance.source) throw validationError({ [`${field}.source`]: attendance.source });
    allowed = {
      columns: new Set(attendance.columns),
      filters: new Set<string>(attendance.filters),
    };
  } else if (exam) {
    if (source !== exam.source) throw validationError({ [`${field}.source`]: exam.source });
    allowed = {
      columns: new Set(exam.columns),
      filters: new Set<string>(exam.filters),
    };
  } else if (statutory) {
    if (source !== statutory.source) throw validationError({ [`${field}.source`]: statutory.source });
    allowed = {
      columns: new Set(statutory.columns),
      filters: new Set<string>(statutory.filters),
    };
  } else if (moduleSpec) {
    if (source !== moduleSpec.source) throw validationError({ [`${field}.source`]: moduleSpec.source });
    allowed = {
      columns: new Set(moduleSpec.columns),
      filters: new Set<string>(moduleSpec.filters),
    };
  } else if (isReportKey(key)) {
    if (source !== SOURCE_OF[key]) {
      throw validationError({ [`${field}.source`]: SOURCE_OF[key] });
    }
    const live = REPORT_CATALOG[key];
    allowed = { columns: new Set(live.columns), filters: new Set<string>(live.filters) };
  } else {
    allowed = sourceFields(source);
  }
  const columns = stringList(rec.columns, `${field}.columns`, 40);
  for (const column of columns) {
    if (!allowed.columns.has(column)) throw validationError({ [`${field}.columns`]: column });
  }
  const filters = rec.filters === undefined ? [] : stringList(rec.filters, `${field}.filters`, 40);
  for (const filter of filters) {
    if (!allowed.filters.has(filter as ReportFilterName)) {
      throw validationError({ [`${field}.filters`]: filter });
    }
  }
  const groupBy = rec.groupBy === undefined ? [] : stringList(rec.groupBy, `${field}.groupBy`, 40);
  for (const column of groupBy) {
    if (!allowed.columns.has(column)) throw validationError({ [`${field}.groupBy`]: column });
  }
  const sort = rec.sort === undefined ? [] : stringList(rec.sort, `${field}.sort`, 40);
  for (const column of sort) {
    if (!columns.includes(column)) throw validationError({ [`${field}.sort`]: column });
  }
  return {
    key,
    title: text(rec.title, `${field}.title`, 160),
    pack: text(rec.pack, `${field}.pack`, 40),
    boards: rec.boards === undefined ? [] : stringList(rec.boards, `${field}.boards`, 40),
    source,
    groupBy,
    filters,
    columns,
    sort,
    subtotal: rec.subtotal === true,
    hidden: rec.hidden === true,
  };
}

export function parseDefinitions(value: unknown) {
  if (!Array.isArray(value) || value.length > MAX_DEFINITIONS) {
    throw validationError({ definitions: "array" });
  }
  const parsed = value.map((row, index) => parseOne(row, index));
  const seen = new Set<string>();
  for (const row of parsed) {
    if (seen.has(row.key)) throw validationError({ [`definitions.${row.key}`]: "duplicate" });
    seen.add(row.key);
  }
  const missing = REPORT_KEYS.filter((key) => !seen.has(key));
  if (missing.length) throw validationError({ definitions: `missing ${missing.join(",")}` });
  return parsed.map(storedShape);
}

function groupApplied(key: string, groupBy: string[]) {
  const variant = studentVariant(key);
  if (variant) {
    if (variant.mode === "blocked") return false;
    const supported = variant.columns.filter((column) => column !== "count") as readonly string[];
    if (!variant.groupBy.length) return groupBy.length === 0;
    return groupBy.length > 0 && groupBy.every((field) => supported.includes(field));
  }
  const fee = feeVariant(key);
  if (fee) {
    if (fee.mode === "blocked") return false;
    if (!fee.groupBy.length) return groupBy.length === 0;
    return sameList(groupBy, [...fee.groupBy]);
  }
  const attendance = attendanceVariant(key);
  if (attendance) {
    if (attendance.mode === "blocked") return false;
    if (!attendance.groupBy.length) return groupBy.length === 0;
    const supported = attendance.groupBy as readonly string[];
    return groupBy.length > 0 && groupBy.every((field) => supported.includes(field));
  }
  const exam = examVariant(key);
  if (exam) {
    if (exam.mode === "blocked") return false;
    return groupBy.length === 0;
  }
  const statutory = statutoryVariant(key);
  if (statutory) {
    if (statutory.mode !== "enrolment") return groupBy.length === 0;
    const supported = statutory.groupBy as readonly string[];
    return groupBy.length > 0 && groupBy.every((field) => supported.includes(field));
  }
  const moduleSpec = moduleVariant(key);
  if (moduleSpec) {
    if (moduleSpec.mode === "blocked") return false;
    return groupBy.length === 0;
  }
  if (!isReportKey(key)) return false;
  if (key === "strength") {
    return groupBy.length > 0 && groupBy.every((field) => (STRENGTH_FIELDS as readonly string[]).includes(field));
  }
  return sameList(groupBy, GROUP_OF[key] ?? []);
}

function pendingOf(key: string, saved: { groupBy: string[]; sort: string[]; subtotal: boolean }) {
  const variant = studentVariant(key);
  const fee = feeVariant(key);
  const attendance = attendanceVariant(key);
  const exam = examVariant(key);
  const statutory = statutoryVariant(key);
  const moduleSpec = moduleVariant(key);
  if (variant?.mode === "blocked" || fee?.mode === "blocked" || attendance?.mode === "blocked" || exam?.mode === "blocked" || moduleSpec?.mode === "blocked") return ["source"];
  if (!variant && !fee && !attendance && !exam && !statutory && !moduleSpec && !isReportKey(key)) return ["source"];
  return groupApplied(key, saved.groupBy) ? [] : ["groupBy"];
}

export function compileReportCatalog(
  stored: { definitions?: unknown; boardProfile?: unknown } | null,
  presence: ModulePresence = EMPTY_MODULE_PRESENCE,
) {
  const saved = stored?.definitions === undefined ? null : parseDefinitions(stored.definitions);
  const byKey = new Map((saved ?? []).map((row) => [row.key, row]));
  const definitions: ReportDefinition[] = REPORT_KEYS.map((key) => {
    const seed = seedDefinition(key);
    const row = byKey.get(key);
    if (!row) return seed;
    return {
      ...seed,
      title: row.title,
      pack: row.pack,
      boards: row.boards,
      groupBy: row.groupBy,
      filters: row.filters,
      columns: row.columns,
      sort: row.sort,
      subtotal: row.subtotal,
      hidden: row.hidden,
      pending: pendingOf(key, row),
    };
  });
  for (const spec of STUDENT_VARIANTS) {
    const seed = variantDefinition(spec);
    const row = byKey.get(spec.key);
    if (!row) {
      definitions.push(seed);
      continue;
    }
    definitions.push({
      ...seed,
      title: row.title,
      pack: row.pack,
      boards: row.boards,
      groupBy: row.groupBy,
      filters: row.filters,
      columns: row.columns,
      sort: row.sort,
      subtotal: row.subtotal,
      hidden: row.hidden,
      blocked: spec.mode === "blocked",
      pending: pendingOf(spec.key, row),
    });
  }
  for (const spec of FEE_VARIANTS) {
    const seed = feeDefinition(spec);
    const row = byKey.get(spec.key);
    if (!row) {
      definitions.push(seed);
      continue;
    }
    definitions.push({
      ...seed,
      title: row.title,
      pack: row.pack,
      boards: row.boards,
      groupBy: row.groupBy,
      filters: row.filters,
      columns: row.columns,
      sort: row.sort,
      subtotal: row.subtotal,
      hidden: row.hidden,
      blocked: spec.mode === "blocked",
      pending: pendingOf(spec.key, row),
      aliases: [],
    });
  }
  for (const spec of ATTENDANCE_VARIANTS) {
    const seed = attendanceDefinition(spec);
    const row = byKey.get(spec.key);
    if (!row) {
      definitions.push(seed);
      continue;
    }
    definitions.push({
      ...seed,
      title: row.title,
      pack: row.pack,
      boards: row.boards,
      groupBy: row.groupBy,
      filters: row.filters,
      columns: row.columns,
      sort: row.sort,
      subtotal: row.subtotal,
      hidden: row.hidden,
      blocked: spec.mode === "blocked",
      pending: pendingOf(spec.key, row),
      aliases: [],
    });
  }
  for (const spec of EXAM_VARIANTS) {
    const seed = examDefinition(spec);
    const row = byKey.get(spec.key);
    if (!row) {
      definitions.push(seed);
      continue;
    }
    definitions.push({
      ...seed,
      title: row.title,
      pack: row.pack,
      boards: row.boards,
      groupBy: row.groupBy,
      filters: row.filters,
      columns: row.columns,
      sort: row.sort,
      subtotal: row.subtotal,
      hidden: row.hidden,
      blocked: spec.mode === "blocked",
      pending: pendingOf(spec.key, row),
      aliases: [],
    });
  }
  for (const spec of STATUTORY_VARIANTS) {
    const seed = statutoryDefinition(spec);
    const row = byKey.get(spec.key);
    if (!row) {
      definitions.push(seed);
      continue;
    }
    definitions.push({
      ...seed,
      title: row.title,
      pack: row.pack,
      boards: row.boards,
      groupBy: row.groupBy,
      filters: row.filters,
      columns: row.columns,
      sort: row.sort,
      subtotal: row.subtotal,
      hidden: row.hidden,
      pending: pendingOf(spec.key, row),
      aliases: [],
    });
  }
  for (const spec of MODULE_VARIANTS) {
    const seed = moduleDefinition(spec, presence);
    const row = byKey.get(spec.key);
    if (!row) {
      definitions.push(seed);
      continue;
    }
    definitions.push({
      ...seed,
      title: row.title,
      pack: row.pack,
      boards: row.boards,
      groupBy: row.groupBy,
      filters: row.filters,
      columns: row.columns,
      sort: row.sort,
      subtotal: row.subtotal,
      hidden: moduleHidden(spec, row.hidden, presence),
      blocked: spec.mode === "blocked",
      pending: pendingOf(spec.key, row),
      aliases: [],
    });
  }
  for (const row of saved ?? []) {
    if (isReportKey(row.key) || studentVariant(row.key) || feeVariant(row.key) || attendanceVariant(row.key) || examVariant(row.key) || statutoryVariant(row.key) || moduleVariant(row.key)) continue;
    definitions.push({
      ...row,
      source: row.source as ReportSource,
      blocked: true,
      pending: pendingOf(row.key, row),
      aliases: [],
    });
  }
  return {
    definitions,
    boardProfile:
      stored?.boardProfile === undefined
        ? EMPTY_BOARD_PROFILE
        : parseBoardProfile(stored.boardProfile),
  };
}

async function readRaw(campusId: string) {
  const rows = await prisma.setting.findMany({
    where: {
      campusId,
      key: { in: [REPORT_DEFINITIONS_KEY, REPORT_BOARD_PROFILE_KEY] },
    },
  });
  const found: { definitions?: unknown; boardProfile?: unknown } = {};
  for (const row of rows) {
    if (row.key === REPORT_DEFINITIONS_KEY) found.definitions = row.value;
    if (row.key === REPORT_BOARD_PROFILE_KEY) found.boardProfile = row.value;
  }
  return found;
}

async function modulePresence(campusId: string): Promise<ModulePresence> {
  const sessions = await prisma.academicSession.findMany({
    where: { campusId },
    select: { id: true },
  });
  const sessionIds = sessions.map((row) => row.id);
  const orders = await prisma.setting.findUnique({
    where: { campusId_key: { campusId, key: "store.orders" } },
    select: { value: true },
  });
  const [timetable, library, payroll, daycare, hostel, notices] = await Promise.all([
    sessionIds.length
      ? prisma.timetableSlot.count({ where: { sessionId: { in: sessionIds } } })
      : Promise.resolve(0),
    prisma.book.count({ where: { campusId } }),
    prisma.payrollSlip.count({ where: { run: { campusId } } }),
    prisma.studentDaycare.count({ where: { student: { campusId } } }),
    prisma.hostelRoom.count({ where: { hostel: { campusId } } }),
    prisma.message.count({ where: { campusId } }),
  ]);
  return {
    timetable: timetable > 0,
    library: library > 0,
    payroll: payroll > 0,
    store: Array.isArray(orders?.value) && orders.value.length > 0,
    daycare: daycare > 0,
    hostel: hostel > 0,
    notices: notices > 0,
  };
}

export async function readReportSettings(campusId: string) {
  const raw = await readRaw(campusId);
  const presence = await modulePresence(campusId);
  return compileReportCatalog(
    raw.definitions === undefined && raw.boardProfile === undefined ? null : raw,
    presence,
  );
}

/** A hidden or blocked key is not a report the campus can run. */
export function runnableDefinition<T extends { key: string; blocked: boolean; hidden: boolean }>(
  definitions: T[],
  key: string,
) {
  const found = definitions.find((row) => row.key === key && !row.blocked && !row.hidden);
  if (!found) throw validationError({ key: "missing" });
  return found;
}

export async function definitionFor(campusId: string, key: string) {
  const settings = await readReportSettings(campusId);
  return runnableDefinition(settings.definitions, key);
}

async function writeSetting(campusId: string, key: string, value: Prisma.InputJsonValue) {
  await prisma.setting.upsert({
    where: { campusId_key: { campusId, key } },
    update: { value },
    create: { campusId, key, value },
  });
}

export async function saveReportSettings(campusId: string, body: unknown) {
  const rec =
    body && typeof body === "object" && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : null;
  if (!rec || (rec.definitions === undefined && rec.boardProfile === undefined)) {
    throw validationError({ body: "definitions or boardProfile" });
  }
  if (rec.definitions !== undefined) {
    await writeSetting(campusId, REPORT_DEFINITIONS_KEY, parseDefinitions(rec.definitions));
  }
  if (rec.boardProfile !== undefined) {
    await writeSetting(
      campusId,
      REPORT_BOARD_PROFILE_KEY,
      parseBoardProfile(rec.boardProfile) as unknown as Prisma.InputJsonValue,
    );
  }
  return readReportSettings(campusId);
}
