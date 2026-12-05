import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { reversedPaymentIds } from "@/lib/services/payroll-records";
import { HttpError, notFound } from "@/lib/errors";
import { ok } from "@/lib/http";
import { schoolLogo } from "@/lib/school-branding";
import { logoForPdf } from "@/lib/reports/logo-image";
import { fail } from "@/lib/http";
import { issuePayslips, payslipPdfBlock, presentPayslipRegister, type PayslipRecord, type RegisterRow } from "@/lib/payroll/payslip";

function textOrNull(value: unknown) {
  const text = typeof value === "string" ? value.trim() : "";
  return text || null;
}

function monthQuery(value: string | null) {
  const match = /^(\d{4})-(\d{2})/.exec(value || "");
  if (!match) return null;
  const month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  return { year: Number(match[1]), month, key: `${match[1]}-${match[2]}` };
}

function snapshotOf(value: Prisma.JsonValue | null) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as {
    name?: unknown;
    designation?: unknown;
    department?: unknown;
    bank?: { bank_name?: unknown; account_number?: unknown };
  };
  return {
    name: textOrNull(row.name),
    designation: textOrNull(row.designation),
    department: textOrNull(row.department),
    bankName: textOrNull(row.bank?.bank_name),
    accountNumber: textOrNull(row.bank?.account_number),
  };
}

const entryInclude = {
  run: true,
  payments: true,
  staff: { include: { designation: true, department: true, bank: true } },
} satisfies Prisma.PayrollEntryInclude;

type LoadedEntry = Prisma.PayrollEntryGetPayload<{ include: typeof entryInclude }>;

function personName(staff: { firstName: string; lastName: string | null; employeeId: string }, snapshotName: string | null) {
  return snapshotName || [staff.firstName, staff.lastName].filter(Boolean).join(" ").trim() || staff.employeeId;
}

function toRecord(entry: LoadedEntry, campusName: string | null): PayslipRecord {
  const snapshot = snapshotOf(entry.snapshot);
  const period = `${entry.run.year}-${String(entry.run.month).padStart(2, "0")}`;
  return {
    id: entry.id,
    campusName,
    employeeName: personName(entry.staff, snapshot?.name ?? null),
    employeeCode: entry.staff.employeeId,
    designation: snapshot?.designation ?? entry.staff.designation?.name ?? null,
    department: snapshot?.department ?? entry.staff.department?.name ?? null,
    period,
    gross: entry.gross?.toString() ?? null,
    net: entry.net?.toString() ?? null,
    bankName: snapshot?.bankName ?? entry.staff.bank?.bankName ?? null,
    accountNumber: snapshot?.accountNumber ?? entry.staff.bank?.accountNumber ?? null,
    downloadedAt: entry.downloadedAt,
  };
}

function paidOf(entry: LoadedEntry, reversed: ReadonlySet<string>) {
  return entry.payments
    .filter((row) => !reversed.has(row.id))
    .reduce((total, row) => total.add(row.amount), new Prisma.Decimal(0))
    .toFixed(2);
}

function last4(account: string | null) {
  if (!account || account.length < 4) return null;
  return account.slice(-4);
}

async function campusIdentity(campusId: string) {
  const campus = await prisma.campus.findUnique({ where: { id: campusId }, select: { name: true, currencyCode: true } });
  return { name: textOrNull(campus?.name), currency: campus?.currencyCode ?? null };
}

async function lockedEntries(campusId: string) {
  return prisma.payrollEntry.findMany({
    where: { status: "LOCKED", run: { campusId } },
    include: entryInclude,
    orderBy: [{ run: { year: "desc" } }, { run: { month: "desc" } }],
  });
}

async function logoPair(campusId: string) {
  const stored = await schoolLogo(campusId);
  if (!stored) return { logo: null, logoDataUrl: null };
  return {
    logo: logoForPdf(stored.mime, stored.bytes),
    logoDataUrl: `data:${stored.mime};base64,${stored.bytes.toString("base64")}`,
  };
}

async function markDownloaded(campusId: string, ids: string[], at: Date) {
  if (!ids.length) return;
  await prisma.payrollEntry.updateMany({
    where: { id: { in: ids }, downloadedAt: null, run: { campusId } },
    data: { downloadedAt: at },
  });
}

