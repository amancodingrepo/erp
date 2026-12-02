/** Group live rows. Status/gender/channel values come from the data, not a fixed list. */

export function strengthRows(
  enrollments: Array<{
    className: string;
    sectionName: string;
    gender: string | null;
  }>,
) {
  const grouped = new Map<
    string,
    { class: string; section: string; gender: string; count: number }
  >();
  for (const row of enrollments) {
    const gender = row.gender ?? "";
    const key = `${row.className}\0${row.sectionName}\0${gender}`;
    const current = grouped.get(key) ?? {
      class: row.className,
      section: row.sectionName,
      gender,
      count: 0,
    };
    current.count += 1;
    grouped.set(key, current);
  }
  return [...grouped.values()].sort((a, b) =>
    `${a.class} ${a.section} ${a.gender}`.localeCompare(
      `${b.class} ${b.section} ${b.gender}`,
    ),
  );
}

/** Completed years between two YYYY-MM-DD dates. A missing or future date stays blank. */
export function completedYears(dob: string, asOf: string) {
  const born = dob.slice(0, 10);
  const on = asOf.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(born) || !/^\d{4}-\d{2}-\d{2}$/.test(on)) return "";
  const [y1, m1, d1] = born.split("-").map(Number);
  const [y2, m2, d2] = on.split("-").map(Number);
  let years = y2! - y1!;
  if (m2! < m1! || (m2 === m1 && d2! < d1!)) years -= 1;
  if (!Number.isFinite(years) || years < 0) return "";
  return String(years);
}

/** Portal code for a stored label. An empty map keeps the label. An unmapped label stays blank. */
export function portalCode(stored: string, map: Record<string, string>) {
  const value = stored.trim();
  if (!value) return "";
  const entries = Object.entries(map).filter(([key, code]) => key.trim() && String(code).trim());
  if (!entries.length) return value;
  const hit = entries.find(([key]) => key.trim().toLowerCase() === value.toLowerCase());
  return hit ? String(hit[1]).trim() : "";
}

/** Gender and category are required. A blank minority is not. An unmapped label is a gap when the map has codes. */
export function udiseGaps(
  student: { gender: string; category: string; minority: string },
  maps: { gender: Record<string, string>; category: Record<string, string>; minority: Record<string, string> },
) {
  const fields = [
    ["gender", student.gender, maps.gender],
    ["category", student.category, maps.category],
    ["minority", student.minority, maps.minority],
  ] as const;
  return fields.flatMap(([field, stored, map]) => {
    const value = stored.trim();
    if (field === "minority" && !value) return [];
    const entries = Object.entries(map).filter(([key, code]) => key.trim() && String(code).trim());
    const mapped = entries.length
      ? entries.some(([key]) => key.trim().toLowerCase() === value.toLowerCase())
      : Boolean(value);
    if (mapped) return [];
    return [{ field, stored: value }];
  });
}

export function udiseEnrolmentRows(
  students: Array<{ className: string; gender: string; category: string }>,
  maps: { gender: Record<string, string>; category: Record<string, string> },
) {
  return countBy(
    students.map((row) => ({
      class: row.className,
      gender: portalCode(row.gender, maps.gender),
      category: portalCode(row.category, maps.category),
    })),
    ["class", "gender", "category"],
  );
}

/** Count rows by the stored field values. Blank stays blank. Labels are not renamed. */
export function countBy(rows: Array<Record<string, string>>, groupBy: string[]) {
  const grouped = new Map<string, { cells: Record<string, string>; count: number }>();
  for (const row of rows) {
    const cells: Record<string, string> = {};
    for (const field of groupBy) cells[field] = row[field] ?? "";
    const id = groupBy.map((field) => cells[field]).join("\0");
    const current = grouped.get(id) ?? { cells, count: 0 };
    current.count += 1;
    grouped.set(id, current);
  }
  return [...grouped.values()]
    .map(({ cells, count }): Record<string, string | number> => ({ ...cells, count }))
    .sort((a, b) =>
      groupBy
        .map((field) => String(a[field] ?? ""))
        .join(" ")
        .localeCompare(groupBy.map((field) => String(b[field] ?? "")).join(" ")),
    );
}

