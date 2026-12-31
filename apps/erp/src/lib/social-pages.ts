import { randomUUID } from "crypto";
import { prisma } from "./db";
import { HttpError } from "./errors";
import type { AuthPrincipal } from "./permissions";
import { schoolWorldRole } from "./school-world-shape";

const KEY = "comms.socialPages";
const GRAPH = "https://graph.facebook.com/v21.0";
const LINKEDIN = "https://api.linkedin.com/rest";
const LINKEDIN_VERSION = "202611";
const MAX_PAGES = 8;

export type SocialPlatform = "facebook" | "instagram" | "linkedin";

export type SocialPage = {
  id: string;
  platform: SocialPlatform;
  name: string;
  pageId: string;
};

type StoredPage = SocialPage & { token: string };

export type ShareImage = { name: string; mime: string; buffer: Buffer };

export type ShareResult = {
  posted: string[];
  failed: { name: string; message: string }[];
};

export function canPostToSocial(principal: AuthPrincipal) {
  const role = schoolWorldRole(principal);
  return role === "school_admin" || role === "principal" || role === "super_admin";
}

export function parseSocialPageInput(input: {
  platform?: unknown;
  name?: unknown;
  pageId?: unknown;
  token?: unknown;
}): Omit<StoredPage, "id"> {
  const platform = String(input.platform || "").trim();
  if (platform !== "facebook" && platform !== "instagram" && platform !== "linkedin") {
    throw new HttpError(400, "validation_error", "Choose Facebook, Instagram, or LinkedIn.");
  }
  const name = String(input.name || "").trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 80) {
    throw new HttpError(400, "validation_error", "Give the page a name the staff will recognise.");
  }
  const pageMatch = String(input.pageId || "").trim().match(/^(?:urn:li:organization:)?([0-9]{5,32})$/i);
  const pageId = pageMatch?.[1] || "";
  if (!pageId) {
    throw new HttpError(
      400,
      "validation_error",
      platform === "linkedin"
        ? "The page id is the number in the LinkedIn Page address."
        : "The page id is the number Meta shows for that Page.",
    );
  }
  const token = String(input.token || "").trim();
  if (token.length < 20 || token.length > 2048 || /\s/.test(token)) {
    throw new HttpError(400, "validation_error", "Paste the access token. It is one long value with no spaces.");
  }
  return { platform, name, pageId, token };
}

function asStored(value: unknown): StoredPage[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const row = item as Partial<StoredPage>;
    if (row.platform !== "facebook" && row.platform !== "instagram" && row.platform !== "linkedin") return [];
    if (!row.id || !row.name || !row.pageId || !row.token) return [];
    return [{ id: String(row.id), platform: row.platform, name: String(row.name), pageId: String(row.pageId), token: String(row.token) }];
  });
}

async function readPages(campusId: string) {
  const row = await prisma.setting.findUnique({ where: { campusId_key: { campusId, key: KEY } } });
  return asStored(row?.value);
}

async function writePages(campusId: string, pages: StoredPage[]) {
  await prisma.setting.upsert({
    where: { campusId_key: { campusId, key: KEY } },
    update: { value: pages },
    create: { campusId, key: KEY, value: pages },
  });
}

export function toPublicPage(page: StoredPage): SocialPage {
  return { id: page.id, platform: page.platform, name: page.name, pageId: page.pageId };
}

export async function listSocialPages(campusId: string) {
  return (await readPages(campusId)).map(toPublicPage);
}

export async function addSocialPage(campusId: string, input: Parameters<typeof parseSocialPageInput>[0]) {
  const parsed = parseSocialPageInput(input);
  const pages = await readPages(campusId);
  if (pages.length >= MAX_PAGES) {
    throw new HttpError(400, "validation_error", "This school already has 8 linked pages. Remove one before adding another.");
  }
  if (pages.some((page) => page.platform === parsed.platform && page.pageId === parsed.pageId)) {
    throw new HttpError(409, "conflict", "That page is already linked.");
  }
  const page: StoredPage = { id: randomUUID(), ...parsed };
  await writePages(campusId, [...pages, page]);
  return toPublicPage(page);
}

export async function removeSocialPage(campusId: string, id: string) {
  const pages = await readPages(campusId);
  const next = pages.filter((page) => page.id !== id);
  if (next.length === pages.length) throw new HttpError(404, "not_found", "That page is not linked.");
  await writePages(campusId, next);
}

export function imageAttachments(files: ShareImage[]) {
  return files.filter((file) => file.mime.startsWith("image/") && file.buffer.length > 0);
}

export function socialSummary(result: ShareResult | null) {
  if (!result) return "";
  const bits: string[] = [];
  if (result.posted.length) bits.push(`Posted to ${result.posted.join(", ")}.`);
  for (const row of result.failed) bits.push(`${row.name}: ${row.message}`);
  return bits.join(" ");
}

type GraphBody = {
  id?: string;
  error?: { message?: string };
  images?: { source?: string }[];
  status_code?: string;
};

function withoutToken(message: string, token: string) {
  const cleaned = token ? message.split(token).join("") : message;
  return cleaned.replace(/\s+/g, " ").trim();
}

