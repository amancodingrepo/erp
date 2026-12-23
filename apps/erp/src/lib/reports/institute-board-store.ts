import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { validationError } from "@/lib/errors";
import { SCHOOL_CONFIG_KEY } from "@/lib/school-branding";
import { REPORT_BOARD_PROFILE_KEY } from "./definitions";
import {
  applyInstituteBoard,
  profileOrEmpty,
  readInstituteBoard,
  requireInstituteBoard,
  type InstituteBoard,
} from "./institute-board";

async function stored(campusId: string) {
  const rows = await prisma.setting.findMany({
    where: { campusId, key: { in: [SCHOOL_CONFIG_KEY, REPORT_BOARD_PROFILE_KEY] } },
  });
  const configRow = rows.find((row) => row.key === SCHOOL_CONFIG_KEY)?.value;
  const profileRow = rows.find((row) => row.key === REPORT_BOARD_PROFILE_KEY)?.value;
  const config =
    configRow && typeof configRow === "object" && !Array.isArray(configRow)
      ? (configRow as Record<string, unknown>)
      : {};
  return { config, profile: profileOrEmpty(profileRow), board: readInstituteBoard(config, profileRow) };
}

export async function writeInstituteBoard(campusId: string, board: InstituteBoard) {
  const current = await stored(campusId);
  const next = applyInstituteBoard(current.config, current.profile, board);
  await prisma.setting.upsert({
    where: { campusId_key: { campusId, key: SCHOOL_CONFIG_KEY } },
    update: { value: next.config as Prisma.InputJsonValue },
    create: { campusId, key: SCHOOL_CONFIG_KEY, value: next.config as Prisma.InputJsonValue },
  });
  await prisma.setting.upsert({
    where: { campusId_key: { campusId, key: REPORT_BOARD_PROFILE_KEY } },
    update: { value: next.profile as unknown as Prisma.InputJsonValue },
    create: {
      campusId,
      key: REPORT_BOARD_PROFILE_KEY,
      value: next.profile as unknown as Prisma.InputJsonValue,
    },
  });
  return board;
}

export async function readCampusInstituteBoard(campusId: string) {
  return (await stored(campusId)).board;
}

/** Saves a board chosen in General settings. Named boards keep their official name. */
export async function saveInstituteBoardPatch(
  campusId: string,
  patch: { board?: string; boardName?: string; affiliationNo?: string },
) {
  const current = await stored(campusId);
  if (patch.board) {
    return writeInstituteBoard(
      campusId,
      requireInstituteBoard({
        board: patch.board,
        boardName: patch.boardName,
        affiliationNo: patch.affiliationNo ?? current.board?.affiliationNo ?? "",
      }),
    );
  }
  if (!current.board) {
    if (patch.affiliationNo !== undefined || patch.boardName !== undefined) {
      throw validationError({ board: "required" });
    }
    return null;
  }
  const next: InstituteBoard = {
    ...current.board,
    ...(patch.affiliationNo !== undefined
      ? { affiliationNo: String(patch.affiliationNo).replace(/[\u0000-\u001f]/g, "").trim().slice(0, 60) }
      : {}),
  };
  if (patch.boardName !== undefined && current.board.code === "state") {
    const name = String(patch.boardName).trim();
    if (!name) throw validationError({ boardName: "required" });
    next.boardName = name.slice(0, 160);
  }
  return writeInstituteBoard(campusId, requireInstituteBoard(next));
}