/** Sum numeric measures for stored group labels. Blank stays blank. Labels are not renamed. */
export function sumBy(
  rows: Array<Record<string, string | number | null>>,
  groupBy: string[],
  measures: string[],
) {
  const grouped = new Map<string, { cells: Record<string, string>; sums: Record<string, number>; count: number }>();
  for (const row of rows) {
    const cells: Record<string, string> = {};
    for (const field of groupBy) cells[field] = row[field] == null ? "" : String(row[field]);
    const id = groupBy.map((field) => cells[field]).join("\0");
    const current = grouped.get(id) ?? {
      cells,
      sums: Object.fromEntries(measures.map((measure) => [measure, 0])),
      count: 0,
    };
    current.count += 1;
    for (const measure of measures) {
      const value = row[measure];
      if (typeof value === "number" && Number.isFinite(value)) current.sums[measure] += value;
    }
    grouped.set(id, current);
  }
  return [...grouped.values()]
    .map(({ cells, sums, count }): Record<string, string | number> => ({ ...cells, ...sums, count }))
    .sort((a, b) =>
      groupBy
        .map((field) => String(a[field] ?? ""))
        .join(" ")
        .localeCompare(groupBy.map((field) => String(b[field] ?? "")).join(" ")),
    );
}

const STAFF_SUMMARY_FIELDS = ["date", "category", "status"] as const;

/** Count staff marks by the stored date, category, and status. Labels are not renamed. */
export function staffAttendanceSummary(
  marks: Array<{ date: string; category: string; status: string }>,
  groupBy: string[],
) {
  const fields = groupBy.filter((field) => (STAFF_SUMMARY_FIELDS as readonly string[]).includes(field));
  const used = fields.length ? fields : [...STAFF_SUMMARY_FIELDS];
  return countBy(
    marks.map((row) => ({
      date: row.date.slice(0, 10),
      category: row.category,
      status: row.status,
    })),
    used,
  );
}

export function orderRows(
  rows: Array<Record<string, string | number | null>>,
  columns: string[],
  sort: string[],
) {
  const fields = sort.filter((field) => columns.includes(field));
  if (!fields.length) return rows;
  return [...rows].sort((a, b) => {
    for (const field of fields) {
      const av = a[field];
      const bv = b[field];
      if (av == null && bv == null) continue;
      if (av == null || av === "") return 1;
      if (bv == null || bv === "") return -1;
      if (typeof av === "number" && typeof bv === "number" && av !== bv) return av - bv;
      const compared = String(av).localeCompare(String(bv));
      if (compared) return compared;
    }
    return 0;
  });
}

/** Sum columns that are already numbers. Text, blanks, and identifiers are left empty. */
export function subtotalRow(
  rows: Array<Record<string, string | number | null>>,
  columns: string[],
) {
  const sums: Record<string, number> = {};
  for (const column of columns) {
    let sum = 0;
    let numeric = 0;
    let blocked = false;
    for (const row of rows) {
      const value = row[column];
      if (value == null || value === "") continue;
      if (typeof value !== "number" || !Number.isFinite(value)) {
        blocked = true;
        break;
      }
      numeric += 1;
      sum += value;
    }
    if (!blocked && numeric > 0) sums[column] = sum;
  }
  if (!Object.keys(sums).length) return null;
  const out: Record<string, string | number | null> = {};
  let labeled = false;
  for (const column of columns) {
    if (Object.prototype.hasOwnProperty.call(sums, column)) {
      out[column] = sums[column] ?? null;
      continue;
    }
    if (!labeled) {
      out[column] = "Total";
      labeled = true;
      continue;
    }
    out[column] = null;
  }
  return out;
}

