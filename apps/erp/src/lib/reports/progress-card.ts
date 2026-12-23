import { MPBSE_NAME_HI, type InstituteBoard } from "./institute-board";

/**
 * School progress report shaped by published CBSE, CISCE, and MPBSE structures.
 * It is not a board-issued mark sheet. It does not invent subjects, split one
 * stored total into 80+20 or internal parts, or print national positional grades.
 * CBSE A1–D2 and ICSE 1–9 are relative to candidates outside this school.
 * Called by progress-card-load.ts and progress-card.test.ts.
 * reportCardRows in aggregate.ts is the flat term-report-card table and does not
 * choose a board layout. The lab HTML is not used.
 */

export type ProgressStudent = {
  id: string;
  admissionNo: string;
  name: string;
  className: string;
  section: string;
  roll: string;
  dob: string;
};

export type ProgressMapping = {
  subjectId: string;
  subjectName: string;
  optional: boolean;
  extraCurricular: boolean;
  group: string;
};

export type ProgressMarkInput = {
  studentKey: string;
  subjectId: string;
  subjectName: string;
  examTitle: string;
  term: string;
  maxMarks: number;
  passMarks: number | null;
  marks: number | null;
  absent: boolean;
  source: "exam" | "performance";
};

export type GradeBand = { letter: string; minPct: number; maxPct: number };

export type ProgressCardInput = {
  schoolName: string;
  address: string;
  logoDataUrl: string;
  board: InstituteBoard;
  sessionName: string;
  className: string;
  students: ProgressStudent[];
  mappings: ProgressMapping[];
  optionalSubjectIds: Array<{ studentId: string; subjectId: string }>;
  marks: ProgressMarkInput[];
  grades: GradeBand[];
  coScholastic: Array<{ studentId: string; aspect: string; grade: string; remark: string }>;
  attendance: Array<{ studentId: string; presentDays: number }>;
};

export type CardComponent = {
  label: string;
  maxMarks: number;
  marks: number | null;
  absent: boolean;
  passMarks: number | null;
};

export type CardSubject = {
  name: string;
  section: string;
  components: CardComponent[];
  maxMarks: number | null;
  marks: number | null;
  percent: number | null;
  grade: string;
  status: "Pass" | "Needs support" | "Absent" | "Incomplete" | "Not checked";
  note: string;
};

export type ProgressCard = {
  studentId: string;
  admissionNo: string;
  name: string;
  className: string;
  section: string;
  roll: string;
  dob: string;
  subjects: CardSubject[];
  coScholastic: Array<{ aspect: string; grade: string; remark: string }>;
  attendance: { presentDays: number } | null;
  aggregatePercent: number | null;
  division: string;
  divisionNote: string;
};

export type ProgressCardDocument = {
  schoolName: string;
  address: string;
  logoDataUrl: string;
  boardCode: string;
  boardName: string;
  boardNameHi: string;
  affiliationNo: string;
  sessionName: string;
  className: string;
  stage: number | null;
  title: string;
  disclaimer: string;
  notes: string[];
  cards: ProgressCard[];
};

export function classStage(className: string): number | null {
  const match = String(className).match(/\d{1,2}/);
  if (!match) return null;
  const stage = Number(match[0]);
  return stage >= 1 && stage <= 12 ? stage : null;
}

function keyOf(value: string) {
  return value.trim().toLowerCase();
}

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

function meets33(marks: number, max: number) {
  return marks * 100 + 1e-6 >= max * 33;
}

function componentKind(label: string) {
  const text = label.toLowerCase();
  if (/\b(practical|project|internal|ia)\b/.test(text)) return "practical";
  if (/\b(theory|written)\b/.test(text)) return "theory";
  return "other";
}

function gradeLetter(percent: number, grades: GradeBand[]) {
  const hit = grades.find((band) => percent + 1e-9 >= band.minPct && percent <= band.maxPct + 1e-9);
  return hit?.letter ?? "";
}

