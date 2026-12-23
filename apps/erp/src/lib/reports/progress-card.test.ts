import { describe, expect, it } from "vitest";
import { EMPTY_BOARD_PROFILE } from "./definitions";
import {
  applyInstituteBoard,
  coerceInstituteBoard,
  requireInstituteBoard,
} from "./institute-board";
import { buildProgressCards, type ProgressCardInput } from "./progress-card";

/**
 * Unit tests for institute-board.ts and progress-card.ts.
 * No earlier test file covers board-specific progress cards.
 * definitions.test.ts only checks the empty report profile.
 * User request: cards follow CBSE, ICSE, and Madhya Pradesh board guidelines,
 * with school name, logo, subjects, and marks coming from saved data.
 */

const bands = [
  { letter: "A", minPct: 60, maxPct: 100 },
  { letter: "B", minPct: 33, maxPct: 59.99 },
];

function board(code: "cbse" | "icse" | "mpbse" | "state", boardName = "") {
  return requireInstituteBoard({ board: code, boardName, affiliationNo: "AFF-1" });
}

function input(patch: Partial<ProgressCardInput> = {}): ProgressCardInput {
  return {
    schoolName: "River School",
    address: "Bhopal",
    logoDataUrl: "data:image/png;base64,abc",
    board: board("cbse"),
    sessionName: "2025-26",
    className: "Class 10",
    students: [
      {
        id: "stu-1",
        admissionNo: "A-1",
        name: "Asha Rao",
        className: "Class 10",
        section: "A",
        roll: "4",
        dob: "2010-04-02",
      },
    ],
    mappings: [
      { subjectId: "eng", subjectName: "English", optional: false, extraCurricular: false, group: "" },
      { subjectId: "opt", subjectName: "Painting", optional: true, extraCurricular: false, group: "" },
    ],
    optionalSubjectIds: [],
    marks: [],
    grades: bands,
    coScholastic: [],
    attendance: [],
    ...patch,
  };
}

describe("institute board", () => {
  it("does not treat an empty board as CBSE", () => {
    expect(coerceInstituteBoard({})).toBeNull();
    expect(() => requireInstituteBoard({})).toThrow();
  });

  it("uses the official name for CBSE and requires a state board name", () => {
    expect(requireInstituteBoard({ board: "cbse", boardName: "nickname" }).boardName).toBe(
      "Central Board of Secondary Education",
    );
    expect(() => requireInstituteBoard({ board: "state" })).toThrow();
    expect(requireInstituteBoard({ board: "state", boardName: "Rajasthan Board of Secondary Education" }).boardName).toBe(
      "Rajasthan Board of Secondary Education",
    );
  });

  it("keeps the principal and portal maps when the board is saved", () => {
    const next = applyInstituteBoard(
      { logoDataUrl: "data:image/png;base64,abc" },
      { ...EMPTY_BOARD_PROFILE, principalName: "Meera", maps: { ...EMPTY_BOARD_PROFILE.maps, gender: { Girl: "F" } } },
      requireInstituteBoard({ board: "mpbse", affiliationNo: "MP-9" }),
    );
    expect(next.config.logoDataUrl).toBe("data:image/png;base64,abc");
    expect(next.config.board).toBe("mpbse");
    expect(next.profile.principalName).toBe("Meera");
    expect(next.profile.maps.gender.Girl).toBe("F");
    expect(next.profile.boardName).toBe("Madhya Pradesh Board of Secondary Education");
    expect(next.profile.affiliationNo).toBe("MP-9");
  });
});

