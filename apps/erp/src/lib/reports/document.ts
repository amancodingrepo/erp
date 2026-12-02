import { prisma } from "@/lib/db";
import type { ReportPdfLogo } from "@/lib/pdf/simple";
import { schoolBranding, schoolLogo } from "@/lib/school-branding";
import { readReportSettings } from "./definitions";
import { logoForPdf } from "./logo-image";

export type ReportBanner = {
  schoolName: string;
  address: string;
  boardName: string;
  affiliationNo: string;
  principalName: string;
  sessionName: string;
  logoUrl: string;
};

export function reportHeaderLines(input: {
  schoolName: string;
  address: string;
  boardName: string;
  affiliationNo: string;
  principalName: string;
  title: string;
  sessionName: string;
  filters: string[];
}) {
  const board = [input.boardName, input.affiliationNo].map((part) => part.trim()).filter(Boolean).join(" ");
  const filters = input.filters.map((part) => part.trim()).filter(Boolean).join(" | ");
  return [
    input.schoolName,
    input.address,
    board,
    input.principalName,
    input.title,
    input.sessionName,
    filters,
  ]
    .map((line) => line.trim())
    .filter(Boolean);
}

function formatWhen(date: Date, timeZone: string, dateFormat: string) {
  if (!timeZone || !dateFormat) return date.toISOString();
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(date);
    const token = (type: Intl.DateTimeFormatPartTypes) =>
      parts.find((part) => part.type === type)?.value ?? "";
    const datePart = dateFormat.replace(/YYYY|MM|DD/g, (mark) => {
      if (mark === "YYYY") return token("year");
      if (mark === "MM") return token("month");
      return token("day");
    });
    return `${datePart} ${token("hour")}:${token("minute")}`.trim();
  } catch {
    return date.toISOString();
  }
}

async function campusContext(campusId: string) {
  const campus = await prisma.campus.findUnique({ where: { id: campusId } });
  const settings = await readReportSettings(campusId);
  let sessionName = "";
  if (campus?.currentSessionId) {
    const current = await prisma.academicSession.findFirst({
      where: { id: campus.currentSessionId, campusId },
      select: { name: true },
    });
    sessionName = current?.name ?? "";
  }
  if (!sessionName) {
    const current = await prisma.academicSession.findFirst({
      where: { campusId, isCurrent: true },
      select: { name: true },
    });
    sessionName = current?.name ?? "";
  }
  const profile = settings.boardProfile;
  return {
    schoolName: campus?.name ?? "",
    address: campus?.address ?? "",
    timeZone: campus?.timezone ?? "",
    dateFormat: campus?.dateFormat ?? "",
    sessionName,
    boardName: profile.boardName,
    affiliationNo: profile.affiliationNo,
    principalName: profile.principalName,
  };
}

export async function reportBanner(campusId: string): Promise<ReportBanner> {
  const [context, branding] = await Promise.all([
    campusContext(campusId),
    schoolBranding(campusId),
  ]);
  return {
    schoolName: context.schoolName,
    address: context.address,
    boardName: context.boardName,
    affiliationNo: context.affiliationNo,
    principalName: context.principalName,
    sessionName: context.sessionName,
    logoUrl: branding.logoUrl,
  };
}

async function filterLine(
  campusId: string,
  filters: { classId?: string; sectionId?: string; from?: string; to?: string; feeGroupId?: string; category?: string },
) {
  const parts: string[] = [];
  if (filters.classId) {
    const row = await prisma.class.findFirst({
      where: { id: filters.classId, program: { department: { campusId } } },
      select: { name: true },
    });
    if (row?.name) parts.push(`classId: ${row.name}`);
  }
  if (filters.sectionId) {
    const row = await prisma.section.findFirst({
      where: { id: filters.sectionId, class: { program: { department: { campusId } } } },
      select: { name: true },
    });
    if (row?.name) parts.push(`sectionId: ${row.name}`);
  }
  if (filters.feeGroupId) {
    const row = await prisma.feeGroup.findFirst({
      where: { id: filters.feeGroupId, campusId },
      select: { name: true },
    });
    if (row?.name) parts.push(`feeGroupId: ${row.name}`);
  }
  if (filters.from) parts.push(`from: ${filters.from}`);
  if (filters.to) parts.push(`to: ${filters.to}`);
  if (filters.category) parts.push(`category: ${filters.category}`);
  return parts;
}

export async function reportPdfDocument(input: {
  campusId: string;
  userId: string;
  title: string;
  filters: { classId?: string; sectionId?: string; from?: string; to?: string; feeGroupId?: string; category?: string };
  now?: Date;
}): Promise<{ lines: string[]; logo: ReportPdfLogo | null; footer: string }> {
  const context = await campusContext(input.campusId);
  const [user, filters, logo] = await Promise.all([
    prisma.user.findFirst({
      where: { id: input.userId, campusId: input.campusId },
      select: { firstName: true, lastName: true, username: true },
    }),
    filterLine(input.campusId, input.filters),
    schoolLogo(input.campusId),
  ]);
  const generatedBy =
    [user?.firstName, user?.lastName].map((part) => part?.trim() ?? "").filter(Boolean).join(" ") ||
    user?.username ||
    "";
  const when = formatWhen(input.now ?? new Date(), context.timeZone, context.dateFormat);
  return {
    lines: reportHeaderLines({ ...context, title: input.title, filters }),
    logo: logo ? logoForPdf(logo.mime, logo.bytes) : null,
    footer: [when, generatedBy].filter(Boolean).join("  "),
  };
}