function graphMessage(body: GraphBody, status: number, fallback: string, token: string) {
  return withoutToken(body.error?.message || fallback.replace("{status}", String(status)), token) || fallback.replace("{status}", String(status));
}

function publicImageUrl(body: GraphBody, token: string) {
  for (const image of body.images || []) {
    const source = String(image?.source || "");
    if (!source.startsWith("https://") || (token && source.includes(token))) continue;
    try {
      const url = new URL(source);
      url.searchParams.delete("access_token");
      return url.toString();
    } catch {
      continue;
    }
  }
  return "";
}

async function readGraph(response: Response) {
  return (await response.json().catch(() => ({}))) as GraphBody;
}

async function facebookPhotoAddress(
  fetchImpl: typeof fetch,
  photoId: string,
  token: string,
  created: GraphBody,
) {
  const direct = publicImageUrl(created, token);
  if (direct || !photoId) return direct;
  try {
    const response = await fetchImpl(
      `${GRAPH}/${encodeURIComponent(photoId)}?fields=images&access_token=${encodeURIComponent(token)}`,
      { signal: AbortSignal.timeout(20000) },
    );
    if (!response.ok) return "";
    return publicImageUrl(await readGraph(response), token);
  } catch {
    return "";
  }
}

async function graphPost(fetchImpl: typeof fetch, path: string, token: string, fields: Record<string, string>) {
  const response = await fetchImpl(`${GRAPH}/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ ...fields, access_token: token }),
    signal: AbortSignal.timeout(20000),
  });
  return { ok: response.ok, status: response.status, body: await readGraph(response) };
}

async function instagramReady(fetchImpl: typeof fetch, creationId: string, token: string, created: GraphBody) {
  let status = created.status_code || "";
  for (let attempt = 0; attempt < 2 && status !== "FINISHED" && status !== "ERROR"; attempt += 1) {
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 1500));
    try {
      const response = await fetchImpl(
        `${GRAPH}/${encodeURIComponent(creationId)}?fields=status_code&access_token=${encodeURIComponent(token)}`,
        { signal: AbortSignal.timeout(20000) },
      );
      const body = await readGraph(response);
      if (!response.ok) return { ok: false, message: graphMessage(body, response.status, "Instagram could not prepare the photo.", token) };
      status = body.status_code || "";
    } catch {
      return { ok: false, message: "Instagram could not be reached." };
    }
  }
  if (status === "FINISHED") return { ok: true, message: "" };
  if (status === "ERROR") return { ok: false, message: "Instagram could not prepare the photo." };
  return { ok: false, message: "Instagram is still preparing the photo. It was posted to Facebook." };
}

type LinkedInBody = { message?: string; error?: { message?: string }; value?: { uploadUrl?: string; image?: string } };

function linkedInMessage(body: LinkedInBody, status: number, token: string) {
  const raw = body.message || body.error?.message || `LinkedIn refused the photo (${status}).`;
  return withoutToken(String(raw), token) || `LinkedIn refused the photo (${status}).`;
}

function linkedInUploadUrl(value: string) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    const allowed = host === "linkedin.com" || host.endsWith(".linkedin.com") || host === "licdn.com" || host.endsWith(".licdn.com");
    if (url.protocol === "https:" && allowed) return url.toString();
  } catch {
    return "";
  }
  return "";
}

function linkedInHeaders(token: string) {
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
    "LinkedIn-Version": LINKEDIN_VERSION,
    "X-Restli-Protocol-Version": "2.0.0",
  };
}

async function publishLinkedIn(fetchImpl: typeof fetch, page: StoredPage, caption: string, photos: ShareImage[]) {
  const urns: string[] = [];
  try {
    for (const photo of photos) {
      const ready = await fetchImpl(`${LINKEDIN}/images?action=initializeUpload`, {
        method: "POST",
        headers: linkedInHeaders(page.token),
        body: JSON.stringify({ initializeUploadRequest: { owner: `urn:li:organization:${page.pageId}` } }),
        signal: AbortSignal.timeout(20000),
      });
      const readyBody = (await ready.json().catch(() => ({}))) as LinkedInBody;
      const uploadUrl = linkedInUploadUrl(String(readyBody.value?.uploadUrl || ""));
      const imageUrn = String(readyBody.value?.image || "");
      if (!ready.ok) return { ok: false, message: linkedInMessage(readyBody, ready.status, page.token) };
      if (!uploadUrl || !imageUrn.startsWith("urn:li:image:")) {
        return { ok: false, message: "LinkedIn did not return a place to upload the photo." };
      }
      const uploaded = await fetchImpl(uploadUrl, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${page.token}`,
          "Content-Type": photo.mime.startsWith("image/") ? photo.mime : "application/octet-stream",
        },
        body: new Uint8Array(photo.buffer),
        redirect: "error",
        signal: AbortSignal.timeout(20000),
      });
      if (!uploaded.ok) {
        const uploadBody = (await uploaded.json().catch(() => ({}))) as LinkedInBody;
        return { ok: false, message: linkedInMessage(uploadBody, uploaded.status, page.token) };
      }
      urns.push(imageUrn);
    }
    const content = urns.length === 1
      ? { media: { id: urns[0] } }
      : { multiImage: { images: urns.map((id) => ({ id, altText: caption.slice(0, 300) || "School photo" })) } };
    const posted = await fetchImpl(`${LINKEDIN}/posts`, {
      method: "POST",
      headers: linkedInHeaders(page.token),
      body: JSON.stringify({
        author: `urn:li:organization:${page.pageId}`,
        commentary: caption || "School photo",
        visibility: "PUBLIC",
        distribution: { feedDistribution: "MAIN_FEED", targetEntities: [], thirdPartyDistributionChannels: [] },
        content,
        lifecycleState: "PUBLISHED",
        isReshareDisabledByAuthor: false,
      }),
      signal: AbortSignal.timeout(20000),
    });
    if (!posted.ok) {
      const postedBody = (await posted.json().catch(() => ({}))) as LinkedInBody;
      return { ok: false, message: linkedInMessage(postedBody, posted.status, page.token) };
    }
    return { ok: true, message: "" };
  } catch {
    return { ok: false, message: "LinkedIn could not be reached." };
  }
}

