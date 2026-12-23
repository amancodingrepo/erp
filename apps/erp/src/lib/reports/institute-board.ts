import { validationError } from "@/lib/errors";
import {
  EMPTY_BOARD_PROFILE,
  parseBoardProfile,
  type BoardProfile,
} from "./definitions";

/** Stored on school-world-config and mirrored into reports.boardProfile. Never defaults to CBSE. */
export const INSTITUTE_BOARD_CODES = ["cbse", "icse", "mpbse", "state"] as const;

export type InstituteBoardCode = (typeof INSTITUTE_BOARD_CODES)[number];

export type InstituteBoard = {
  code: InstituteBoardCode;
  boardName: string;
  affiliationNo: string;
};

const OFFICIAL_NAME: Record<Exclude<InstituteBoardCode, "state">, string> = {
  cbse: "Central Board of Secondary Education",
  icse: "Council for the Indian School Certificate Examinations",
  mpbse: "Madhya Pradesh Board of Secondary Education",
};

export const MPBSE_NAME_HI = "माध्यमिक शिक्षा मंडल, मध्य प्रदेश";

function clean(value: unknown, max: number) {
  return String(value ?? "")
    .replace(/[\u0000-\u001f]/g, "")
    .trim()
    .slice(0, max);
}

export function isInstituteBoardCode(value: string): value is InstituteBoardCode {
  return (INSTITUTE_BOARD_CODES as readonly string[]).includes(value);
}

/**
 * Reads a board the school already saved. An empty or unknown value is null.
 * It is not treated as CBSE.
 */
export function coerceInstituteBoard(input: {
  board?: unknown;
  boardName?: unknown;
  affiliationNo?: unknown;
}): InstituteBoard | null {
  const code = clean(input.board, 20).toLowerCase();
  if (!isInstituteBoardCode(code)) return null;
  const typed = clean(input.boardName, 160);
  const boardName = code === "state" ? typed : OFFICIAL_NAME[code];
  if (!boardName) return null;
  return { code, boardName, affiliationNo: clean(input.affiliationNo, 60) };
}

/** Rejects a missing board, an unknown code, and a state board with no name. */
export function requireInstituteBoard(input: {
  board?: unknown;
  boardName?: unknown;
  affiliationNo?: unknown;
}): InstituteBoard {
  const code = clean(input.board, 20).toLowerCase();
  if (!code) throw validationError({ board: "required" });
  if (!isInstituteBoardCode(code)) throw validationError({ board: "cbse, icse, mpbse, or state" });
  const board = coerceInstituteBoard(input);
  if (!board) throw validationError({ boardName: "required" });
  return board;
}

export function readInstituteBoard(config: unknown, profile: unknown): InstituteBoard | null {
  const cfg =
    config && typeof config === "object" && !Array.isArray(config)
      ? (config as Record<string, unknown>)
      : {};
  const fromConfig = coerceInstituteBoard({
    board: cfg.board,
    boardName: cfg.boardName,
    affiliationNo: cfg.affiliationNo,
  });
  if (fromConfig) return fromConfig;
  if (!profile || typeof profile !== "object" || Array.isArray(profile)) return null;
  const row = profile as Record<string, unknown>;
  return coerceInstituteBoard({
    board: row.code,
    boardName: row.boardName,
    affiliationNo: row.affiliationNo,
  });
}

/** Copies the board onto the school config and the report profile without clearing the principal or portal maps. */
export function applyInstituteBoard(
  config: Record<string, unknown>,
  profile: BoardProfile,
  board: InstituteBoard,
): { config: Record<string, unknown>; profile: BoardProfile } {
  return {
    config: {
      ...config,
      board: board.code,
      boardName: board.boardName,
      affiliationNo: board.affiliationNo,
    },
    profile: {
      ...profile,
      code: board.code,
      boards: [board.code],
      boardName: board.boardName,
      affiliationNo: board.affiliationNo,
    },
  };
}

export function profileOrEmpty(value: unknown): BoardProfile {
  if (!value || typeof value !== "object" || Array.isArray(value)) return EMPTY_BOARD_PROFILE;
  try {
    return parseBoardProfile(value);
  } catch {
    return EMPTY_BOARD_PROFILE;
  }
}