export function dailyAttendanceRows(
  marks: Array<{
    date: Date | string;
    className: string;
    sectionName: string;
    status: string;
  }>,
) {
  const grouped = new Map<
    string,
    { date: string; class: string; section: string; status: string; count: number }
  >();
  for (const mark of marks) {
    const date =
      typeof mark.date === "string"
        ? mark.date.slice(0, 10)
        : mark.date.toISOString().slice(0, 10);
    const key = `${date}\0${mark.className}\0${mark.sectionName}\0${mark.status}`;
    const current = grouped.get(key) ?? {
      date,
      class: mark.className,
      section: mark.sectionName,
      status: mark.status,
      count: 0,
    };
    current.count += 1;
    grouped.set(key, current);
  }
  return [...grouped.values()].sort((a, b) =>
    `${a.date} ${a.class} ${a.section} ${a.status}`.localeCompare(
      `${b.date} ${b.class} ${b.section} ${b.status}`,
    ),
  );
}

export function noticeViewRows(
  notices: Array<{
    id: string;
    title: string;
    channelKind: string;
    type: string;
    publishAt: Date;
  }>,
  reads: Array<{ noticeId: string }>,
) {
  const counts = new Map<string, number>();
  for (const read of reads) {
    counts.set(read.noticeId, (counts.get(read.noticeId) ?? 0) + 1);
  }
  return notices.map((notice) => ({
    title: notice.title,
    channel: notice.channelKind,
    type: notice.type,
    publishAt: notice.publishAt.toISOString().slice(0, 10),
    readCount: counts.get(notice.id) ?? 0,
  }));
}

export function reportLabel(key: string) {
  return key.replace(/-/g, " ");
}

export function fuelLogRows(
  logs: Array<{
    vehicleId: string;
    litres: number;
    amount: number;
    odometer: number | null;
    at: string;
    note: string;
  }>,
) {
  return logs.map((row) => ({
    vehicleId: row.vehicleId,
    litres: row.litres,
    amount: row.amount,
    odometer: row.odometer,
    at: row.at.slice(0, 10),
    note: row.note,
  }));
}

export function libraryIssueRows(
  issues: Array<{
    title: string;
    memberNo: string;
    issuedAt: Date | string;
    dueOn: Date | string;
    returnedAt: Date | string | null;
    fine: string | number;
  }>,
) {
  return issues.map((row) => ({
    title: row.title,
    memberNo: row.memberNo,
    issuedAt:
      typeof row.issuedAt === "string"
        ? row.issuedAt.slice(0, 10)
        : row.issuedAt.toISOString().slice(0, 10),
    dueOn:
      typeof row.dueOn === "string"
        ? row.dueOn.slice(0, 10)
        : row.dueOn.toISOString().slice(0, 10),
    returned: row.returnedAt ? "yes" : "no",
    fine: String(row.fine),
  }));
}

export function payrollSlipRows(
  slips: Array<{
    employeeId: string;
    name: string;
    year: number;
    month: number;
    gross: string | number;
    pf: string | number;
    esi: string | number;
    tds: string | number;
    net: string | number;
  }>,
) {
  return slips.map((row) => ({
    employeeId: row.employeeId,
    name: row.name,
    period: `${row.year}-${String(row.month).padStart(2, "0")}`,
    gross: String(row.gross),
    pf: String(row.pf),
    esi: String(row.esi),
    tds: String(row.tds),
    net: String(row.net),
  }));
}

export function visitorRows(
  rows: Array<{
    name: string;
    purpose: string | null;
    inAt: Date | string;
    outAt: Date | string | null;
  }>,
) {
  return rows.map((row) => ({
    name: row.name,
    purpose: row.purpose ?? "",
    inAt:
      typeof row.inAt === "string"
        ? row.inAt
        : row.inAt.toISOString(),
    outAt: row.outAt
      ? typeof row.outAt === "string"
        ? row.outAt
        : row.outAt.toISOString()
      : "",
  }));
}

