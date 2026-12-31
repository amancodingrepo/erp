import { describe, expect, it } from "vitest";
import { HttpError } from "./errors";
import { imageAttachments, parseSocialPageInput, shareStoredPages, socialSummary } from "./social-pages";

const token = "EAA" + "a".repeat(40);

describe("social pages", () => {
  it("accepts a Facebook page and rejects a short token", () => {
    const page = parseSocialPageInput({
      platform: "facebook",
      name: "Green Valley School",
      pageId: "1234567890",
      token,
    });
    expect(page).toMatchObject({ platform: "facebook", name: "Green Valley School", pageId: "1234567890" });
    expect(parseSocialPageInput({
      platform: "linkedin",
      name: "School LinkedIn",
      pageId: "urn:li:organization:5583111",
      token,
    })).toMatchObject({ platform: "linkedin", pageId: "5583111" });
    expect(() => parseSocialPageInput({ platform: "facebook", name: "A", pageId: "12", token: "short" })).toThrow(HttpError);
  });

  it("posts each photo and the caption to a Facebook page", async () => {
    const seen: { url: string; caption: string; fileName: string }[] = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      if (!(init.body instanceof FormData)) {
        return new Response(JSON.stringify({ images: [{ source: "https://cdn.example/poster.jpg" }] }), { status: 200 });
      }
      const form = init.body;
      seen.push({
        url: String(url),
        caption: String(form.get("caption")),
        fileName: (form.get("source") as File).name,
      });
      expect(form.get("access_token")).toBe(token);
      return new Response(JSON.stringify({ id: "photo" }), { status: 200 });
    }) as typeof fetch;
    const result = await shareStoredPages(
      [{ id: "1", platform: "facebook", name: "School Page", pageId: "99887766", token }],
      "Sports day is on Friday",
      [{ name: "poster.png", mime: "image/png", buffer: Buffer.from("png") }],
      fetchImpl,
    );
    expect(seen).toEqual([
      {
        url: "https://graph.facebook.com/v21.0/99887766/photos",
        caption: "Sports day is on Friday",
        fileName: "poster.png",
      },
    ]);
    expect(result.posted).toEqual(["School Page"]);
    expect(socialSummary(result)).toBe("Posted to School Page.");
  });

  it("keeps the school post when Instagram cannot take a private photo", async () => {
    let called = false;
    const fetchImpl = (() => {
      called = true;
      return Promise.resolve(new Response("{}", { status: 200 }));
    }) as typeof fetch;
    const result = await shareStoredPages(
      [{ id: "2", platform: "instagram", name: "School Instagram", pageId: "11223344", token }],
      "Caption",
      imageAttachments([{ name: "a.jpg", mime: "image/jpeg", buffer: Buffer.from("jpg") }, { name: "notes.pdf", mime: "application/pdf", buffer: Buffer.from("pdf") }]),
      fetchImpl,
    );
    expect(called).toBe(false);
    expect(result.posted).toEqual([]);
    expect(result.failed[0]?.name).toBe("School Instagram");
    expect(result.failed[0]?.message).toMatch(/public address/);
  });

  it("records a Facebook refusal without the token", async () => {
    const fetchImpl = (async () =>
      new Response(JSON.stringify({ error: { message: "Invalid OAuth access token." } }), { status: 400 })) as typeof fetch;
    const result = await shareStoredPages(
      [{ id: "1", platform: "facebook", name: "School Page", pageId: "99887766", token }],
      "Hello",
      [{ name: "a.jpg", mime: "image/jpeg", buffer: Buffer.from("jpg") }],
      fetchImpl,
    );
    expect(result.failed[0]?.message).toBe("Invalid OAuth access token.");
    expect(JSON.stringify(result)).not.toContain(token);
  });

  it("publishes Instagram from the public address Facebook returns", async () => {
    const igToken = "IG" + "b".repeat(40);
    const imageUrl = "https://cdn.example/poster.jpg";
    const calls: string[] = [];
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method || "GET"} ${String(url).split("?")[0]}`);
      if (String(url).endsWith("/photos")) {
        return new Response(JSON.stringify({ id: "photo99" }), { status: 200 });
      }
      if (String(url).includes("/photo99")) {
        return new Response(JSON.stringify({ images: [{ source: imageUrl }] }), { status: 200 });
      }
      const fields = init?.body instanceof URLSearchParams ? init.body : new URLSearchParams(String(init?.body || ""));
      if (String(url).endsWith("/media")) {
        expect(fields.get("image_url")).toBe(imageUrl);
        expect(fields.get("caption")).toBe("Sports day is on Friday");
        expect(fields.get("access_token")).toBe(igToken);
        return new Response(JSON.stringify({ id: "creation1" }), { status: 200 });
      }
      if (String(url).includes("/creation1")) {
        return new Response(JSON.stringify({ status_code: "FINISHED" }), { status: 200 });
      }
      expect(fields.get("creation_id")).toBe("creation1");
      return new Response(JSON.stringify({ id: "igmedia1" }), { status: 200 });
    }) as typeof fetch;
    const result = await shareStoredPages(
      [
        { id: "1", platform: "facebook", name: "School Page", pageId: "99887766", token },
        { id: "2", platform: "instagram", name: "School Instagram", pageId: "11223344", token: igToken },
      ],
      "Sports day is on Friday",
      [{ name: "poster.png", mime: "image/png", buffer: Buffer.from("png") }],
      fetchImpl,
    );
    expect(calls).toEqual([
      "POST https://graph.facebook.com/v21.0/99887766/photos",
      "GET https://graph.facebook.com/v21.0/photo99",
      "POST https://graph.facebook.com/v21.0/11223344/media",
      "GET https://graph.facebook.com/v21.0/creation1",
      "POST https://graph.facebook.com/v21.0/11223344/media_publish",
    ]);
    expect(result.posted).toEqual(["School Page", "School Instagram"]);
    expect(socialSummary(result)).toBe("Posted to School Page, School Instagram.");
    expect(JSON.stringify(result)).not.toContain(token);
    expect(JSON.stringify(result)).not.toContain(igToken);
  });

  it("uploads the photo and caption to a LinkedIn page", async () => {
    const liToken = "LI" + "c".repeat(40);
    const bodies: { url: string; commentary?: string; owner?: string; bytes?: number }[] = [];
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      const target = String(url);
      if (target.includes("initializeUpload")) {
        const payload = JSON.parse(String(init?.body));
        bodies.push({ url: target, owner: payload.initializeUploadRequest.owner });
        return new Response(JSON.stringify({
          value: { uploadUrl: "https://www.linkedin.com/dms-uploads/photo", image: "urn:li:image:photo1" },
        }), { status: 200 });
      }
      if (target.startsWith("https://www.linkedin.com/dms-uploads/")) {
        bodies.push({ url: target, bytes: init?.body instanceof Uint8Array ? init.body.byteLength : 0 });
        return new Response(null, { status: 201 });
      }
      const payload = JSON.parse(String(init?.body));
      bodies.push({ url: target, commentary: payload.commentary, owner: payload.author });
      expect(payload.content.media.id).toBe("urn:li:image:photo1");
      expect(init?.headers && (init.headers as Record<string, string>).Authorization).toBe(`Bearer ${liToken}`);
      return new Response(null, { status: 201 });
    }) as typeof fetch;
    const result = await shareStoredPages(
      [{ id: "3", platform: "linkedin", name: "School LinkedIn", pageId: "5583111", token: liToken }],
      "Sports day is on Friday",
      [{ name: "poster.png", mime: "image/png", buffer: Buffer.from("png") }],
      fetchImpl,
    );
    expect(bodies).toEqual([
      { url: "https://api.linkedin.com/rest/images?action=initializeUpload", owner: "urn:li:organization:5583111" },
      { url: "https://www.linkedin.com/dms-uploads/photo", bytes: 3 },
      { url: "https://api.linkedin.com/rest/posts", commentary: "Sports day is on Friday", owner: "urn:li:organization:5583111" },
    ]);
    expect(result.posted).toEqual(["School LinkedIn"]);
    expect(JSON.stringify(result)).not.toContain(liToken);
  });

  it("does not upload a LinkedIn photo to an address outside LinkedIn", async () => {
    const calls: string[] = [];
    const fetchImpl = (async (url: string) => {
      calls.push(String(url));
      return new Response(JSON.stringify({
        value: { uploadUrl: "https://127.0.0.1/photo", image: "urn:li:image:photo1" },
      }), { status: 200 });
    }) as typeof fetch;
    const result = await shareStoredPages(
      [{ id: "3", platform: "linkedin", name: "School LinkedIn", pageId: "5583111", token }],
      "Hello",
      [{ name: "poster.png", mime: "image/png", buffer: Buffer.from("png") }],
      fetchImpl,
    );
    expect(calls).toEqual(["https://api.linkedin.com/rest/images?action=initializeUpload"]);
    expect(result.posted).toEqual([]);
    expect(result.failed[0]?.message).toMatch(/place to upload/);
  });
});