describe("progress cards", () => {
  it("prints the saved school, leaves an unselected optional subject off, and keeps a compulsory blank", () => {
    const doc = buildProgressCards(input());
    const card = doc.cards[0];
    expect(doc.schoolName).toBe("River School");
    expect(doc.logoDataUrl).toContain("data:image/png");
    expect(doc.boardName).toBe("Central Board of Secondary Education");
    expect(card?.subjects.map((row) => row.name)).toEqual(["English"]);
    expect(card?.subjects[0]?.status).toBe("Incomplete");
    expect(card?.subjects[0]?.grade).toBe("");
    expect(doc.notes.join(" ")).toContain("positional grades");
  });

  it("adds an optional subject that was selected and an unmapped subject that has marks", () => {
    const doc = buildProgressCards(
      input({
        optionalSubjectIds: [{ studentId: "stu-1", subjectId: "opt" }],
        marks: [
          { studentKey: "A-1", subjectId: "opt", subjectName: "Painting", examTitle: "Term 1", term: "", maxMarks: 100, passMarks: null, marks: 40, absent: false, source: "performance" },
          { studentKey: "stu-1", subjectId: "sci", subjectName: "Science", examTitle: "Term 1", term: "", maxMarks: 100, passMarks: null, marks: 50, absent: false, source: "exam" },
        ],
      }),
    );
    expect(doc.cards[0]?.subjects.map((row) => row.name)).toEqual(["English", "Painting", "Science"]);
    expect(doc.cards[0]?.subjects[2]?.section).toBe("Other recorded subjects");
  });

  it("prefers the exam mark when the same subject and assessment were also saved on the performance screen", () => {
    const subject = buildProgressCards(
      input({
        marks: [
          { studentKey: "stu-1", subjectId: "eng", subjectName: "English", examTitle: "Term 1", term: "", maxMarks: 100, passMarks: 33, marks: 20, absent: false, source: "performance" },
          { studentKey: "stu-1", subjectId: "eng", subjectName: "English", examTitle: "Term 1", term: "", maxMarks: 100, passMarks: 33, marks: 80, absent: false, source: "exam" },
        ],
      }),
    ).cards[0]?.subjects[0];
    expect(subject?.marks).toBe(80);
    expect(subject?.status).toBe("Pass");
    expect(subject?.grade).toBe("A");
  });

  it("checks CBSE at 33 percent of the stored total and does not split one total", () => {
    const failed = buildProgressCards(
      input({
        marks: [
          { studentKey: "stu-1", subjectId: "eng", subjectName: "English", examTitle: "Annual", term: "", maxMarks: 100, passMarks: null, marks: 32, absent: false, source: "exam" },
        ],
      }),
    ).cards[0]?.subjects[0];
    expect(failed?.status).toBe("Needs support");
    expect(failed?.components).toHaveLength(1);
    expect(failed?.note).toContain("33%");
  });

  it("leaves Class 1 without the Class 10 grade scale", () => {
    const doc = buildProgressCards(
      input({
        className: "Class 1",
        marks: [
          { studentKey: "stu-1", subjectId: "eng", subjectName: "English", examTitle: "Term", term: "", maxMarks: 100, passMarks: null, marks: 95, absent: false, source: "exam" },
        ],
      }),
    );
    expect(doc.cards[0]?.subjects[0]?.grade).toBe("");
    expect(doc.notes.some((note) => note.includes("Classes 1–5"))).toBe(true);
  });

  it("uses saved pass marks for a state board and does not guess 33 percent", () => {
    const missing = buildProgressCards(
      input({
        board: board("state", "Rajasthan Board of Secondary Education"),
        marks: [
          { studentKey: "stu-1", subjectId: "eng", subjectName: "English", examTitle: "Final", term: "", maxMarks: 100, passMarks: null, marks: 90, absent: false, source: "exam" },
        ],
      }),
    ).cards[0]?.subjects[0];
    expect(missing?.status).toBe("Not checked");
    const failed = buildProgressCards(
      input({
        board: board("state", "Rajasthan Board of Secondary Education"),
        marks: [
          { studentKey: "stu-1", subjectId: "eng", subjectName: "English", examTitle: "Final", term: "", maxMarks: 100, passMarks: 40, marks: 39, absent: false, source: "exam" },
        ],
      }),
    ).cards[0]?.subjects[0];
    expect(failed?.status).toBe("Needs support");
  });

  it("prints an MPBSE division only when every compulsory subject has marks", () => {
    const held = buildProgressCards(
      input({
        board: board("mpbse"),
        mappings: [
          { subjectId: "eng", subjectName: "English", optional: false, extraCurricular: false, group: "" },
          { subjectId: "hin", subjectName: "Hindi", optional: false, extraCurricular: false, group: "" },
        ],
        marks: [
          { studentKey: "stu-1", subjectId: "eng", subjectName: "English", examTitle: "Theory", term: "", maxMarks: 100, passMarks: 33, marks: 80, absent: false, source: "exam" },
        ],
      }),
    );
    expect(held.boardNameHi).toContain("माध्यमिक");
    expect(held.cards[0]?.division).toBe("");
    expect(held.cards[0]?.divisionNote).toContain("not printed");
    const ready = buildProgressCards(
      input({
        board: board("mpbse"),
        mappings: [
          { subjectId: "eng", subjectName: "English", optional: false, extraCurricular: false, group: "" },
          { subjectId: "hin", subjectName: "Hindi", optional: false, extraCurricular: false, group: "" },
        ],
        marks: [
          { studentKey: "stu-1", subjectId: "eng", subjectName: "English", examTitle: "Theory", term: "", maxMarks: 80, passMarks: 33, marks: 70, absent: false, source: "exam" },
          { studentKey: "stu-1", subjectId: "eng", subjectName: "English", examTitle: "Practical", term: "", maxMarks: 20, passMarks: 8, marks: 5, absent: false, source: "exam" },
          { studentKey: "stu-1", subjectId: "hin", subjectName: "Hindi", examTitle: "Theory", term: "", maxMarks: 100, passMarks: 33, marks: 70, absent: false, source: "exam" },
        ],
      }),
    ).cards[0];
    expect(ready?.subjects[0]?.status).toBe("Needs support");
    expect(ready?.subjects[0]?.note).toContain("Practical");
    expect(ready?.division).toBe("First division");
  });

  it("groups an ICSE card by the stored subject group and does not invent SUPW", () => {
    const doc = buildProgressCards(
      input({
        board: board("icse"),
        className: "Class 10",
        mappings: [
          { subjectId: "eng", subjectName: "English", optional: false, extraCurricular: false, group: "Group I" },
        ],
        marks: [
          { studentKey: "stu-1", subjectId: "eng", subjectName: "English", examTitle: "Written", term: "", maxMarks: 80, passMarks: null, marks: 40, absent: false, source: "exam" },
          { studentKey: "stu-1", subjectId: "eng", subjectName: "English", examTitle: "Internal", term: "", maxMarks: 20, passMarks: null, marks: 10, absent: false, source: "exam" },
        ],
      }),
    );
    expect(doc.cards[0]?.subjects[0]?.section).toBe("Group I");
    expect(doc.cards[0]?.subjects[0]?.marks).toBe(50);
    expect(JSON.stringify(doc.cards)).not.toContain("SUPW");
    expect(doc.notes.some((note) => note.includes("SUPW"))).toBe(true);
    expect(doc.disclaimer).toContain("Not a board-issued");
  });

  it("omits attendance when none was recorded and keeps a recorded zero", () => {
    expect(buildProgressCards(input()).cards[0]?.attendance).toBeNull();
    expect(buildProgressCards(input({ attendance: [{ studentId: "stu-1", presentDays: 0 }] })).cards[0]?.attendance).toEqual({ presentDays: 0 });
  });
});