function labelFor(mark: ProgressMarkInput) {
  const title = mark.examTitle.trim();
  const term = mark.term.trim();
  if (term && keyOf(term) !== keyOf(title)) return `${title} (${term})`;
  return title || "Assessment";
}

function dedupedMarks(marks: ProgressMarkInput[]) {
  const kept = new Map<string, ProgressMarkInput>();
  for (const mark of marks) {
    const id = `${keyOf(mark.studentKey)}|${keyOf(mark.subjectName)}|${keyOf(mark.examTitle)}`;
    const previous = kept.get(id);
    if (!previous || (previous.source !== "exam" && mark.source === "exam")) kept.set(id, mark);
  }
  return [...kept.values()];
}

function marksFor(student: ProgressStudent, marks: ProgressMarkInput[]) {
  const keys = new Set([keyOf(student.id), keyOf(student.admissionNo)].filter(Boolean));
  return marks.filter((mark) => keys.has(keyOf(mark.studentKey)));
}

function scholasticSection(boardCode: string, group: string, unmapped: boolean) {
  if (unmapped) return "Other recorded subjects";
  if (boardCode === "icse" && group.trim()) return group.trim();
  return "Scholastic";
}

type BuiltRow = {
  name: string;
  section: string;
  compulsory: boolean;
  extra: boolean;
  components: CardComponent[];
};

function toComponent(mark: ProgressMarkInput): CardComponent {
  return {
    label: labelFor(mark),
    maxMarks: mark.maxMarks,
    marks: mark.absent ? null : mark.marks,
    absent: mark.absent,
    passMarks: mark.passMarks,
  };
}

function rowsForStudent(
  boardCode: string,
  student: ProgressStudent,
  mappings: ProgressMapping[],
  optionalIds: Set<string>,
  marks: ProgressMarkInput[],
): BuiltRow[] {
  const own = marksFor(student, marks);
  const used = new Set<string>();
  const rows: BuiltRow[] = [];
  for (const mapping of mappings) {
    const name = mapping.subjectName.trim();
    if (!name) continue;
    const nameKey = keyOf(name);
    const selected = Boolean(mapping.subjectId) && optionalIds.has(mapping.subjectId);
    const matched = own.filter(
      (mark) => keyOf(mark.subjectName) === nameKey || (mapping.subjectId && mark.subjectId === mapping.subjectId),
    );
    if (mapping.optional && !selected && matched.length === 0) continue;
    for (const mark of matched) used.add(keyOf(mark.subjectName));
    rows.push({
      name,
      section: scholasticSection(boardCode, mapping.group, false),
      compulsory: !mapping.optional && !mapping.extraCurricular,
      extra: mapping.extraCurricular,
      components: matched.map(toComponent),
    });
  }
  const extras = new Map<string, ProgressMarkInput[]>();
  for (const mark of own) {
    const nameKey = keyOf(mark.subjectName);
    if (!nameKey || used.has(nameKey)) continue;
    const bucket = extras.get(nameKey) ?? [];
    bucket.push(mark);
    extras.set(nameKey, bucket);
  }
  for (const bucket of extras.values()) {
    rows.push({
      name: bucket[0]?.subjectName.trim() || "Subject",
      section: "Other recorded subjects",
      compulsory: false,
      extra: false,
      components: bucket.map(toComponent),
    });
  }
  return rows;
}

