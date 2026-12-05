import { describe, expect, it } from "vitest";
import { HttpError } from "@/lib/errors";
import { buildPayslipPdf } from "@/lib/pdf/simple";
import { issuePayslips, presentPayslipRegister, type PayslipRecord } from "./payslip";

const savedAt = new Date("2026-04-30T00:00:00.000Z");

function record(patch: Partial<PayslipRecord> = {}): PayslipRecord {
  return {
    id: "entry-1",
    campusName: "Green Valley",
    employeeName: "Ada Lovelace",
    employeeCode: "E1",
    designation: "Teacher",
    department: "Science",
    period: "2026-04",
    gross: "100.00",
    net: "100.00",
    bankName: "Bank",
    accountNumber: "000123456789",
    downloadedAt: null,
    ...patch,
  };
}

describe("payslip download rules", () => {
  it("leaves downloadedAt null for an HTML preview", async () => {
    let marks = 0;
    const issued = await issuePayslips({
      records: [record()],
      format: "html",
      now: savedAt,
      markDownloaded: async () => { marks += 1; },
    });
    expect(marks).toBe(0);
    expect(issued.html).toContain("Payslip");
    expect(issued.html).toContain("Ada Lovelace");
    expect(issued.html).toContain("onclick=\"window.print()\"");
    expect(issued.html).not.toContain("वेतन");
    expect(issued.wrote).toEqual([]);
  });

  it("sets downloadedAt once for a PDF and leaves the second response unchanged", async () => {
    const marked: Date[] = [];
    const first = await issuePayslips({
      records: [record()],
      format: "pdf",
      now: savedAt,
      markDownloaded: async (_ids, at) => { marked.push(at); },
    });
    const second = await issuePayslips({
      records: [record({ downloadedAt: savedAt })],
      format: "pdf",
      now: new Date("2026-05-02T00:00:00.000Z"),
      markDownloaded: async (_ids, at) => { marked.push(at); },
    });
    expect(first.pdf).toBeInstanceOf(Uint8Array);
    expect(marked).toEqual([savedAt]);
    expect(second.wrote).toEqual([]);
    const pdf = Buffer.from(first.pdf!).toString("latin1");
    expect(pdf).toContain("/MediaBox [0 0 842 595]");
    expect(pdf).toContain("/BaseFont /Helvetica");
    expect(pdf).toContain("/BaseFont /Times-Roman");
    expect(pdf).not.toContain("/FontFile");
  });

  it("prints one page and one print button for each payslip in a batch", async () => {
    const marked: string[][] = [];
    const pdf = await issuePayslips({
      records: [record(), record({ id: "entry-2", employeeName: "Grace Hopper", employeeCode: "E2" })],
      format: "pdf",
      now: savedAt,
      markDownloaded: async (ids) => { marked.push(ids); },
    });
    const bytes = Buffer.from(pdf.pdf!).toString("latin1");
    expect(bytes).toContain("/Count 2");
    expect(bytes.match(/\/MediaBox \[0 0 842 595\]/g)).toHaveLength(2);
    expect(marked).toEqual([["entry-1", "entry-2"]]);
    const html = await issuePayslips({
      records: [record(), record({ id: "entry-2", employeeName: "Grace Hopper", employeeCode: "E2" })],
      format: "html",
      now: savedAt,
      markDownloaded: async () => { throw new Error("html must not mark a download"); },
    });
    expect(html.html!.match(/<!doctype/gi)).toHaveLength(1);
    expect(html.html).toContain("Grace Hopper");
    expect(html.html!.match(/window\.print\(\)/g)).toHaveLength(1);
    expect(html.wrote).toEqual([]);
  });

  it("returns 422 for Devanagari and does not mark the payslip downloaded", async () => {
    let marks = 0;
    await expect(issuePayslips({
      records: [record({ employeeName: "आदा" })],
      format: "pdf",
      now: savedAt,
      markDownloaded: async () => { marks += 1; },
    })).rejects.toMatchObject({ status: 422, code: "unsupported_unicode" });
    expect(marks).toBe(0);
    let batchMarks = 0;
    await expect(issuePayslips({
      records: [record(), record({ id: "entry-2", employeeName: "आदा" })],
      format: "pdf",
      now: savedAt,
      markDownloaded: async () => { batchMarks += 1; },
    })).rejects.toMatchObject({ status: 422, code: "unsupported_unicode" });
    expect(batchMarks).toBe(0);
  });

  it("treats a missing campus payslip as not found", async () => {
    await expect(issuePayslips({
      records: [],
      format: "pdf",
      now: savedAt,
      markDownloaded: async () => { throw new Error("should not write"); },
    })).rejects.toBeInstanceOf(HttpError);
    await expect(issuePayslips({
      records: [],
      format: "html",
      now: savedAt,
      markDownloaded: async () => { throw new Error("should not write"); },
    })).rejects.toMatchObject({ status: 404 });
  });

  it("draws a saved logo on the left and omits one when none is stored", () => {
    const plain = Buffer.from(buildPayslipPdf({ lines: ["Payslip", "Employee: Ada"] })).toString("latin1");
    expect(plain).not.toContain("/XObject");
    const withLogo = Buffer.from(buildPayslipPdf({
      lines: ["Payslip", "Employee: Ada"],
      logo: { width: 2, height: 2, filter: "DCTDecode", data: new Uint8Array([1, 2, 3]) },
    })).toString("latin1");
    expect(withLogo).toContain("36 ");
    expect(withLogo).toContain("/Im1 Do");
  });

  it("lists locked payslips without inventing a bill number", () => {
    const register = presentPayslipRegister({
      month: "2026-04",
      runStatus: "LOCKED",
      rows: [{
        id: "entry-1",
        runId: "run-1",
        year: 2026,
        month: 4,
        employeeName: "Ada Lovelace",
        employeeCode: "E1",
        department: "Science",
        gross: "100.00",
        net: "100.00",
        paid: "0.00",
        currency: "INR",
        downloadedAt: null,
        lockedAt: savedAt.toISOString(),
        bankName: "Bank",
        accountLast4: "6789",
      }],
    });
    expect(register.downloaded_count).toBe(0);
    expect(register.entries[0]?.bill_number).toBeNull();
    expect(register.run).toEqual({ status: "locked" });
    expect(register.months).toEqual([{ month: "2026-04-01", employees: 1 }]);
  });
});