export function resultSummaryRows(
  marks: Array<{
    exam: string;
    subject: string;
    marks: number | null;
    isAbsent: boolean;
  }>,
) {
  const grouped = new Map<
    string,
    {
      exam: string;
      subject: string;
      students: number;
      present: number;
      absent: number;
      total: number;
    }
  >();
  for (const row of marks) {
    const key = `${row.exam}\0${row.subject}`;
    const current = grouped.get(key) ?? {
      exam: row.exam,
      subject: row.subject,
      students: 0,
      present: 0,
      absent: 0,
      total: 0,
    };
    current.students += 1;
    if (row.isAbsent) current.absent += 1;
    else {
      current.present += 1;
      current.total += Number(row.marks ?? 0);
    }
    grouped.set(key, current);
  }
  return [...grouped.values()]
    .map((row) => ({
      exam: row.exam,
      subject: row.subject,
      students: row.students,
      present: row.present,
      absent: row.absent,
      average: row.present ? Math.round((row.total / row.present) * 100) / 100 : 0,
    }))
    .sort((a, b) =>
      `${a.exam} ${a.subject}`.localeCompare(`${b.exam} ${b.subject}`),
    );
}

export function examAbsentRows(
  marks: Array<{
    student: string;
    exam: string;
    subject: string;
    isAbsent: boolean;
  }>,
) {
  return marks
    .filter((row) => row.isAbsent)
    .map((row) => ({
      student: row.student,
      exam: row.exam,
      subject: row.subject,
    }));
}

export function consolidatedPerformanceRows(
  marks: Array<{
    student: string;
    exam: string;
    marks: number | null;
    isAbsent: boolean;
  }>,
) {
  const grouped = new Map<
    string,
    {
      student: string;
      exam: string;
      total: number;
      count: number;
      absences: number;
    }
  >();
  for (const row of marks) {
    const key = `${row.student}\0${row.exam}`;
    const current = grouped.get(key) ?? {
      student: row.student,
      exam: row.exam,
      total: 0,
      count: 0,
      absences: 0,
    };
    if (row.isAbsent) current.absences += 1;
    else {
      current.total += Number(row.marks ?? 0);
      current.count += 1;
    }
    grouped.set(key, current);
  }
  return [...grouped.values()]
    .map((row) => ({
      student: row.student,
      exam: row.exam,
      total: row.total,
      count: row.count,
      average: row.count ? Math.round((row.total / row.count) * 100) / 100 : 0,
      absences: row.absences,
    }))
    .sort((a, b) =>
      `${a.student} ${a.exam}`.localeCompare(`${b.student} ${b.exam}`),
    );
}

function bandMatch<T extends { minPct: number; maxPct: number }>(
  percent: number | null,
  bands: T[],
): T | undefined {
  if (percent == null || !Number.isFinite(percent)) return undefined;
  const matches = bands.filter(
    (band) => percent >= band.minPct && percent <= band.maxPct,
  );
  matches.sort((a, b) => b.minPct - a.minPct || a.maxPct - b.maxPct);
  return matches[0];
}

/** Letter stored on the grade band that contains this percent. No match stays blank. */
export function gradeLetter(
  percent: number | null,
  bands: Array<{ letter: string; minPct: number; maxPct: number }>,
) {
  return bandMatch(percent, bands)?.letter ?? "";
}

/** Stored term spelling when the exam name matches one, ignoring letter case. Otherwise the exam name. */
export function termLabel(examName: string, terms: string[]) {
  const name = examName.trim();
  const hit = terms.find((term) => term.trim().toLowerCase() === name.toLowerCase());
  return hit?.trim() || name;
}

