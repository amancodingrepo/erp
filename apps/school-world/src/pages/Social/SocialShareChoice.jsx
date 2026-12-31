import React from "react";
import { t } from "../../i18n.jsx";

export function hasImageAttachment(files) {
  return (files || []).some((file) => String(file.type || "").startsWith("image/"));
}

export default function SocialShareChoice({ pages, checked, onChange }) {
  const linked = Array.isArray(pages) ? pages : [];
  const namesOf = (platform) => linked.filter((page) => page.platform === platform).map((page) => page.name).filter(Boolean);
  const facebook = namesOf("facebook");
  const linkedin = namesOf("linkedin");
  const instagram = namesOf("instagram");
  if (!facebook.length && !linkedin.length) {
    return (
      <label className="social-share-check">
        <input type="checkbox" disabled />
        <span>
          {t("Also post this photo and caption to Facebook")}
          <small>
            {instagram.length
              ? t("Instagram uses the public address of the photo after it is posted to Facebook. Link a Facebook Page to turn this on.")
              : t("Open Social pages and link a Facebook Page or a LinkedIn Page. This box turns on after a page is linked.")}
          </small>
        </span>
      </label>
    );
  }
  const names = [...facebook, ...linkedin, ...(facebook.length ? instagram : [])];
  return (
    <label className="social-share-check">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span>
        {t("Also post this photo and caption to")} {names.join(", ")}
        <small>
          {instagram.length
            ? t("The words in this message are the caption. Instagram receives the same photo from the public address Facebook gives it.")
            : t("The words in this message are the caption.")}
        </small>
      </span>
    </label>
  );
}
