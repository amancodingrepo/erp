import { describe, expect, it } from "vitest";
import {
  completedYears,
  countBy,
  sumBy,
  dailyAttendanceRows,
  libraryIssueRows,
  noticeViewRows,
  payrollSlipRows,
  reportLabel,
  gradeLetter,
  daycareRows,
  hostelRoomRows,
  labelMatches,
  libraryStockRows,
  messageRows,
  payrollElementRows,
  portalCode,
  reportCardRows,
  storeCategoryRows,
  timetableRows,
  udiseEnrolmentRows,
  udiseGaps,
  staffAttendanceSummary,
  termLabel,
  storeOrderRows,
  strengthRows,
  visitorRows,
  resultSummaryRows,
  examAbsentRows,
  consolidatedPerformanceRows,
  fuelLogRows,
  subtotalRow,
} from "./aggregate";

describe("strengthRows", () => {
  it("counts by class, section, and whatever gender values are present", () => {
    const rows = strengthRows([
      { className: "5", sectionName: "A", gender: "MALE" },
      { className: "5", sectionName: "A", gender: "MALE" },
      { className: "5", sectionName: "A", gender: "FEMALE" },
      { className: "6", sectionName: "B", gender: null },
    ]);
    expect(rows).toEqual([
      { class: "5", section: "A", gender: "FEMALE", count: 1 },
      { class: "5", section: "A", gender: "MALE", count: 2 },
      { class: "6", section: "B", gender: "", count: 1 },
    ]);
  });
});

describe("dailyAttendanceRows", () => {
  it("counts each status that appears, without a fixed status list", () => {
    const rows = dailyAttendanceRows([
      {
        date: new Date("2026-04-01T00:00:00.000Z"),
        className: "5",
        sectionName: "A",
        status: "PRESENT",
      },
      {
        date: "2026-04-01",
        className: "5",
        sectionName: "A",
        status: "PRESENT",
      },
      {
        date: "2026-04-01",
        className: "5",
        sectionName: "A",
        status: "LEAVE",
      },
    ]);
    expect(rows).toEqual([
      { date: "2026-04-01", class: "5", section: "A", status: "LEAVE", count: 1 },
      { date: "2026-04-01", class: "5", section: "A", status: "PRESENT", count: 2 },
    ]);
  });
});

describe("noticeViewRows", () => {
  it("uses stored channel and type, and counts reads per notice", () => {
    const rows = noticeViewRows(
      [
        {
          id: "n1",
          title: "Holiday",
          channelKind: "school",
          type: "alert",
          publishAt: new Date("2026-04-02T00:00:00.000Z"),
        },
        {
          id: "n2",
          title: "Worksheet",
          channelKind: "class",
          type: "homework_worksheet",
          publishAt: new Date("2026-04-03T00:00:00.000Z"),
        },
      ],
      [{ noticeId: "n1" }, { noticeId: "n1" }],
    );
    expect(rows[0]).toMatchObject({
      title: "Holiday",
      channel: "school",
      type: "alert",
      readCount: 2,
    });
    expect(rows[1]?.readCount).toBe(0);
  });
});

describe("reportLabel", () => {
  it("turns a key into a label without a lookup table", () => {
    expect(reportLabel("notice-views")).toBe("notice views");
  });
});

describe("fuelLogRows", () => {
  it("keeps live fill rows for the transport fuel grain", () => {
    expect(
      fuelLogRows([
        {
          vehicleId: "v1",
          litres: 20,
          amount: 500,
          odometer: 1200,
          at: "2026-04-01T07:00:00.000Z",
          note: "depot",
        },
      ]),
    ).toEqual([
      {
        vehicleId: "v1",
        litres: 20,
        amount: 500,
        odometer: 1200,
        at: "2026-04-01",
        note: "depot",
      },
    ]);
  });
});

