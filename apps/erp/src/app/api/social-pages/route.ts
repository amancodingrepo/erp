import { HttpError } from "@/lib/errors";
import { created, fail, ok, readJson } from "@/lib/http";
import { requireSchoolAdmin } from "@/lib/school-world-bridge";
import { addSocialPage, listSocialPages, removeSocialPage } from "@/lib/social-pages";

export async function GET(request: Request) {
  try {
    const user = await requireSchoolAdmin(request);
    return ok({ pages: await listSocialPages(user.campusId) });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireSchoolAdmin(request);
    const body = await readJson<{ platform?: unknown; name?: unknown; pageId?: unknown; token?: unknown }>(request);
    return created({ page: await addSocialPage(user.campusId, body) });
  } catch (error) {
    return fail(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await requireSchoolAdmin(request);
    const id = new URL(request.url).searchParams.get("id")?.trim() || "";
    if (!id) throw new HttpError(400, "validation_error", "Choose the page to remove.");
    await removeSocialPage(user.campusId, id);
    return ok({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
