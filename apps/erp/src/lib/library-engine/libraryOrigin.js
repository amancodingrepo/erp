import {fail} from "./libraryModel.js";

function hostOf(value) {
  return String(value || "").split(",")[0].trim().toLowerCase();
}

export function assertLibraryOrigin(req) {
  const hostHeader = hostOf(req.get("Host"));
  let originHost = "";
  try { originHost = new URL(req.get("Origin")).host.toLowerCase(); } catch { originHost = ""; }
  if (originHost && originHost === hostHeader) return;
  const devPage = originHost === "127.0.0.1:5173" || originHost === "localhost:5173";
  const devApi = hostHeader.startsWith("127.0.0.1") || hostHeader.startsWith("localhost");
  if (devPage && devApi) return;
  throw fail(403, "Same-origin request required.");
}
