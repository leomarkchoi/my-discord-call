import { escapeHtml } from "../app/utils.js";

let activeCallback = null;

export function closeConfirmModal() {
  activeCallback = null;
  const root = document.getElementById("modal-root");
  if (root) root.innerHTML = "";
}

export function openConfirmModal({ icon = "⚠️", title = "ຢືນຢັນ", message = "", confirmText = "ຢືນຢັນ", variant = "accent", onConfirm }) {
  const root = document.getElementById("modal-root");
  if (!root) return;
  activeCallback = typeof onConfirm === "function" ? onConfirm : null;

  root.innerHTML = `
    <div id="confirm-backdrop" class="modal-backdrop">
      <div class="modal-card confirm-card" role="dialog" aria-modal="true">
        <div class="confirm-head">
          <div class="confirm-icon ${variant === "danger" ? "danger" : ""}">${escapeHtml(icon)}</div>
          <h3 class="confirm-title">${escapeHtml(title)}</h3>
        </div>
        <p class="confirm-desc">${escapeHtml(message)}</p>
        <div class="confirm-actions">
          <button type="button" id="confirm-cancel-btn" class="btn-small" style="padding:8px 14px;">ຍົກເລີກ</button>
          <button type="button" id="confirm-ok-btn" class="${variant === "danger" ? "btn-danger" : ""}">${escapeHtml(confirmText)}</button>
        </div>
      </div>
    </div>
  `;

  document.getElementById("confirm-backdrop").onclick = (e) => {
    if (e.target.id === "confirm-backdrop") closeConfirmModal();
  };
  document.getElementById("confirm-cancel-btn").onclick = closeConfirmModal;
  document.getElementById("confirm-ok-btn").onclick = () => {
    const cb = activeCallback;
    closeConfirmModal();
    if (cb) cb();
  };
}