import React, { useEffect, useState } from "react";
import { apiDelete, apiGet, apiPost } from "../../api.js";
import { t } from "../../i18n.jsx";

export default function SocialPagesModule({ onNotify }) {
  const [pages, setPages] = useState([]);
  const [platform, setPlatform] = useState("facebook");
  const [name, setName] = useState("");
  const [pageId, setPageId] = useState("");
  const [token, setToken] = useState("");
  const [error, setError] = useState("");

  async function load() {
    const result = await apiGet("/social-pages");
    setPages(Array.isArray(result.pages) ? result.pages : []);
  }

  useEffect(() => {
    load().catch((reason) => setError(reason.message || "Social pages could not be loaded."));
  }, []);

  async function addPage(event) {
    event.preventDefault();
    setError("");
    try {
      await apiPost("/social-pages", { platform, name, pageId, token });
      setName("");
      setPageId("");
      setToken("");
      await load();
      onNotify?.(t("Social page linked. The token is saved for this school and is not shown again."));
    } catch (reason) {
      setError(reason.message || "The page could not be linked.");
    }
  }

  async function removePage(page) {
    if (!window.confirm(t("Remove") + " " + page.name + "?")) return;
    setError("");
    try {
      await apiDelete("/social-pages?id=" + encodeURIComponent(page.id));
      await load();
      onNotify?.(t("Social page removed."));
    } catch (reason) {
      setError(reason.message || "The page could not be removed.");
    }
  }

  return (
    <section className="social-pages">
      <header>
        <h1>{t("Social pages")}</h1>
        <p>{t("Link a Facebook Page, Instagram account, or LinkedIn Page. When an admin attaches a photo on the notice board or in quick messages, a checkbox posts that photo with the message as the caption.")}</p>
      </header>
      {error ? <p className="social-pages-error">{error}</p> : null}
      <form onSubmit={addPage}>
        <label>
          {t("Where")}
          <select value={platform} onChange={(event) => setPlatform(event.target.value)} aria-label={t("Where")}>
            <option value="facebook">{t("Facebook Page")}</option>
            <option value="instagram">{t("Instagram")}</option>
            <option value="linkedin">{t("LinkedIn Page")}</option>
          </select>
        </label>
        <label>
          {t("Name staff will see")}
          <input value={name} onChange={(event) => setName(event.target.value)} required minLength={2} maxLength={80} placeholder={t("School Facebook Page")} />
        </label>
        <label>
          {t("Page id")}
          <input value={pageId} onChange={(event) => setPageId(event.target.value)} required inputMode="numeric" placeholder="1234567890" />
        </label>
        <label>
          {t("Page access token")}
          <input value={token} onChange={(event) => setToken(event.target.value)} required type="password" autoComplete="off" />
        </label>
        <p className="social-pages-note">
          {platform === "linkedin"
            ? t("A LinkedIn Page takes the photo and caption directly. Paste the company number from the Page address, and a token that can publish as that Page.")
            : platform === "instagram"
              ? t("Instagram uses the public address of the photo after it is posted to the school's Facebook Page. Link a Facebook Page as well, and paste the Instagram professional account id here.")
              : t("A Facebook Page takes the photo and caption from the notice board or a quick message.")}
        </p>
        <button type="submit">{t("Link page")}</button>
      </form>
      <ul>
        {pages.length === 0 ? <li>{t("No page linked yet.")}</li> : pages.map((page) => (
          <li key={page.id}>
            <span>{page.name}</span>
            <small>{page.platform === "instagram" ? t("Instagram") : page.platform === "linkedin" ? t("LinkedIn Page") : t("Facebook Page")} · {page.pageId}</small>
            <button type="button" onClick={() => removePage(page)}>{t("Remove")}</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