function htmlResponse(html: string) {
  return new NextResponse(html, { headers: { "content-type": "text/html; charset=utf-8" } });
}

function pdfResponse(pdf: Uint8Array, filename: string) {
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="${filename}"`,
    },
  });
}

export async function renderPayslipHttp(campusId: string, parts: string[], url: URL) {
  const [root, second, third] = parts;
  if (root === "payslip-register") {
    const selected = monthQuery(url.searchParams.get("month"));
    const [identity, entries, run, reversed] = await Promise.all([
      campusIdentity(campusId),
      lockedEntries(campusId),
      selected
        ? prisma.payrollRun.findUnique({
          where: { campusId_year_month: { campusId, year: selected.year, month: selected.month } },
          select: { status: true },
        })
        : Promise.resolve(null),
      reversedPaymentIds(campusId),
    ]);
    const rows: RegisterRow[] = entries.map((entry) => {
      const snapshot = snapshotOf(entry.snapshot);
      const account = snapshot?.accountNumber ?? entry.staff.bank?.accountNumber ?? null;
      return {
        id: entry.id,
        runId: entry.runId,
        year: entry.run.year,
        month: entry.run.month,
        employeeName: personName(entry.staff, snapshot?.name ?? null),
        employeeCode: entry.staff.employeeId,
        department: snapshot?.department ?? entry.staff.department?.name ?? null,
        gross: entry.gross?.toString() ?? null,
        net: entry.net?.toString() ?? null,
        paid: paidOf(entry, reversed),
        currency: identity.currency,
        downloadedAt: entry.downloadedAt?.toISOString() ?? null,
        lockedAt: entry.lockedAt?.toISOString() ?? null,
        bankName: snapshot?.bankName ?? entry.staff.bank?.bankName ?? null,
        accountLast4: last4(account),
      };
    });
    return ok({ data: presentPayslipRegister({ month: selected?.key ?? null, runStatus: run?.status ?? null, rows }) });
  }

  const identity = await campusIdentity(campusId);
  const images = await logoPair(campusId);
  const now = new Date();
  const bulk = root === "payslip-print" || (root === "payslips" && (!second || second === "pdf"));
  const format = root === "payslip-print" || third === "html" ? "html" : url.searchParams.get("format") === "pdf" || third === "pdf" || second === "pdf" ? "pdf" : "html";
  let records: PayslipRecord[] = [];
  if (bulk) {
    const selected = monthQuery(url.searchParams.get("month"));
    if (!selected) {
      return fail(new HttpError(422, "validation_error", "Choose a payroll month.", { month: "Choose a payroll month." }));
    }
    const entries = await lockedEntries(campusId);
    records = entries
      .filter((entry) => !selected || (entry.run.year === selected.year && entry.run.month === selected.month))
      .map((entry) => toRecord(entry, identity.name));
    if (!records.length && format === "pdf") return fail(notFound("payslip"));
    if (!records.length) {
      return htmlResponse("<!doctype html><html><head><meta charset=\"utf-8\"><title>Payslip</title><style>@page{size:A4 landscape}body{font-family:\"Instrument Sans\",sans-serif;color:#202333;font-size:13px;margin:24px}h1{font-size:18px;color:#302a7e}@media print{button{display:none}}</style></head><body><h1>Payslip</h1><p>No locked payslips for this month.</p><button type=\"button\" onclick=\"window.print()\">Print / Save PDF</button></body></html>");
    }
  } else if (root === "payslips" && second) {
    const entry = await prisma.payrollEntry.findFirst({
      where: { id: second, status: "LOCKED", run: { campusId } },
      include: entryInclude,
    });
    if (!entry) return fail(notFound("payslip"));
    records = [toRecord(entry, identity.name)];
  } else {
    return fail(notFound("payroll route"));
  }
  if (format === "pdf") {
    const blocked = payslipPdfBlock(records);
    if (blocked) return fail(blocked);
  }

  const issued = await issuePayslips({
    records,
    format,
    now,
    logo: images.logo,
    logoDataUrl: images.logoDataUrl,
    markDownloaded: (ids, at) => markDownloaded(campusId, ids, at),
  });
  if (issued.html) return htmlResponse(issued.html);
  return pdfResponse(issued.pdf!, issued.filename || "payslip.pdf");
}