describe("performance analytics grains", () => {
  it("summarizes live marks, lists absents, and consolidates per student", () => {
    const marks = [
      { student: "Asha", exam: "Term 1", subject: "Math", marks: 80, isAbsent: false },
      { student: "Ravi", exam: "Term 1", subject: "Math", marks: 60, isAbsent: false },
      { student: "Ida", exam: "Term 1", subject: "Math", marks: null, isAbsent: true },
    ];
    expect(resultSummaryRows(marks)[0]).toMatchObject({
      exam: "Term 1",
      subject: "Math",
      students: 3,
      present: 2,
      absent: 1,
      average: 70,
    });
    expect(examAbsentRows(marks)).toEqual([
      { student: "Ida", exam: "Term 1", subject: "Math" },
    ]);
    expect(consolidatedPerformanceRows(marks).find((row) => row.student === "Asha")).toMatchObject({
      exam: "Term 1",
      total: 80,
      count: 1,
      average: 80,
      absences: 0,
    });
  });
});

describe("later report grains", () => {
  it("maps live library payroll visitor and store rows", () => {
    expect(
      libraryIssueRows([
        {
          title: "Physics",
          memberNo: "M1",
          issuedAt: "2026-04-01",
          dueOn: "2026-04-08",
          returnedAt: null,
          fine: 0,
        },
      ])[0],
    ).toMatchObject({ title: "Physics", returned: "no" });
    expect(
      payrollSlipRows([
        {
          employeeId: "E1",
          name: "Asha",
          year: 2026,
          month: 4,
          gross: 50000,
          pf: 1800,
          esi: 375,
          tds: 0,
          net: 47617,
        },
      ])[0].period,
    ).toBe("2026-04");
    expect(
      visitorRows([
        {
          name: "Ravi",
          purpose: "Meeting",
          inAt: "2026-04-01T09:00:00.000Z",
          outAt: null,
        },
      ])[0].purpose,
    ).toBe("Meeting");
    expect(
      storeOrderRows([
        {
          studentId: "s1",
          itemId: "i1",
          qty: 2,
          amount: 900,
          source: "parent",
          status: "open",
        },
      ])[0].source,
    ).toBe("parent");
  });
});

describe("student strength variants", () => {
  it("keeps two category labels and a blank category as stored", () => {
    const rows = countBy(
      [
        { category: "SC" },
        { category: "ST" },
        { category: "SC" },
        { category: "" },
      ],
      ["category"],
    );
    expect(rows).toEqual([
      { category: "", count: 1 },
      { category: "SC", count: 2 },
      { category: "ST", count: 1 },
    ]);
  });

  it("counts completed years and leaves a missing date blank", () => {
    expect(completedYears("2016-11-28", "2026-11-27")).toBe("9");
    expect(completedYears("2016-11-27", "2026-11-27")).toBe("10");
    expect(completedYears("", "2026-11-27")).toBe("");
    expect(completedYears("2027-01-01", "2026-11-27")).toBe("");
  });
});

describe("staff attendance summary", () => {
  it("keeps two stored staff categories and a blank category", () => {
    const rows = staffAttendanceSummary(
      [
        { date: "2026-04-01", category: "Driver", status: "PRESENT" },
        { date: "2026-04-01", category: "Driver", status: "PRESENT" },
        { date: "2026-04-01", category: "Teacher", status: "ABSENT" },
        { date: "2026-04-01", category: "", status: "LEAVE" },
      ],
      ["category", "status"],
    );
    expect(rows).toEqual([
      { category: "", status: "LEAVE", count: 1 },
      { category: "Driver", status: "PRESENT", count: 2 },
      { category: "Teacher", status: "ABSENT", count: 1 },
    ]);
  });
});