function assess(board: InstituteBoard, row: BuiltRow, grades: GradeBand[], stage: number | null): CardSubject | null {
  if (row.extra) return null;
  if (row.components.length === 0) {
    if (!row.compulsory) return null;
    return {
      name: row.name,
      section: row.section,
      components: [],
      maxMarks: null,
      marks: null,
      percent: null,
      grade: "",
      status: "Incomplete",
      note: "No marks saved",
    };
  }
  const absent = row.components.some((part) => part.absent);
  const missing = row.components.some((part) => !part.absent && part.marks == null);
  const max = row.components.reduce((sum, part) => sum + (Number.isFinite(part.maxMarks) ? part.maxMarks : 0), 0);
  if (absent || missing || max <= 0) {
    return {
      name: row.name,
      section: row.section,
      components: row.components,
      maxMarks: max > 0 ? round2(max) : null,
      marks: null,
      percent: null,
      grade: "",
      status: absent ? "Absent" : "Incomplete",
      note: absent ? "Absent in a saved assessment" : "A saved assessment has no mark",
    };
  }
  const obtained = row.components.reduce((sum, part) => sum + (part.marks ?? 0), 0);
  const percent = (obtained / max) * 100;
  const grade = stage != null && stage <= 5 && board.code === "cbse" ? "" : gradeLetter(percent, grades);
  if (board.code === "state") {
    const unchecked = row.components.some((part) => part.passMarks == null);
    const failed = row.components.some((part) => part.passMarks != null && (part.marks ?? 0) + 1e-9 < part.passMarks);
    return finish(row, max, obtained, percent, grade, unchecked ? "Not checked" : failed ? "Needs support" : "Pass", unchecked ? "Pass marks were not saved for every assessment" : "");
  }
  const failedParts =
    board.code === "mpbse"
      ? row.components.filter((part) => {
          const kind = componentKind(part.label);
          return (kind === "theory" || kind === "practical") && part.maxMarks > 0 && !meets33(part.marks ?? 0, part.maxMarks);
        })
      : [];
  const combined = meets33(obtained, max);
  const status = combined && failedParts.length === 0 ? "Pass" : "Needs support";
  const note = failedParts.length
    ? `Below 33% in ${failedParts.map((part) => part.label).join(", ")}`
    : "School check: 33% of the stored subject total";
  return finish(row, max, obtained, percent, grade, status, note);
}

function finish(
  row: BuiltRow,
  max: number,
  obtained: number,
  percent: number,
  grade: string,
  status: CardSubject["status"],
  note: string,
): CardSubject {
  return {
    name: row.name,
    section: row.section,
    components: row.components,
    maxMarks: round2(max),
    marks: round2(obtained),
    percent: round2(percent),
    grade,
    status,
    note,
  };
}

function extraRow(row: BuiltRow, grades: GradeBand[]) {
  if (!row.extra || row.components.length === 0) return null;
  const numeric = row.components.filter((part) => part.marks != null && part.maxMarks > 0);
  const max = numeric.reduce((sum, part) => sum + part.maxMarks, 0);
  const obtained = numeric.reduce((sum, part) => sum + (part.marks ?? 0), 0);
  const percent = max > 0 ? (obtained / max) * 100 : null;
  return {
    aspect: row.name,
    grade: percent == null ? "" : gradeLetter(percent, grades),
    remark: row.components
      .map((part) => (part.absent ? `${part.label}: absent` : part.marks == null ? `${part.label}: —` : `${part.label}: ${part.marks}/${part.maxMarks}`))
      .join("; "),
  };
}

function mpbseDivision(percent: number) {
  if (percent + 1e-9 >= 75) return "Distinction";
  if (percent + 1e-9 >= 60) return "First division";
  if (percent + 1e-9 >= 45) return "Second division";
  if (percent + 1e-9 >= 33) return "Third division";
  return "Below the third division";
}

