import { created, fail, ok, readJson } from "@/lib/http";
import { listMessages, postMessage, requireCampusUser, requireStaff } from "@/lib/school-world-bridge";
import { canPostToSocial, shareCampusImages, socialSummary, type ShareImage } from "@/lib/social-pages";

function messageImages(body: Record<string, unknown>): ShareImage[] {
  const attachments = Array.isArray(body.attachments) ? body.attachments : [];
  return attachments.flatMap((file) => {
    if (!file || typeof file !== "object") return [];
    const item = file as { name?: unknown; dataUrl?: unknown };
    const match = String(item.dataUrl || "").match(/^data:([^;,]+);base64,([A-Za-z0-9+/=\s]+)$/);
    if (!match) return [];
    return [{
      name: String(item.name || "photo").slice(0, 180),
      mime: match[1],
      buffer: Buffer.from(match[2].replace(/\s/g, ""), "base64"),
    }];
  });
}

export async function GET(request: Request) {
  try {
    // Everyone reads their own inbox and sent messages; only staff may post to the school.
    const user = await requireCampusUser(request);
    const folder = new URL(request.url).searchParams.get("folder") || "inbox";
    return ok({ folder, messages: await listMessages(user.campusId, user.id, folder) });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireStaff(request);
    const body = await readJson<Record<string, unknown>>(request);
    const result = await postMessage(user.campusId, user.id, body);
    let socialNote = "";
    if (body.shareToSocial === true && canPostToSocial(user) && !body.scheduleAt) {
      try {
        socialNote = socialSummary(await shareCampusImages(user.campusId, String(body.body || ""), messageImages(body)));
      } catch {
        socialNote = "The message is saved. The social pages could not be reached.";
      }
    } else if (body.shareToSocial === true && body.scheduleAt) {
      socialNote = "A scheduled message stays in the school until that time. Social pages are posted when you send now.";
    }
    return created({ ...result, socialNote, message: [result.message, socialNote].filter(Boolean).join(" ") });
  } catch (error) {
    return fail(error);
  }
}