describe("term report card", () => {
  const bands = [
    { letter: "A+", minPct: 90, maxPct: 100 },
    { letter: "B", minPct: 60, maxPct: 89.99 },
  ];
  const remarks = [{ minPct: 60, maxPct: 100, remark: "Good" }];

  it("keeps two stored grade letters and the subject names the campus saved", () => {
    const rows = reportCardRows(
      [
        {
          admissionNo: "12",
          name: "Ada",
          className: "V",
          section: "A",
          attendanceDays: 18,
          subjects: [
            { exam: "term 1", subject: "SC", maxMarks: 100, marks: 91, absent: false, grade: "" },
            { exam: "Unit Test", subject: "ST", maxMarks: 50, marks: 20, absent: false, grade: "B" },
            { exam: "term 1", subject: "Hindi", maxMarks: 100, marks: null, absent: true, grade: "" },
          ],
          coScholastic: [{ aspect: "Work Education", grade: "A+", remark: "Keeps the stored words" }],
        },
      ],
      bands,
      ["Term 1"],
      remarks,
    );
    expect(termLabel("term 1", ["Term 1"])).toBe("Term 1");
    expect(gradeLetter(50, bands)).toBe("");
    expect(rows.map((row) => [row.subject, row.term, row.grade, row.marks, row.remarks])).toEqual([
      ["Hindi", "Term 1", "", "", "Good"],
      ["SC", "Term 1", "A+", 91, "Good"],
      ["ST", "Unit Test", "B", 20, "Good"],
      ["Work Education", "", "A+", "", "Keeps the stored words"],
    ]);
    expect(rows[0]).toMatchObject({ line: "subject", attendanceDays: 18, class: "V", section: "A" });
    expect(rows[3]).toMatchObject({ line: "co-scholastic", maxMarks: "" });
  });
});

describe("UDISE enrolment", () => {
  const mapped = {
    gender: { Male: "1", Female: "2" },
    category: { SC: "1", ST: "2" },
    minority: {},
  };
  const students = [
    { className: "V", gender: "Male", category: "SC", minority: "" },
    { className: "V", gender: "Female", category: "ST", minority: "" },
    { className: "V", gender: "", category: "General", minority: "" },
  ];

  it("groups an empty campus as no rows and keeps two stored category labels", () => {
    expect(udiseEnrolmentRows([], mapped)).toEqual([]);
    expect(portalCode("SC", mapped.category)).toBe("1");
    expect(portalCode("ST", mapped.category)).toBe("2");
    expect(portalCode("sc", mapped.category)).toBe("1");
    expect(udiseEnrolmentRows(students, mapped)).toEqual([
      { class: "V", gender: "", category: "", count: 1 },
      { class: "V", gender: "1", category: "1", count: 1 },
      { class: "V", gender: "2", category: "2", count: 1 },
    ]);
    expect(udiseGaps(students[0]!, mapped)).toEqual([]);
    expect(udiseGaps(students[1]!, mapped)).toEqual([]);
    expect(udiseGaps(students[2]!, mapped)).toEqual([
      { field: "gender", stored: "" },
      { field: "category", stored: "General" },
    ]);
    const classTotal = udiseEnrolmentRows(students, mapped).reduce((sum, row) => sum + Number(row.count), 0);
    expect(classTotal).toBe(3);
  });

  it("prints stored labels when the campus has not saved portal codes", () => {
    const empty = { gender: {}, category: {}, minority: {} };
    expect(portalCode("SC", empty.category)).toBe("SC");
    expect(portalCode("ST", empty.category)).toBe("ST");
    expect(udiseEnrolmentRows(students, empty)).toEqual([
      { class: "V", gender: "", category: "General", count: 1 },
      { class: "V", gender: "Female", category: "ST", count: 1 },
      { class: "V", gender: "Male", category: "SC", count: 1 },
    ]);
    expect(udiseGaps(students[0]!, empty)).toEqual([]);
    expect(udiseGaps(students[2]!, empty)).toEqual([{ field: "gender", stored: "" }]);
    expect(udiseGaps({ gender: "Male", category: "SC", minority: "" }, mapped)).toEqual([]);
  });
});