function documentNotes(board: InstituteBoard, stage: number | null) {
  const notes = [
    "This is a school progress report. It is not the board-issued mark sheet or certificate.",
  ];
  if (board.code === "cbse") {
    notes.push(
      "The school check is 33% of each stored subject total. CBSE positional grades (A1–D2) need the national cohort and are not printed. Written and internal columns appear only when those assessments were saved separately.",
    );
    if (stage != null && stage <= 5) {
      notes.push("Classes 1–5 are not given the Class 10 grade scale.");
    }
  }
  if (board.code === "icse") {
    notes.push(
      "A CISCE certificate also needs English among the passed subjects, a pass in at least five subjects, and SUPW. This card checks only the marks saved here. CISCE grades 1–9 are not printed.",
    );
  }
  if (board.code === "mpbse") {
    notes.push(
      "The school check is 33% of the stored subject total, and 33% of a theory, written, practical, project, or internal column when that column was saved on its own. Division uses compulsory subjects only.",
    );
  }
  if (board.code === "state") {
    notes.push("Pass or needs-support follows the pass marks saved on each assessment. A missing pass mark is not treated as 33%.");
  }
  if (stage == null) {
    notes.push("The class stage was not read from the class name, so no class-specific internal split is applied.");
  }
  return notes;
}

export function buildProgressCards(input: ProgressCardInput): ProgressCardDocument {
  const stage = classStage(input.className);
  const marks = dedupedMarks(input.marks);
  const attendance = new Map(input.attendance.map((row) => [row.studentId, row.presentDays]));
  const cards = input.students.map((student) => {
    const optionalIds = new Set(
      input.optionalSubjectIds
        .filter((row) => row.studentId === student.id || keyOf(row.studentId) === keyOf(student.admissionNo))
        .map((row) => row.subjectId),
    );
    const built = rowsForStudent(input.board.code, student, input.mappings, optionalIds, marks);
    const subjects = built.flatMap((row) => {
      const subjectRow = assess(input.board, row, input.grades, stage);
      return subjectRow ? [subjectRow] : [];
    });
    const coScholastic = [
      ...input.coScholastic
        .filter((row) => row.studentId === student.id || keyOf(row.studentId) === keyOf(student.admissionNo))
        .map((row) => ({ aspect: row.aspect, grade: row.grade, remark: row.remark })),
      ...built.flatMap((row) => {
        const extra = extraRow(row, input.grades);
        return extra ? [extra] : [];
      }),
    ];
    const compulsory = subjects.filter((row) => {
      const mapping = input.mappings.find((item) => keyOf(item.subjectName) === keyOf(row.name));
      return mapping ? !mapping.optional && !mapping.extraCurricular : false;
    });
    let aggregatePercent: number | null = null;
    let division = "";
    let divisionNote = "";
    if (input.board.code === "mpbse" && stage != null && stage >= 9) {
      const ready = compulsory.length > 0 && compulsory.every((row) => row.marks != null && row.maxMarks != null);
      if (!ready) divisionNote = "Division is not printed until every compulsory subject has marks.";
      else {
        const obtained = compulsory.reduce((sum, row) => sum + (row.marks ?? 0), 0);
        const max = compulsory.reduce((sum, row) => sum + (row.maxMarks ?? 0), 0);
        aggregatePercent = max > 0 ? round2((obtained / max) * 100) : null;
        division = aggregatePercent == null ? "" : mpbseDivision(aggregatePercent);
      }
    }
    return {
      studentId: student.id,
      admissionNo: student.admissionNo,
      name: student.name,
      className: student.className,
      section: student.section,
      roll: student.roll,
      dob: student.dob,
      subjects,
      coScholastic,
      attendance: attendance.has(student.id) ? { presentDays: attendance.get(student.id) ?? 0 } : null,
      aggregatePercent,
      division,
      divisionNote,
    };
  });
  return {
    schoolName: input.schoolName,
    address: input.address,
    logoDataUrl: input.logoDataUrl,
    boardCode: input.board.code,
    boardName: input.board.boardName,
    boardNameHi: input.board.code === "mpbse" ? MPBSE_NAME_HI : "",
    affiliationNo: input.board.affiliationNo,
    sessionName: input.sessionName,
    className: input.className,
    stage,
    title: "School progress report",
    disclaimer: "School progress report. Not a board-issued mark sheet.",
    notes: documentNotes(input.board, stage),
    cards,
  };
}
