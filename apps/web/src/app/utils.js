export const DOMAIN = "@mdc.http";
export const PEER_PREFIX = "mdchub-v1-";

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function nowTime() {
  return new Date().toLocaleTimeString("lo-LA", { hour: "2-digit", minute: "2-digit" });
}

export function initials(name) {
  return (name || "?").trim().slice(0, 2).toUpperCase();
}

export function normalizeMdcEmail(raw) {
  let clean = (raw || "").trim().toLowerCase();
  if (clean.endsWith(DOMAIN)) clean = clean.slice(0, -DOMAIN.length);
  return { valid: /^[a-z0-9._-]{3,32}$/.test(clean), handle: clean, email: clean ? clean + DOMAIN : "" };
}

export async function hashPassword(password) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(password));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
}

export function handleToPeerId(raw) {
  const clean = (raw || "").trim().toLowerCase();
  if (!clean) return "";
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(clean)) return clean;
  if (clean.startsWith(PEER_PREFIX)) return clean;
  const handle = clean.endsWith(DOMAIN) ? clean.slice(0, -DOMAIN.length) : clean;
  if (!/^[a-z0-9._-]{3,40}$/.test(handle)) return "";
  return PEER_PREFIX + handle.replace(/\./g, "_dot_");
}

export function peerIdToHandle(peerId) {
  if (!peerId) return "";
  if (peerId.startsWith(PEER_PREFIX)) return peerId.slice(PEER_PREFIX.length).replace(/_dot_/g, ".") + DOMAIN;
  return peerId;
}

export function peerIdToShortHandle(peerId) {
  if (!peerId) return "";
  if (peerId.startsWith(PEER_PREFIX)) return peerId.slice(PEER_PREFIX.length).replace(/_dot_/g, ".");
  return peerId;
}

let toastTimer = null;
export function showToast(msg) {
  const root = document.getElementById("toast-root");
  if (!root) return;
  root.innerHTML = `<div class="toast">${escapeHtml(msg)}</div>`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { root.innerHTML = ""; }, 2600);
}