import { fail, ok, readJson } from "@/lib/http";
import { assertStaff, principalFromRequest, requireApiPermission } from "@/lib/principal";
import { readReportSettings, reportBanner, saveReportSettings } from "@/lib/reports";

export async function GET(request: Request) {
  try {
    const user = await principalFromRequest(request);
    assertStaff(user);
    const [settings, banner] = await Promise.all([
      readReportSettings(user.campusId),
      reportBanner(user.campusId),
    ]);
    return ok({
      data: settings.definitions,
      definitions: settings.definitions,
      boardProfile: settings.boardProfile,
      banner,
    });
  } catch (error) {
    return fail(error);
  }
}

export async function PUT(request: Request) {
  try {
    const user = await requireApiPermission(request, "settings", "campus", "edit");
    assertStaff(user);
    return ok(await saveReportSettings(user.campusId, await readJson(request)));
  } catch (error) {
    return fail(error);
  }
}
