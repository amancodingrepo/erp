import { describe, expect, it } from "vitest";
import { deflateSync } from "zlib";
import { toPdf } from "./schema";
import { logoForPdf } from "./logo-image";
import { reportHeaderLines } from "./document";
import {
  EMPTY_BOARD_PROFILE,
  ATTENDANCE_VARIANTS,
  EXAM_VARIANTS,
  FEE_VARIANTS,
  EMPTY_MODULE_PRESENCE,
  MODULE_VARIANTS,
  STATUTORY_VARIANTS,
  STUDENT_VARIANTS,
  compileReportCatalog,
  parseBoardProfile,
  parseDefinitions,
  runnableDefinition,
  seedDefinitions,
} from "./definitions";

function tinyJpeg(width: number, height: number) {
  const components = 3;
  const payload = Buffer.alloc(1 + 2 + 2 + 1 + components * 3);
  payload[0] = 8;
  payload.writeUInt16BE(height, 1);
  payload.writeUInt16BE(width, 3);
  payload[5] = components;
  for (let i = 0; i < components; i++) {
    payload[6 + i * 3] = i + 1;
    payload[7 + i * 3] = 0x11;
    payload[8 + i * 3] = 0;
  }
  const length = Buffer.alloc(2);
  length.writeUInt16BE(2 + payload.length);
  return Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff, 0xc0]),
    length,
    payload,
    Buffer.from([0xff, 0xd9]),
  ]);
}

