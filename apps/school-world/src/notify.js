import { sileo } from "sileo";

const ERROR_RE = /could not|cannot|can't|was not|were not|not saved|not sent|not updated|not deleted|not loaded|not opened|failed|failure|unable|invalid|not found|not available/i;
const WARNING_RE = /^(please|enter|choose|select|mark|allow)|required|must |before |cannot exceed|save the student spreadsheet/i;
const SUCCESS_RE = /saved|complete|completed|updated|downloaded|deleted|created|sent|reversed|reactivated|deactivated|published|removed|added|success|copied|mapped/i;

let activeId = "";

export function toastTone(message) {
  const text = String(message || "");
  if (ERROR_RE.test(text)) return "error";
  if (WARNING_RE.test(text)) return "warning";
  if (SUCCESS_RE.test(text)) return "success";
  return "info";
}

function parts(message) {
  const text = String(message || "").trim();
  if (!text) return null;
  if (text.length <= 88) return { title: text };
  const sentence = text.indexOf(". ");
  if (sentence >= 16 && sentence <= 88) {
    return { title: text.slice(0, sentence + 1), description: text.slice(sentence + 2) };
  }
  return { title: text.slice(0, 84).trimEnd() + "…", description: text };
}

/** One Sileo toast for a School World notice. Replaces the previous toast. */
export function showToast(message, options = {}) {
  const text = String(message || "");
  const view = parts(text);
  if (!view) return "";
  const tone = options.tone || toastTone(text);
  const method = sileo[tone] || sileo.info;
  if (activeId) {
    sileo.dismiss(activeId);
    activeId = "";
  }
  const id = method({
    title: view.title,
    description: view.description,
    duration: options.persistent ? null : undefined,
  });
  activeId = id || "";
  return activeId;
}

export function clearToast() {
  if (activeId) sileo.dismiss(activeId);
  activeId = "";
}