export function reportCardRows(
  students: Array<{
    admissionNo: string;
    name: string;
    className: string;
    section: string;
    attendanceDays: number;
    subjects: Array<{
      exam: string;
      subject: string;
      maxMarks: number;
      marks: number | null;
      absent: boolean;
      grade: string;
    }>;
    coScholastic: Array<{ aspect: string; grade: string; remark: string }>;
  }>,
  bands: Array<{ letter: string; minPct: number; maxPct: number }>,
  terms: string[],
  remarks: Array<{ minPct: number; maxPct: number; remark: string }>,
) {
  const rows: Array<Record<string, string | number | null>> = [];
  for (const student of students) {
    let got = 0;
    let max = 0;
    for (const subject of student.subjects) {
      if (subject.absent || subject.marks == null || !(subject.maxMarks > 0)) continue;
      got += subject.marks;
      max += subject.maxMarks;
    }
    const overall = max > 0 ? (got / max) * 100 : null;
    const remark = bandMatch(overall, remarks)?.remark ?? "";
    for (const subject of student.subjects) {
      const percent =
        subject.absent || subject.marks == null || !(subject.maxMarks > 0)
          ? null
          : (subject.marks / subject.maxMarks) * 100;
      const stored = subject.grade.trim();
      rows.push({
        admissionNo: student.admissionNo,
        name: student.name,
        class: student.className,
        section: student.section,
        term: termLabel(subject.exam, terms),
        line: "subject",
        subject: subject.subject,
        maxMarks: subject.maxMarks,
        marks: subject.absent || subject.marks == null ? "" : subject.marks,
        grade: stored || gradeLetter(percent, bands),
        attendanceDays: student.attendanceDays,
        remarks: remark,
      });
    }
    for (const entry of student.coScholastic) {
      rows.push({
        admissionNo: student.admissionNo,
        name: student.name,
        class: student.className,
        section: student.section,
        term: "",
        line: "co-scholastic",
        subject: entry.aspect,
        maxMarks: "",
        marks: "",
        grade: entry.grade,
        attendanceDays: student.attendanceDays,
        remarks: entry.remark,
      });
    }
  }
  return rows.sort((a, b) => {
    const admission = String(a.admissionNo ?? "").localeCompare(String(b.admissionNo ?? ""));
    if (admission) return admission;
    const line = (a.line === "subject" ? 0 : 1) - (b.line === "subject" ? 0 : 1);
    if (line) return line;
    const term = String(a.term ?? "").localeCompare(String(b.term ?? ""));
    if (term) return term;
    return String(a.subject ?? "").localeCompare(String(b.subject ?? ""));
  });
}

/** Case-insensitive match on a stored label. A blank filter keeps every row. */
export function labelMatches(stored: string, filter?: string) {
  const want = filter?.trim().toLowerCase() ?? "";
  if (!want) return true;
  return stored.trim().toLowerCase() === want;
}

/**
 * One row per status the library already records.
 * lost and weeded come from those ledgers. stock is the remaining book.
 * A book can appear once for each status that applies. Labels are not renamed.
 */
export function libraryStockRows(
  books: Array<{
    title: string;
    author: string | null;
    publisher: string | null;
    qty: number;
    weeded: number;
    lost: number;
    open: number;
  }>,
) {
  const rows: Array<Record<string, string | number>> = [];
  for (const book of books) {
    const available = Math.max(0, book.qty - book.open - book.weeded - book.lost);
    const base = {
      title: book.title,
      author: book.author ?? "",
      publisher: book.publisher ?? "",
      qty: book.qty,
      weeded: book.weeded,
      lost: book.lost,
      available,
    };
    if (book.lost > 0) rows.push({ ...base, status: "lost" });
    if (book.weeded > 0) rows.push({ ...base, status: "weeded" });
    if ((book.lost === 0 && book.weeded === 0) || available > 0) {
      rows.push({ ...base, status: "stock" });
    }
  }
  return rows;
}

const SLIP_FIELDS = [
  ["pf", "PF"],
  ["esi", "ESI"],
  ["pt", "PT"],
  ["tds", "TDS"],
] as const;

/**
 * Slip lines whose code matches a pay element the campus already saved.
 * PF, ESI, PT, and TDS amounts are the numbers stored on the slip, and only when that element exists
 * and the slip lines did not already include the code. No rate is applied here.
 */
