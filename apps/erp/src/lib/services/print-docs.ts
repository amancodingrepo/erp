import { prisma } from "@/lib/db";
import { notFound } from "@/lib/errors";
import { campusLetterhead } from "@/lib/letterhead";
import { buildCertificatePdf, buildIdCardPdf } from "@/lib/pdf/id-card";
import { renderTemplate } from "@/lib/templates";

function dayText(value: Date | null | undefined) {
  return value ? value.toISOString().slice(0, 10) : "";
}

/** Fields a certificate template can print. Values come from the student row. Empty stays empty. */
export function studentCertificateVars(input: {
  name: string;
  admissionNo: string;
  className: string;
  section: string;
  campus: string;
  dob?: Date | null;
  admissionDate?: Date | null;
  gender?: string | null;
  category?: string | null;
  pen?: string | null;
  apaarId?: string | null;
  religion?: string | null;
  nationality?: string | null;
  admittedClass?: string | null;
  minority?: string | null;
  rte?: boolean;
  father?: string | null;
  mother?: string | null;
}) {
  return {
    name: input.name,
    admissionNo: input.admissionNo,
    class: input.className,
    section: input.section,
    campus: input.campus,
    dob: dayText(input.dob),
    admissionDate: dayText(input.admissionDate),
    gender: input.gender ?? "",
    category: input.category ?? "",
    pen: input.pen ?? "",
    apaarId: input.apaarId ?? "",
    religion: input.religion ?? "",
    nationality: input.nationality ?? "",
    admittedClass: input.admittedClass ?? "",
    minority: input.minority ?? "",
    rte: input.rte ? "yes" : "no",
    father: input.father ?? "",
    mother: input.mother ?? "",
  };
}

export async function upsertPrintTemplate(
  campusId: string,
  input: { kind: string; name: string; body: string },
) {
  return prisma.printTemplate.upsert({
    where: {
      campusId_kind_name: {
        campusId,
        kind: input.kind,
        name: input.name.trim(),
      },
    },
    update: { body: input.body },
    create: {
      campusId,
      kind: input.kind,
      name: input.name.trim(),
      body: input.body,
    },
  });
}

export async function listPrintTemplates(campusId: string, kind?: string) {
  return prisma.printTemplate.findMany({
    where: { campusId, ...(kind ? { kind } : {}) },
    orderBy: { name: "asc" },
  });
}

export async function studentIdCardPdf(campusId: string, studentId: string) {
  const student = await prisma.student.findFirst({
    where: { id: studentId, campusId },
    include: {
      enrollments: {
        where: { isCurrent: true },
        include: { class: true, section: true },
        take: 1,
      },
    },
  });
  if (!student) throw notFound("student");
  const letter = await campusLetterhead(campusId);
  const enrollment = student.enrollments[0];
  const pdf = buildIdCardPdf({
    kind: "STUDENT",
    campusName: letter.campusName,
    header: letter.header,
    name: [student.firstName, student.lastName].filter(Boolean).join(" "),
    idNo: student.admissionNo,
    roleLine: [enrollment?.class.name, enrollment?.section.name]
      .filter(Boolean)
      .join(" / "),
    extra: [student.mobile].filter(Boolean) as string[],
  });
  return { pdf, admissionNo: student.admissionNo };
}

export async function staffIdCardPdf(campusId: string, staffId: string) {
  const staff = await prisma.staff.findFirst({
    where: { id: staffId, campusId },
    include: { designation: true, department: true },
  });
  if (!staff) throw notFound("staff");
  const letter = await campusLetterhead(campusId);
  const pdf = buildIdCardPdf({
    kind: "STAFF",
    campusName: letter.campusName,
    header: letter.header,
    name: [staff.firstName, staff.lastName].filter(Boolean).join(" "),
    idNo: staff.employeeId,
    roleLine: [staff.designation?.name, staff.department?.name]
      .filter(Boolean)
      .join(" / "),
  });
  return { pdf, employeeId: staff.employeeId };
}

export async function studentCertificatePdf(
  campusId: string,
  studentId: string,
  templateId?: string,
) {
  const student = await prisma.student.findFirst({
    where: { id: studentId, campusId },
    include: {
      enrollments: {
        where: { isCurrent: true },
        include: { class: true, section: true },
        take: 1,
      },
      category: { select: { name: true } },
      guardians: { select: { relation: true, guardian: { select: { name: true } } } },
    },
  });
  if (!student) throw notFound("student");
  const template = templateId
    ? await prisma.printTemplate.findFirst({
        where: { id: templateId, campusId, kind: "CERTIFICATE" },
      })
    : await prisma.printTemplate.findFirst({
        where: { campusId, kind: "CERTIFICATE" },
        orderBy: { createdAt: "asc" },
      });
  const letter = await campusLetterhead(campusId);
  const enrollment = student.enrollments[0];
  const guardian = (relation: string) =>
    student.guardians.find((link) => link.relation.trim().toLowerCase() === relation)?.guardian.name ?? "";
  const vars = studentCertificateVars({
    name: [student.firstName, student.lastName].filter(Boolean).join(" "),
    admissionNo: student.admissionNo,
    className: enrollment?.class.name ?? "",
    section: enrollment?.section.name ?? "",
    campus: letter.campusName,
    dob: student.dob,
    admissionDate: student.admissionDate,
    gender: student.gender,
    category: student.category?.name,
    pen: student.pen,
    apaarId: student.apaarId,
    religion: student.religion,
    nationality: student.nationality,
    admittedClass: student.admittedClass,
    minority: student.minority,
    rte: student.isRte,
    father: guardian("father"),
    mother: guardian("mother"),
  });
  const body = template
    ? renderTemplate(template.body, vars)
    : `This is to certify that ${vars.name} (${vars.admissionNo}) is a bona fide student of ${vars.campus}.`;
  const pdf = buildCertificatePdf({
    campusName: letter.campusName,
    header: letter.header,
    footer: letter.footer,
    title: template?.name ?? "Bonafide Certificate",
    lines: body.split("\n"),
  });
  await prisma.certificateIssue.create({
    data: {
      campusId,
      templateId: template?.id,
      studentId,
      title: template?.name ?? "Bonafide Certificate",
    },
  });
  return { pdf, title: template?.name ?? "Bonafide Certificate" };
}

export async function listCertificateIssues(campusId: string) {
  return prisma.certificateIssue.findMany({
    where: { campusId },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
}
