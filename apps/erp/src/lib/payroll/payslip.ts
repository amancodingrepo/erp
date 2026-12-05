import { HttpError, notFound } from "@/lib/errors";
import { buildPayslipPdf, isWinAnsi, type ReportPdfLogo } from "@/lib/pdf/simple";

export type PayslipRecord = {
  id: string;
  campusName: string | null;
  employeeName: string;
  employeeCode: string | null;
  designation: string | null;
  department: string | null;
  period: string;
  gross: string | null;
  net: string | null;
  bankName: string | null;
  accountNumber: string | null;
  downloadedAt: Date | null;
};

export type RegisterRow = {
  id: string;
  runId: string;
  year: number;
  month: number;
  employeeName: string;
  employeeCode: string | null;
  department: string | null;
  gross: string | null;
  net: string | null;
  paid: string | null;
  currency: string | null;
  downloadedAt: string | null;
  lockedAt: string | null;
  bankName: string | null;
  accountLast4: string | null;
};

const PDF_MESSAGE = "This payslip contains characters the PDF font cannot draw. Print the HTML preview instead.";

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char] || char));
}

function linesOf(record: PayslipRecord) {
  const rows = ["Payslip"];
  if (record.campusName) rows.push(record.campusName);
  rows.push(`Period: ${record.period}`);
  rows.push(`Employee: ${record.employeeName}`);
  if (record.employeeCode) rows.push(`Employee code: ${record.employeeCode}`);
  if (record.designation) rows.push(`Designation: ${record.designation}`);
  if (record.department) rows.push(`Department: ${record.department}`);
  if (record.gross != null) rows.push(`Gross: ${record.gross}`);
  if (record.net != null) rows.push(`Net: ${record.net}`);
  if (record.bankName) rows.push(`Bank: ${record.bankName}`);
  if (record.accountNumber) rows.push(`Account: ${record.accountNumber}`);
  return rows;
}

export function payslipPdfAllowed(record: PayslipRecord) {
  return linesOf(record).every((line) => isWinAnsi(line));
}

const PAYSLIP_STYLE = "@page{size:A4 landscape}body{font-family:\"Instrument Sans\",sans-serif;color:#202333;font-size:13px;margin:24px}header{display:flex;align-items:center;gap:12px}img{height:48px}h1{font-size:18px;color:#302a7e;margin:0}table{width:100%;border-collapse:collapse}td{border-bottom:1px solid #ddd;text-align:left;padding:6px 0}section{break-after:page}section:last-of-type{break-after:auto}@media print{button{display:none}}";

function logoImg(logoDataUrl: string | null) {
  return logoDataUrl && /^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/=\s]+$/i.test(logoDataUrl)
    ? `<img src="${logoDataUrl}" alt="">`
    : "";
}

function payslipSection(record: PayslipRecord, logo: string) {
  const facts = linesOf(record).slice(1).map((line) => `<tr><td>${escapeHtml(line)}</td></tr>`).join("");
  return `<section><header>${logo}<div><h1>Payslip</h1></div></header><table>${facts}</table></section>`;
}

export function payslipHtml(record: PayslipRecord, logoDataUrl: string | null) {
  const logo = logoImg(logoDataUrl);
  return `<!doctype html><html><head><meta charset="utf-8"><title>Payslip</title><style>${PAYSLIP_STYLE}</style></head><body>${payslipSection(record, logo)}<button type="button" onclick="window.print()">Print / Save PDF</button></body></html>`;
}

export function payslipHtmlDocument(records: PayslipRecord[], logoDataUrl: string | null) {
  if (records.length === 1) return payslipHtml(records[0]!, logoDataUrl);
  const logo = logoImg(logoDataUrl);
  const sections = records.map((record) => payslipSection(record, logo)).join("");
  return `<!doctype html><html><head><meta charset="utf-8"><title>Payslip</title><style>${PAYSLIP_STYLE}</style></head><body>${sections}<button type="button" onclick="window.print()">Print / Save PDF</button></body></html>`;
}

export function payslipFilename(record: PayslipRecord) {
  const code = record.employeeCode || "";
  if (code && isWinAnsi(code) && /^[A-Za-z0-9._-]+$/.test(code)) return `payslip-${code}.pdf`;
  return "payslip.pdf";
}

export function payslipPdfBlock(records: PayslipRecord[]) {
  if (records.some((record) => !payslipPdfAllowed(record))) {
    return new HttpError(422, "unsupported_unicode", PDF_MESSAGE);
  }
  return null;
}

export async function issuePayslips(input: {
  records: PayslipRecord[];
  format: "html" | "pdf";
  now: Date;
  logo?: ReportPdfLogo | null;
  logoDataUrl?: string | null;
  markDownloaded: (ids: string[], at: Date) => Promise<void>;
}) {
  if (!input.records.length) throw notFound("payslip");
  if (input.format === "html") {
    const html = payslipHtmlDocument(input.records, input.logoDataUrl ?? null);
    return { status: 200 as const, html, pdf: null, filename: null, wrote: [] as string[] };
  }
  const blocked = payslipPdfBlock(input.records);
  if (blocked) throw blocked;
  const pages = input.records.map((record) => linesOf(record));
  const pdf = buildPayslipPdf({ lines: pages[0] ?? ["Payslip"], pages, logo: input.logo ?? null });
  const pending = input.records.filter((record) => record.downloadedAt == null).map((record) => record.id);
  if (pending.length) await input.markDownloaded(pending, input.now);
  return {
    status: 200 as const,
    html: null,
    pdf,
    filename: input.records.length === 1 ? payslipFilename(input.records[0]!) : "payslips.pdf",
    wrote: pending,
  };
}

export function presentPayslipRegister(input: {
  month: string | null;
  runStatus: string | null;
  rows: RegisterRow[];
}) {
  const counts = new Map<string, number>();
  const runs = new Map<string, { id: string; month: string; employees: number }>();
  for (const row of input.rows) {
    const key = `${row.year}-${String(row.month).padStart(2, "0")}`;
    counts.set(key, (counts.get(key) || 0) + 1);
    const run = runs.get(row.runId) || { id: row.runId, month: `${key}-01`, employees: 0 };
    run.employees += 1;
    runs.set(row.runId, run);
  }
  const selected = input.month ? input.month.slice(0, 7) : null;
  const entries = input.rows
    .filter((row) => !selected || `${row.year}-${String(row.month).padStart(2, "0")}` === selected)
    .map((row) => ({
      id: row.id,
      run_id: row.runId,
      employee_name: row.employeeName,
      employee_code: row.employeeCode,
      department: row.department,
      gross: row.gross,
      net: row.net,
      paid: row.paid,
      currency: row.currency,
      downloaded_at: row.downloadedAt,
      generated_on: row.lockedAt,
      pay_date: row.lockedAt,
      bill_number: null,
      run_sequence: null,
      bank_name: row.bankName,
      bank_account_last4: row.accountLast4,
    }));
  return {
    entries,
    months: [...counts.entries()].map(([month, employees]) => ({ month: `${month}-01`, employees })),
    runs: [...runs.values()].map((run) => ({ ...run, status: "locked" })),
    downloaded_count: entries.filter((row) => row.downloaded_at).length,
    run: input.runStatus ? { status: input.runStatus.toLowerCase() } : null,
  };
}