describe("remaining modules", () => {
  it("returns no rows for an empty campus", () => {
    expect(libraryStockRows([])).toEqual([]);
    expect(payrollElementRows([], [])).toEqual([]);
    expect(storeCategoryRows([])).toEqual([]);
    expect(timetableRows([], "class")).toEqual([]);
    expect(daycareRows([])).toEqual([]);
    expect(hostelRoomRows([])).toEqual([]);
    expect(messageRows([])).toEqual([]);
  });

  it("keeps two stored category labels and does not rename them", () => {
    const orders = storeCategoryRows([
      { studentId: "s1", itemId: "i1", category: "Uniform", qty: 1, amount: 10, source: "staff", status: "open" },
      { studentId: "s2", itemId: "i2", category: "Books", qty: 2, amount: 20, source: "parent", status: "paid" },
      { studentId: "s3", itemId: "i3", category: "", qty: 1, amount: 0, source: "staff", status: "open" },
    ], "uniform");
    expect(orders.map((row) => row.category)).toEqual(["Uniform"]);
    expect(labelMatches("Books", "uniform")).toBe(false);
    expect(labelMatches("SC", "ST")).toBe(false);

    const stock = libraryStockRows([
      { title: "Atlas", author: "Ada", publisher: "North", qty: 3, weeded: 0, lost: 0, open: 1 },
      { title: "Poems", author: "", publisher: "South", qty: 2, weeded: 2, lost: 1, open: 0 },
    ]);
    expect(stock.map((row) => [row.title, row.status, row.author])).toEqual([
      ["Atlas", "stock", "Ada"],
      ["Poems", "lost", ""],
      ["Poems", "weeded", ""],
    ]);

    const elements = payrollElementRows(
      [{
        employeeId: "E1",
        name: "Ada",
        period: "2026-04",
        lines: [{ code: "PF", amount: "10" }, { code: "LOAN", amount: "4" }, { code: "BONUS", amount: "9" }],
        pf: "99",
        esi: "5",
        pt: "0",
        tds: "0",
      }],
      [
        { code: "PF", name: "Provident fund", kind: "DEDUCTION" },
        { code: "LOAN", name: "Loan", kind: "DEDUCTION" },
        { code: "ESI", name: "ESI", kind: "DEDUCTION" },
      ],
    );
    expect(elements.map((row) => [row.element, row.amount])).toEqual([
      ["Provident fund", "10"],
      ["Loan", "4"],
      ["ESI", "5"],
    ]);

    expect(timetableRows([
      { className: "VI", section: "A", weekday: 2, period: "P2", subject: "ST", staff: "Bea", room: "" },
      { className: "V", section: "A", weekday: 1, period: "P1", subject: "SC", staff: "Ada", room: "1" },
    ], "class").map((row) => [row.class, row.subject, row.weekday])).toEqual([
      ["V", "SC", "1"],
      ["VI", "ST", "2"],
    ]);
    expect(messageRows([
      { subject: "Trip", status: "sent", sentAt: "2026-04-01T00:00:00.000Z", recipients: 2 },
      { subject: "Draft", status: "queued", sentAt: "2026-04-02T00:00:00.000Z", recipients: 0 },
    ]).map((row) => row.status)).toEqual(["sent", "queued"]);
  });
});

describe("fee rollups", () => {
  it("sums two stored fee heads and a blank head without renaming them", () => {
    const rows = sumBy(
      [
        { head: "Lab Fee", balance: 10 },
        { head: "SC", balance: 1 },
        { head: "ST", balance: 2 },
        { head: "SC", balance: 4 },
        { head: "", balance: 3 },
      ],
      ["head"],
      ["balance"],
    );
    expect(rows).toEqual([
      { head: "", balance: 3, count: 1 },
      { head: "Lab Fee", balance: 10, count: 1 },
      { head: "SC", balance: 5, count: 2 },
      { head: "ST", balance: 2, count: 1 },
    ]);
  });

  it("labels the total on the first column that is not a sum", () => {
    expect(subtotalRow(
      [{ name: "A", amount: 1 }, { name: "B", amount: 2 }],
      ["name", "amount"],
    )).toEqual({ name: "Total", amount: 3 });
    expect(subtotalRow([{ amount: 1, count: 2 }], ["amount", "count"])).toEqual({
      amount: 1,
      count: 2,
    });
  });
});