function tinyPng() {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(1, 0);
  ihdr.writeUInt32BE(1, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    return Buffer.concat([len, Buffer.from(type), data, Buffer.alloc(4)]);
  };
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(Buffer.from([0, 10, 20, 30]))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

describe("report definitions", () => {
  it("seeds the live readers for an empty campus and stores no school identity", () => {
    const catalog = compileReportCatalog(null);
    const variants = STUDENT_VARIANTS.length + FEE_VARIANTS.length + ATTENDANCE_VARIANTS.length + EXAM_VARIANTS.length + STATUTORY_VARIANTS.length + MODULE_VARIANTS.length;
    expect(catalog.definitions).toHaveLength(29 + variants);
    expect(catalog.definitions.find((row) => row.key === "corporate-students")?.blocked).toBe(true);
    expect(catalog.definitions.find((row) => row.key === "special-collection")?.blocked).toBe(true);
    expect(catalog.definitions.find((row) => row.key === "fee-approval")?.blocked).toBe(true);
    expect(catalog.definitions.find((row) => row.key === "period-attendance")?.blocked).toBe(true);
    expect(catalog.definitions.find((row) => row.key === "rfid-attendance")?.blocked).toBe(true);
    expect(catalog.definitions.find((row) => row.key === "teacher-performance")?.blocked).toBe(true);
    expect(catalog.definitions.find((row) => row.key === "notice-approval")?.blocked).toBe(true);
    expect(catalog.definitions.find((row) => row.key === "notice-push")?.blocked).toBe(true);
    expect(catalog.definitions.find((row) => row.key === "term-report-card")?.blocked).toBe(false);
    expect(catalog.definitions.find((row) => row.key === "term-report-card")?.columns).toContain("grade");
    expect(catalog.definitions.find((row) => row.key === "udise-enrolment")?.columns).toEqual(["class", "gender", "category", "count"]);
    expect(catalog.definitions.find((row) => row.key === "udise-exceptions")?.blocked).toBe(false);
    expect(catalog.definitions.find((row) => row.key === "admission-register")?.filters).toEqual(["classId", "sectionId", "from", "to"]);
    expect(JSON.stringify(catalog.definitions.find((row) => row.key === "udise-enrolment"))).not.toContain("cwsn");
    expect(catalog.definitions.find((row) => row.key === "driver-attendance")).toBeUndefined();
    expect(catalog.definitions.filter((row) => !row.blocked)).toHaveLength(29 + variants - 8);
    expect(catalog.definitions.find((row) => row.key === "class-timetable")?.hidden).toBe(true);
    expect(catalog.definitions.find((row) => row.key === "library-stock")?.hidden).toBe(true);
    expect(() => runnableDefinition(catalog.definitions, "library-stock")).toThrow();
    expect(runnableDefinition(catalog.definitions, "students").key).toBe("students");
    expect(catalog.definitions.find((row) => row.key === "library-issues")?.columns).toEqual(["title", "memberNo", "issuedAt", "dueOn", "returned", "fine"]);
    expect(catalog.definitions.find((row) => row.key === "payroll")?.columns).toEqual(["employeeId", "name", "period", "gross", "pf", "esi", "tds", "net"]);
    expect(catalog.definitions.find((row) => row.key === "store-orders")?.columns).toEqual(["studentId", "itemId", "qty", "amount", "source", "status"]);
    expect(catalog.definitions.find((row) => row.key === "hostel-students")?.columns).toEqual(["admissionNo", "name", "class", "section", "hostel", "room", "roomType", "since", "hostelFee"]);
    expect(catalog.definitions.find((row) => row.key === "notice-views")?.columns).toEqual(["title", "channel", "type", "publishAt", "readCount"]);
    expect(catalog.boardProfile).toEqual(EMPTY_BOARD_PROFILE);
    expect(JSON.stringify(catalog)).not.toContain("CBSE");
    expect(JSON.stringify(catalog)).not.toContain("logo");
    expect(catalog.definitions.find((row) => row.key === "strength")?.columns).toContain("gender");
    expect(catalog.definitions.find((row) => row.key === "strength-category")?.columns).toEqual(["category", "count"]);
    expect(catalog.definitions.find((row) => row.key === "parent-sibling")?.blocked).toBe(false);
    expect(catalog.definitions.find((row) => row.key === "head-outstanding")?.columns).toEqual(["head", "balance", "count"]);
    expect(catalog.definitions.find((row) => row.key === "fee-structure")?.source).toBe("fee-masters");
    expect(catalog.definitions.find((row) => row.key === "dues")?.columns).toEqual(["admissionNo", "name", "feeGroup", "description", "balance"]);
    expect(catalog.definitions.find((row) => row.key === "staff-attendance")?.filters).toEqual(["from", "to", "category"]);
    expect(catalog.definitions.find((row) => row.key === "daily-attendance")?.columns).toEqual(["date", "class", "section", "status", "count"]);
  });

  it("keeps two category labels exactly as the campus saved them", () => {
    const profile = parseBoardProfile({
      code: "mpbse",
      boards: ["mpbse"],
      maps: { category: { SC: "1", ST: "2" } },
    });
    expect(profile.maps.category).toEqual({ SC: "1", ST: "2" });
    expect(profile.maps.gender).toEqual({});
    expect(profile.boardName).toBe("");
  });

  it("prints the empty-campus category title and both category labels in the same table", () => {
    const title = compileReportCatalog(null).definitions.find((row) => row.key === "strength-category")?.title;
    expect(title).toBe("Category strength");
    const report = {
      title: title ?? "",
      columns: ["category", "count"],
      rows: [
        { category: "SC", count: 2 },
        { category: "ST", count: 1 },
      ],
    };
    const pdf = Buffer.from(toPdf(report, {
      lines: reportHeaderLines({
        schoolName: "",
        address: "",
        boardName: "",
        affiliationNo: "",
        principalName: "",
        title: report.title,
        sessionName: "",
        filters: [],
      }),
      footer: "",
    })).toString("latin1");
    expect(pdf).toContain("Category strength");
    expect(pdf).toContain("SC");
    expect(pdf).toContain("ST");
    expect(pdf).not.toContain("श्रेणी");
  });

  it("rejects a column the reader does not return and a catalog with a live key removed", () => {
    const rows = seedDefinitions().map(({ aliases: _aliases, blocked: _blocked, pending: _pending, ...row }) => row);
    expect(() =>
      parseDefinitions(rows.map((row) => (row.key === "dues" ? { ...row, columns: ["admissionNo", "notAColumn"] } : row))),
    ).toThrow();
    expect(() => parseDefinitions(rows.filter((row) => row.key !== "dues"))).toThrow();
  });

  it("applies a strength grouping the reader supports and blocks an unknown key", () => {
    const rows = seedDefinitions().map(({ aliases: _aliases, blocked: _blocked, pending: _pending, ...row }) =>
      row.key === "strength"
        ? { ...row, groupBy: ["class"], sort: ["class"] }
        : row.key === "daily-attendance"
          ? { ...row, groupBy: ["date"] }
          : row,
    );
    rows.push({
      key: "not-a-report",
      title: "Not a report",
      pack: "students",
      boards: [],
      source: "students",
      groupBy: [],
      filters: ["classId"],
      columns: ["admissionNo"],
      sort: [],
      subtotal: false,
      hidden: false,
    });
    const catalog = compileReportCatalog({ definitions: rows, boardProfile: EMPTY_BOARD_PROFILE });
    expect(catalog.definitions.find((row) => row.key === "strength")?.pending).toEqual([]);
    expect(catalog.definitions.find((row) => row.key === "daily-attendance")?.pending).toContain("groupBy");
    expect(catalog.definitions.find((row) => row.key === "not-a-report")).toMatchObject({
      blocked: true,
      title: "Not a report",
    });
    expect(catalog.definitions.find((row) => row.key === "strength-house")).toBeTruthy();
  });

  it("shows a module key when that campus has rows and keeps a saved hide", () => {
    const open = compileReportCatalog(null, { ...EMPTY_MODULE_PRESENCE, timetable: true, store: true });
    expect(open.definitions.find((row) => row.key === "class-timetable")?.hidden).toBe(false);
    expect(open.definitions.find((row) => row.key === "teacher-timetable")?.hidden).toBe(false);
    expect(open.definitions.find((row) => row.key === "store-category")?.hidden).toBe(false);
    expect(open.definitions.find((row) => row.key === "daycare-roll")?.hidden).toBe(true);
    const rows = seedDefinitions().map(({ aliases: _aliases, blocked: _blocked, pending: _pending, ...row }) => row);
    rows.push({
      key: "class-timetable",
      title: "Class timetable",
      pack: "timetable",
      boards: [],
      source: "timetable",
      groupBy: [],
      filters: ["classId", "sectionId"],
      columns: ["class", "section", "weekday", "period", "subject", "staff", "room"],
      sort: [],
      subtotal: false,
      hidden: true,
    });
    const saved = compileReportCatalog(
      { definitions: rows, boardProfile: EMPTY_BOARD_PROFILE },
      { ...EMPTY_MODULE_PRESENCE, timetable: true },
    );
    expect(saved.definitions.find((row) => row.key === "class-timetable")?.hidden).toBe(true);
  });
});

describe("report header", () => {
  it("prints only the values that were fetched", () => {
    expect(
      reportHeaderLines({
        schoolName: "Green Valley",
        address: "1 Road",
        boardName: "",
        affiliationNo: "",
        principalName: "",
        title: "Due fees",
        sessionName: "2025-26",
        filters: ["classId: V"],
      }),
    ).toEqual(["Green Valley", "1 Road", "Due fees", "2025-26", "classId: V"]);
  });

  it("embeds a fetched jpeg and leaves a webp logo out of the pdf", () => {
    const jpeg = logoForPdf("image/jpeg", tinyJpeg(2, 3));
    expect(jpeg).toMatchObject({ width: 2, height: 3, filter: "DCTDecode" });
    const bytes = toPdf(
      { title: "Due fees", columns: ["name"], rows: [{ name: "Ada" }] },
      { lines: ["Green Valley", "Due fees"], logo: jpeg, footer: "2026-11-27 09:00  Admin" },
    );
    const text = new TextDecoder().decode(bytes);
    expect(text).toContain("Green Valley");
    expect(text).toContain("/DCTDecode");
    expect(text).not.toContain("Campus");
    expect(logoForPdf("image/webp", Buffer.from("RIFF"))).toBeNull();
    expect(logoForPdf("image/png", tinyPng())?.filter).toBe("FlateDecode");
  });
});
