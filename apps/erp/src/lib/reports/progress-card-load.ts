import { StudentStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { conflict, validationError } from "@/lib/errors";
import { schoolLogoDataUrl } from "@/lib/school-branding";
import { listCoScholastic } from "@/lib/services/campus-coscholastic";
import { listClasses } from "@/lib/school-world-bridge";
import { readCampusInstituteBoard } from "./institute-board-store";
import { buildProgressCards, type ProgressMapping, type ProgressMarkInput } from "./progress-card";

/**
 * Called by apps/erp/src/app/api/v1/reports/progress-cards/route.ts.
 * runExamVariant in reports/index.ts (about line 900) builds the flat term-report-card
 * table only. This loader merges ExamMark and the performance-report ScreenRecord
 * for the board card. No existing loader does that.
 */

export type ProgressCardQuery = {
  className: string;
  section?: string;
  academicYear?: string;
  term?: string;
};

function text(value: unknown) {
  return String(value ?? "").replace(/[\u0000-\u001f]/g, "").trim();
}

function same(a: string, b: string) {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

function num(value: unknown) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function mappingRows(raw: unknown[]): ProgressMapping[] {
  const rows: ProgressMapping[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    if (rec.enabled === false) continue;
    const subjectName = text(rec.subjectName || rec.name);
    if (!subjectName) continue;
    rows.push({
      subjectId: text(rec.subjectId),
      subjectName,
      optional: Boolean(rec.optional),
      extraCurricular: Boolean(rec.extraCurricular),
      group: text(rec.group || rec.subjectGroup || rec.groupName),
    });
  }
  return rows;
}

function resolveClass(
  classes: Awaited<ReturnType<typeof listClasses>>,
  className: string,
  section: string,
) {
  const active = classes.filter((row) => row.status !== "Inactive");
  const labelOf = (row: (typeof active)[number]) => [row.name, row.section].filter(Boolean).join(" ");
  const matches = active.filter(
    (row) => same(row.displayName, className) || same(labelOf(row), className) || same(row.name, className),
  );
  const labeled = matches.find((row) => same(row.displayName, className) || same(labelOf(row), className));
  const chosen = section
    ? matches.find((row) => same(row.section, section)) ?? labeled ?? matches[0]
    : labeled && !same(labeled.name, className)
      ? labeled
      : labeled && labeled.section && same(labelOf(labeled), className)
        ? labeled
        : undefined;
  const mappingSource = chosen ?? matches[0];
  return {
    className: (chosen ?? matches[0])?.name || className,
    section: section || (chosen ? text(chosen.section) : ""),
    mappings: mappingRows(mappingSource?.subjectMappings ?? []),
  };
}

/** Loads one class of progress cards from the campus row, exam marks, and saved performance-report marks. */
export async function loadProgressCards(campusId: string, query: ProgressCardQuery) {
  const className = text(query.className);
  if (className.length < 1) throw validationError({ className: "required" });
  const section = text(query.section);
  const term = text(query.term);
  const academicYear = text(query.academicYear);
  const [campus, board, logoDataUrl] = await Promise.all([
    prisma.campus.findUnique({ where: { id: campusId } }),
    readCampusInstituteBoard(campusId),
    schoolLogoDataUrl(campusId),
  ]);
  if (!campus) throw validationError({ campus: "not found" });
  if (!board) {
    throw conflict("Set the institute board in General settings before printing progress cards.");
  }
  const session = academicYear
    ? await prisma.academicSession.findFirst({ where: { campusId, name: academicYear } })
    : campus.currentSessionId
      ? await prisma.academicSession.findFirst({ where: { id: campus.currentSessionId, campusId } })
      : null;
  if (!session) throw validationError({ academicYear: academicYear ? "not found" : "required" });
  const classes = await listClasses(campusId);
  const resolved = resolveClass(classes, className, section);

  const enrollments = await prisma.studentEnrollment.findMany({
    where: {
      sessionId: session.id,
      student: { campusId, status: StudentStatus.ACTIVE },
      class: { name: { equals: resolved.className, mode: "insensitive" } },
      ...(resolved.section ? { section: { name: { equals: resolved.section, mode: "insensitive" } } } : {}),
    },
    include: {
      student: true,
      class: { select: { id: true, name: true } },
      section: { select: { name: true } },
    },
    orderBy: [{ rollNo: "asc" }],
    take: 201,
  });
  const truncated = enrollments.length > 200;
  const roster = enrollments.slice(0, 200);
  const students = roster.map((row) => ({
    id: row.student.id,
    admissionNo: row.student.admissionNo,
    name: [row.student.firstName, row.student.middleName, row.student.lastName].filter(Boolean).join(" "),
    className: row.class.name,
    section: row.section.name === "—" ? "" : row.section.name,
    roll: row.rollNo || row.student.rollNo || "",
    dob: row.student.dob ? row.student.dob.toISOString().slice(0, 10) : "",
  }));
  const studentIds = students.map((row) => row.id);
  const byAdmission = new Map(students.map((row) => [row.admissionNo.trim().toLowerCase(), row.id]));
  const idSet = new Set(studentIds);

  const [examMarks, screen, optional, grades, coScholastic, attendanceGroups] = await Promise.all([
    studentIds.length
      ? prisma.examMark.findMany({
          where: {
            studentId: { in: studentIds },
            examSubject: { exam: { group: { campusId, sessionId: session.id } } },
          },
          include: {
            examSubject: {
              include: {
                exam: { include: { group: { select: { name: true } } } },
              },
            },
          },
          take: 5000,
        })
      : Promise.resolve([]),
    prisma.screenRecord.findFirst({
      where: { campusId, screenKey: "performance-report", title: "state" },
      orderBy: { updatedAt: "desc" },
    }),
    studentIds.length
      ? prisma.studentOptionalSubject.findMany({
          where: { studentId: { in: studentIds }, sessionId: session.id },
          select: { studentId: true, subjectId: true },
        })
      : Promise.resolve([]),
    prisma.grade.findMany({
      where: { campusId },
      select: { letter: true, minPct: true, maxPct: true },
    }),
    listCoScholastic(campusId),
    studentIds.length
      ? prisma.studentAttendance.groupBy({
          by: ["studentId", "status"],
          where: { studentId: { in: studentIds }, subjectId: null },
          _count: { _all: true },
        })
      : Promise.resolve([]),
  ]);

  const subjectIds = [...new Set(examMarks.map((mark) => mark.examSubject.subjectId))];
  const subjects = subjectIds.length
    ? await prisma.subject.findMany({
        where: { campusId, id: { in: subjectIds } },
        select: { id: true, name: true },
      })
    : [];
  const subjectName = new Map(subjects.map((row) => [row.id, row.name]));
  const marks: ProgressMarkInput[] = [];
  for (const mark of examMarks) {
    const examTitle = text(mark.examSubject.exam.name);
    const groupName = text(mark.examSubject.exam.group.name);
    if (term && !same(examTitle, term) && !same(groupName, term)) continue;
    const name = subjectName.get(mark.examSubject.subjectId);
    if (!name) continue;
    marks.push({
      studentKey: mark.studentId,
      subjectId: mark.examSubject.subjectId,
      subjectName: name,
      examTitle,
      term: groupName,
      maxMarks: Number(mark.examSubject.maxMarks),
      passMarks: Number(mark.examSubject.minMarks),
      marks: mark.marks == null ? null : Number(mark.marks),
      absent: mark.isAbsent,
      source: "exam",
    });
  }

  const payload =
    screen?.payload && typeof screen.payload === "object" && !Array.isArray(screen.payload)
      ? (screen.payload as Record<string, unknown>)
      : {};
  const exams = Array.isArray(payload.exams) ? payload.exams : [];
  const scores = Array.isArray(payload.scores) ? payload.scores : [];
  const examById = new Map<string, Record<string, unknown>>();
  for (const exam of exams) {
    if (!exam || typeof exam !== "object") continue;
    const rec = exam as Record<string, unknown>;
    const id = text(rec.id);
    if (id) examById.set(id, rec);
  }
  for (const score of scores) {
    if (!score || typeof score !== "object") continue;
    const rec = score as Record<string, unknown>;
    const exam = examById.get(text(rec.examId));
    if (!exam) continue;
    const examClass = text(exam.className);
    const resolvedLabel = [resolved.className, resolved.section].filter(Boolean).join(" ");
    if (examClass && !same(examClass, className) && !same(examClass, resolved.className) && !same(examClass, resolvedLabel)) continue;
    const examYear = text(exam.academicYear);
    if (examYear && !same(examYear, session.name)) continue;
    const examTerm = text(exam.term);
    const examTitle = text(exam.title);
    if (term && !same(examTerm, term) && !same(examTitle, term)) continue;
    const rawStudent = text(rec.studentId);
    const studentKey = idSet.has(rawStudent) ? rawStudent : byAdmission.get(rawStudent.toLowerCase());
    if (!studentKey) continue;
    const maxMarks = num(exam.maxMarks);
    const obtained = num(rec.marksObtained);
    if (maxMarks == null || maxMarks <= 0 || obtained == null) continue;
    const subject = text(exam.subjectName);
    if (!subject) continue;
    marks.push({
      studentKey,
      subjectId: text(exam.subjectId),
      subjectName: subject,
      examTitle,
      term: examTerm,
      maxMarks,
      passMarks: num(exam.passMarks),
      marks: obtained,
      absent: false,
      source: "performance",
    });
  }

  const present = new Map<string, number>();
  const recorded = new Set<string>();
  for (const row of attendanceGroups) {
    recorded.add(row.studentId);
    if (row.status === "PRESENT") present.set(row.studentId, row._count._all);
  }
  const document = buildProgressCards({
    schoolName: campus.name,
    address: campus.address ?? "",
    logoDataUrl,
    board,
    sessionName: session.name,
    className: resolved.className,
    students,
    mappings: resolved.mappings,
    optionalSubjectIds: optional,
    marks,
    grades: grades.map((row) => ({ letter: row.letter, minPct: Number(row.minPct), maxPct: Number(row.maxPct) })),
    coScholastic: coScholastic
      .filter((row) => idSet.has(row.studentId))
      .map((row) => ({ studentId: row.studentId, aspect: row.aspect, grade: row.grade, remark: row.remark })),
    attendance: [...recorded].map((studentId) => ({ studentId, presentDays: present.get(studentId) ?? 0 })),
  });
  if (truncated) document.notes.push("The first 200 students in this class are on these cards.");
  return document;
}