export async function shareStoredPages(
  pages: StoredPage[],
  caption: string,
  images: ShareImage[],
  fetchImpl: typeof fetch = fetch,
): Promise<ShareResult> {
  const photos = imageAttachments(images);
  const result: ShareResult = { posted: [], failed: [] };
  if (!photos.length || !pages.length) return result;
  const text = caption.trim().slice(0, 2000);
  const facebookPages = pages.filter((page) => page.platform === "facebook");
  const linkedinPages = pages.filter((page) => page.platform === "linkedin");
  const instagramPages = pages.filter((page) => page.platform === "instagram");
  const publicUrls: string[] = [];

  for (const page of facebookPages) {
    let posted = false;
    let message = "Facebook did not accept the photo.";
    for (let index = 0; index < photos.length; index += 1) {
      const photo = photos[index];
      try {
        const form = new FormData();
        form.set("caption", text);
        form.set("published", "true");
        form.set("access_token", page.token);
        form.set(
          "source",
          new Blob([new Uint8Array(photo.buffer)], { type: photo.mime }),
          photo.name || "photo.jpg",
        );
        const response = await fetchImpl(`${GRAPH}/${encodeURIComponent(page.pageId)}/photos`, {
          method: "POST",
          body: form,
          signal: AbortSignal.timeout(20000),
        });
        const body = await readGraph(response);
        if (!response.ok) {
          message = graphMessage(body, response.status, "Facebook refused the photo ({status}).", page.token);
          posted = false;
          break;
        }
        posted = true;
        if (!publicUrls[index]) {
          publicUrls[index] = await facebookPhotoAddress(fetchImpl, String(body.id || ""), page.token, body);
        }
      } catch {
        message = "Facebook could not be reached.";
        posted = false;
        break;
      }
    }
    if (posted) result.posted.push(page.name);
    else result.failed.push({ name: page.name, message });
  }

  for (const page of linkedinPages) {
    const outcome = await publishLinkedIn(fetchImpl, page, text, photos);
    if (outcome.ok) result.posted.push(page.name);
    else result.failed.push({ name: page.name, message: outcome.message });
  }

  const addresses = publicUrls.filter(Boolean);
  for (const page of instagramPages) {
    if (!facebookPages.length) {
      result.failed.push({
        name: page.name,
        message: "Link a Facebook Page as well. Instagram uses the public address of the photo after Facebook publishes it.",
      });
      continue;
    }
    if (!addresses.length) {
      result.failed.push({
        name: page.name,
        message: "The Facebook photo did not return a public address, so it was not sent to Instagram.",
      });
      continue;
    }
    let posted = false;
    let message = "Instagram did not accept the photo.";
    for (const imageUrl of addresses) {
      try {
        const created = await graphPost(fetchImpl, `${encodeURIComponent(page.pageId)}/media`, page.token, {
          image_url: imageUrl,
          caption: text,
        });
        const creationId = String(created.body.id || "");
        if (!created.ok || !creationId) {
          message = graphMessage(created.body, created.status, "Instagram refused the photo ({status}).", page.token);
          posted = false;
          break;
        }
        const ready = await instagramReady(fetchImpl, creationId, page.token, created.body);
        if (!ready.ok) {
          message = ready.message;
          posted = false;
          break;
        }
        const published = await graphPost(fetchImpl, `${encodeURIComponent(page.pageId)}/media_publish`, page.token, {
          creation_id: creationId,
        });
        if (!published.ok) {
          message = graphMessage(published.body, published.status, "Instagram refused the photo ({status}).", page.token);
          posted = false;
          break;
        }
        posted = true;
      } catch {
        message = "Instagram could not be reached.";
        posted = false;
        break;
      }
    }
    if (posted) result.posted.push(page.name);
    else result.failed.push({ name: page.name, message });
  }
  return result;
}

export async function shareCampusImages(campusId: string, caption: string, images: ShareImage[]) {
  return shareStoredPages(await readPages(campusId), caption, images);
}