export function payrollElementRows(
  slips: Array<{
    employeeId: string;
    name: string;
    period: string;
    lines: Array<{ code: string; amount: string | number }>;
    pf: string | number;
    esi: string | number;
    pt: string | number;
    tds: string | number;
  }>,
  elements: Array<{ code: string; name: string; kind: string }>,
) {
  const byCode = new Map(
    elements
      .filter((row) => row.code.trim())
      .map((row) => [row.code.trim().toLowerCase(), row]),
  );
  const rows: Array<Record<string, string | number>> = [];
  for (const slip of slips) {
    const seen = new Set<string>();
    for (const line of slip.lines) {
      const code = line.code.trim().toLowerCase();
      const element = byCode.get(code);
      if (!code || !element) continue;
      seen.add(code);
      rows.push({
        employeeId: slip.employeeId,
        name: slip.name,
        period: slip.period,
        element: element.name,
        kind: element.kind,
        amount: line.amount,
      });
    }
    const stored: Record<(typeof SLIP_FIELDS)[number][0], string | number> = {
      pf: slip.pf,
      esi: slip.esi,
      pt: slip.pt,
      tds: slip.tds,
    };
    for (const [field, code] of SLIP_FIELDS) {
      const key = code.toLowerCase();
      const element = byCode.get(key);
      if (!element || seen.has(key)) continue;
      rows.push({
        employeeId: slip.employeeId,
        name: slip.name,
        period: slip.period,
        element: element.name,
        kind: element.kind,
        amount: stored[field],
      });
    }
  }
  return rows;
}

/** Keep the stored category name. A category filter matches that name and does not rename it. */
export function storeCategoryRows(
  orders: Array<{
    studentId: string;
    itemId: string;
    category: string;
    qty: number;
    amount: number;
    source: string;
    status: string;
  }>,
  category?: string,
) {
  return orders.filter((row) => labelMatches(row.category, category));
}

export function timetableRows(
  slots: Array<{
    className: string;
    section: string;
    weekday: number;
    period: string;
    subject: string;
    staff: string;
    room: string;
  }>,
  mode: "class" | "teacher",
) {
  const rows = slots.map((slot) => ({
    class: slot.className,
    section: slot.section,
    weekday: String(slot.weekday),
    period: slot.period,
    subject: slot.subject,
    staff: slot.staff,
    room: slot.room,
  }));
  const key = (row: (typeof rows)[number]) =>
    mode === "teacher"
      ? `${row.staff} ${row.weekday} ${row.period} ${row.class} ${row.section}`
      : `${row.class} ${row.section} ${row.weekday} ${row.period}`;
  return rows.sort((a, b) => key(a).localeCompare(key(b)));
}

export function daycareRows(
  students: Array<{
    admissionNo: string;
    name: string;
    className: string;
    section: string;
    enrolled: boolean;
    checkIn: string | null;
    checkOut: string | null;
  }>,
) {
  return students.map((row) => ({
    admissionNo: row.admissionNo,
    name: row.name,
    class: row.className,
    section: row.section,
    enrolled: row.enrolled ? "yes" : "no",
    checkIn: row.checkIn ?? "",
    checkOut: row.checkOut ?? "",
  }));
}

export function daycareVisitRows(
  visits: Array<{
    admissionNo: string;
    name: string;
    checkedInAt: Date | string;
    checkedOutAt: Date | string | null;
  }>,
) {
  const text = (value: Date | string | null) => {
    if (!value) return "";
    return typeof value === "string" ? value : value.toISOString();
  };
  return visits.map((row) => ({
    admissionNo: row.admissionNo,
    name: row.name,
    checkedInAt: text(row.checkedInAt),
    checkedOutAt: text(row.checkedOutAt),
  }));
}

export function hostelRoomRows(
  rooms: Array<{
    hostel: string;
    room: string;
    roomType: string;
    capacity: number;
    occupied: number;
  }>,
) {
  return [...rooms].sort((a, b) =>
    `${a.hostel} ${a.room}`.localeCompare(`${b.hostel} ${b.room}`, undefined, { numeric: true }),
  );
}

export function messageRows(
  messages: Array<{
    subject: string;
    status: string;
    sentAt: Date | string;
    recipients: number;
  }>,
) {
  return messages.map((row) => ({
    subject: row.subject,
    status: row.status,
    sentAt: typeof row.sentAt === "string" ? row.sentAt : row.sentAt.toISOString(),
    recipients: row.recipients,
  }));
}

export function storeOrderRows(
  orders: Array<{
    studentId: string;
    itemId: string;
    qty: number;
    amount: number;
    source: string;
    status: string;
  }>,
) {
  return orders.map((row) => ({
    studentId: row.studentId,
    itemId: row.itemId,
    qty: row.qty,
    amount: row.amount,
    source: row.source,
    status: row.status,
  }));
}
