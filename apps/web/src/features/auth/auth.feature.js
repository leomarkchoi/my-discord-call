import { escapeHtml, normalizeMdcEmail, hashPassword, showToast } from "../../app/utils.js";
import { KEYS, state, notify } from "../../app/store.js";
import { openConfirmModal, closeConfirmModal } from "../../components/confirmModal.js";
import { initPeer, destroyPeer } from "../../services/peer.service.js";

let authTab = "login";
let authAlert = { msg: "", type: "" };

export function getStoredUsers() {
  try { return JSON.parse(localStorage.getItem(KEYS.USERS) || "[]"); } catch { return []; }
}

export function getSession() {
  const raw = localStorage.getItem(KEYS.SESSION) || sessionStorage.getItem(KEYS.SESSION);
  try { return raw ? JSON.parse(raw) : null; } catch { return null; }
}

function setSession(user, remember) {
  const payload = JSON.stringify({
    id: user.id, displayName: user.displayName, email: user.email,
    role: user.role, joinPower: user.joinPower, movePower: user.movePower
  });
  if (remember) localStorage.setItem(KEYS.SESSION, payload);
  else sessionStorage.setItem(KEYS.SESSION, payload);
}

export function getAuthLogs() {
  try { return JSON.parse(localStorage.getItem(KEYS.AUTH_LOGS) || "[]"); } catch { return []; }
}

export function recordAuthEvent(action, user) {
  const logs = getAuthLogs();
  logs.unshift({
    id: "log_" + Date.now(),
    action,
    displayName: user?.displayName || "Unknown",
    email: user?.email || "-",
    time: new Date().toLocaleString("lo-LA", {
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit"
    })
  });
  localStorage.setItem(KEYS.AUTH_LOGS, JSON.stringify(logs.slice(0, 50)));
}

export function switchAuthTab(mode) {
  authTab = mode === "register" ? "register" : "login";
  authAlert = { msg: "", type: "" };
  notify();
}

export function updateEmailPreview() {
  const val = document.getElementById("reg-handle")?.value || "";
  const preview = document.getElementById("reg-preview");
  if (!preview) return;
  if (!val.trim()) {
    preview.textContent = "ຕົວຢ່າງ: santoi@mdc.http";
    preview.style.color = "var(--text-muted)";
    return;
  }
  const res = normalizeMdcEmail(val);
  preview.textContent = res.valid ? "✓ ໃຊ້ໄດ້: " + res.email : "✕ ໃຊ້ໄດ້ສະເພາະ a-z, 0-9, . _ - (3–32 ຕົວ)";
  preview.style.color = res.valid ? "var(--accent)" : "var(--warning)";
}

function showAuthError(msg) {
  authAlert = { msg, type: "error" };
  notify();
}

export function applySessionToState(session) {
  state.users.me.name = session.displayName;
  state.users.me.email = session.email;
  state.users.me.joinPower = session.joinPower ?? 50;
  state.users.me.movePower = session.movePower ?? 50;
}

export async function handleRegister(event) {
  event.preventDefault();
  const displayName = document.getElementById("reg-display").value.trim();
  const parsed = normalizeMdcEmail(document.getElementById("reg-handle").value);
  const password = document.getElementById("reg-password").value;
  const confirm = document.getElementById("reg-confirm").value;

  if (!parsed.valid) return showAuthError("ຊື່ອີເມວບໍ່ຖືກຕ້ອງ (ໃຊ້ a-z, 0-9, . _ - 3–32 ຕົວ)");
  if (password !== confirm) return showAuthError("ລະຫັດຜ່ານ ແລະ ການຢືນຢັນບໍ່ກົງກັນ");
  const users = getStoredUsers();
  if (users.some(u => u.email === parsed.email)) return showAuthError(`ອີເມວ ${parsed.email} ມີຜູ້ໃຊ້ແລ້ວ`);

  const newUser = {
    id: "u_" + Date.now(), displayName, email: parsed.email,
    passwordHash: await hashPassword(password), role: "Member", joinPower: 50, movePower: 50
  };
  users.push(newUser);
  localStorage.setItem(KEYS.USERS, JSON.stringify(users));
  setSession(newUser, true);
  recordAuthEvent("REGISTER", newUser);
  recordAuthEvent("LOGIN", newUser);
  authAlert = { msg: "", type: "" };
  applySessionToState(newUser);
  initPeer();
  notify();
}

export async function handleLogin(event) {
  event.preventDefault();
  const parsed = normalizeMdcEmail(document.getElementById("login-handle").value);
  const password = document.getElementById("login-password").value;
  const remember = document.getElementById("remember-me").checked;

  if (!parsed.valid) return showAuthError("ຮູບແບບອີເມວ @mdc.http ບໍ່ຖືກຕ້ອງ");
  const user = getStoredUsers().find(u => u.email === parsed.email);
  if (!user) return showAuthError(`ບໍ່ພົບບັນຊີ ${parsed.email}`);
  if (user.passwordHash !== await hashPassword(password)) return showAuthError("ລະຫັດຜ່ານບໍ່ຖືກຕ້ອງ");

  setSession(user, remember);
  recordAuthEvent("LOGIN", user);
  authAlert = { msg: "", type: "" };
  applySessionToState(user);
  initPeer();
  notify();
}

export function confirmLogout() {
  openConfirmModal({
    icon: "🚪",
    title: "ອອກຈາກລະບົບ (Logout)",
    message: `ຕ້ອງການອອກຈາກບັນຊີ ${state.users.me.email} ແທ້ບໍ່? ລະບົບຈະບັນທຶກປະຫວັດ Logout ແລະ ຕັດການເຊື່ອມຕໍ່ສຽງ.`,
    confirmText: "ອອກຈາກລະບົບ",
    variant: "danger",
    onConfirm: handleLogout
  });
}

export function handleLogout() {
  const current = getSession();
  if (current) recordAuthEvent("LOGOUT", current);
  localStorage.removeItem(KEYS.SESSION);
  sessionStorage.removeItem(KEYS.SESSION);
  destroyPeer();
  closeConfirmModal();
  authTab = "login";
  authAlert = { msg: "ອອກຈາກລະບົບ ແລະ ບັນທຶກປະຫວັດ Logout ແລ້ວ", type: "success" };
  notify();
}

export function openAuthLogModal() {
  const root = document.getElementById("modal-root");
  if (!root) return;
  const logs = getAuthLogs();
  root.innerHTML = `
    <div id="auth-log-backdrop" class="modal-backdrop">
      <div class="modal-card">
        <div class="modal-head">
          <strong>ປະຫວັດການເຂົ້າ-ອອກ (Auth Log)</strong>
          <div style="display:flex; gap:6px;">
            <button type="button" id="clear-logs-btn" class="btn-small">ລ້າງປະຫວັດ</button>
            <button type="button" id="close-logs-btn" class="btn-small">✕</button>
          </div>
        </div>
        <div class="log-list">
          ${logs.length ? logs.map(i => `
            <div class="log-row">
              <div>
                <strong>${escapeHtml(i.displayName)}</strong>
                <div class="user-email-mini">${escapeHtml(i.email)}</div>
                <div class="stage-sub">${escapeHtml(i.time)}</div>
              </div>
              <span class="log-tag ${escapeHtml(i.action)}">${escapeHtml(i.action)}</span>
            </div>`).join("") : `<div class="stage-sub">ຍັງບໍ່ມີປະຫວັດການເຂົ້າ-ອອກລະບົບ</div>`}
        </div>
      </div>
    </div>
  `;
  document.getElementById("auth-log-backdrop").onclick = (e) => { if (e.target.id === "auth-log-backdrop") closeConfirmModal(); };
  document.getElementById("close-logs-btn").onclick = closeConfirmModal;
  document.getElementById("clear-logs-btn").onclick = () => {
    localStorage.removeItem(KEYS.AUTH_LOGS);
    showToast("ລ້າງປະຫວັດແລ້ວ");
    openAuthLogModal();
  };
}

export function renderAuthGateHtml() {
  const isLogin = authTab === "login";
  return `
    <section class="auth-overlay">
      <main class="auth-card">
        <div class="brand">
          <div class="brand-title"><span class="brand-dot"></span><span>MDC Access</span></div>
          <span class="domain-pill">@mdc.http</span>
        </div>

        <div class="alert ${authAlert.msg ? "show " + authAlert.type : ""}">${escapeHtml(authAlert.msg)}</div>

        <div class="tabs">
          <button type="button" class="tab-btn ${isLogin ? "active" : ""}" onclick="mdc.switchAuthTab('login')">ເຂົ້າສູ່ລະບົບ (Log In)</button>
          <button type="button" class="tab-btn ${!isLogin ? "active" : ""}" onclick="mdc.switchAuthTab('register')">ສ້າງບັນຊີ (Register)</button>
        </div>

        ${isLogin ? `
          <form onsubmit="mdc.handleLogin(event)">
            <div class="form-group">
              <label for="login-handle">ອີເມວ MDC</label>
              <div class="mdc-email-wrap">
                <input id="login-handle" type="text" placeholder="username" autocomplete="username" required />
                <span class="mdc-suffix">@mdc.http</span>
              </div>
            </div>
            <div class="form-group">
              <label for="login-password">ລະຫັດຜ່ານ</label>
              <input id="login-password" type="password" placeholder="••••••••" autocomplete="current-password" required />
            </div>
            <div class="row-between">
              <label class="checkbox-label"><input id="remember-me" type="checkbox" checked /> ຈື່ການເຂົ້າສູ່ລະບົບໄວ້</label>
              <span>Discall v${escapeHtml(state.version)}</span>
            </div>
            <button type="submit" class="btn-full">ເຂົ້າສູ່ລະບົບ</button>
          </form>
        ` : `
          <form onsubmit="mdc.handleRegister(event)">
            <div class="form-group">
              <label for="reg-display">ຊື່ສະແດງໃນຫ້ອງ (Display Name)</label>
              <input id="reg-display" type="text" placeholder="ເຊັ່ນ Santooi" required />
            </div>
            <div class="form-group">
              <label for="reg-handle">ຕັ້ງອີເມວດັດແປງ (Name@mdc.http)</label>
              <div class="mdc-email-wrap">
                <input id="reg-handle" type="text" placeholder="santoi" oninput="mdc.updateEmailPreview()" required />
                <span class="mdc-suffix">@mdc.http</span>
              </div>
              <div id="reg-preview" class="email-preview">ຕົວຢ່າງ: santoi@mdc.http</div>
            </div>
            <div class="form-group">
              <label for="reg-password">ລະຫັດຜ່ານ (ຢ່າງໜ້ອຍ 6 ຕົວ)</label>
              <input id="reg-password" type="password" placeholder="••••••••" minlength="6" required />
            </div>
            <div class="form-group">
              <label for="reg-confirm">ຢືນຢັນລະຫັດຜ່ານ</label>
              <input id="reg-confirm" type="password" placeholder="••••••••" minlength="6" required />
            </div>
            <button type="submit" class="btn-full">ສ້າງບັນຊີໃໝ່ (Create Account)</button>
          </form>
        `}
      </main>
    </section>
  `;
}