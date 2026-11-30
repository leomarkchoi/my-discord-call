import { escapeHtml, initials, handleToPeerId, peerIdToHandle, peerIdToShortHandle, showToast } from "../../app/utils.js";
import { state, notify, savePrefs, isPeerBlocked, getFriendNameByPeer } from "../../app/store.js";
import { openConfirmModal } from "../../components/confirmModal.js";
import { startCall } from "../../services/peer.service.js";
import { callFriendByHandle } from "../friends/friends.feature.js";
import { renderChatSectionHtml } from "../chat/chat.feature.js";

export function copyMyHandle() {
  const handle = peerIdToHandle(state.myPeerId) || state.users.me.email;
  navigator.clipboard.writeText(handle);
  showToast("📋 ກັອບປີ້ຊື່ໂທແລ້ວ: " + handle);
}

export function copyInviteLink() {
  const shortHandle = peerIdToShortHandle(state.myPeerId);
  if (!shortHandle) return showToast("ລໍຖ້າເຊື່ອມຕໍ່ຊື່ໂທຈັກຄາວ...");
  const url = `${window.location.origin}${window.location.pathname}?call=${encodeURIComponent(shortHandle)}`;
  navigator.clipboard.writeText(url);
  showToast("🔗 ກັອບລິ້ງເຊີນແລ້ວ — ສົ່ງໃຫ້ໝູ່ກົດໂທໄດ້ເລີຍ!");
}

export function acceptInviteCall() {
  const target = state.pendingInvite;
  dismissInvite();
  if (target) callFriendByHandle(target);
}

export function dismissInvite() {
  state.pendingInvite = "";
  if (window.location.search.includes("call=")) {
    window.history.replaceState({}, "", window.location.pathname);
  }
  notify();
}

export function toggleVoiceChatDrawer() {
  state.voiceChatOpen = !state.voiceChatOpen;
  savePrefs();
  notify();
}

export function confirmStartCall(explicitTarget = null) {
  const input = document.getElementById("remote-id-input");
  const rawTarget = (explicitTarget || (input ? input.value.trim() : "")).trim();
  if (!rawTarget) return showToast("ກະລຸນາພິມຊື່ໝູ່ (ເຊັ່ນ leo ຫຼື leo@mdc.http)");

  const targetPeerId = handleToPeerId(rawTarget);
  if (!targetPeerId) return showToast("ຮູບແບບຊື່ໂທບໍ່ຖືກຕ້ອງ (ໃຊ້ a-z, 0-9, . _ -)");
  if (targetPeerId === state.myPeerId) return showToast("ບໍ່ສາມາດໂທຫາຊື່ຂອງຕົວເອງໄດ້");
  if (isPeerBlocked(targetPeerId)) return showToast("ໝູ່ຄົນນີ້ຖືກ Block ຢູ່");

  const displayName = getFriendNameByPeer(targetPeerId);
  openConfirmModal({
    icon: "📞",
    title: "ຢືນຢັນການໂທເຂົ້າຫ້ອງ",
    message: `ຕ້ອງການໂທຫາ "${displayName}" (${peerIdToHandle(targetPeerId)}) ດຽວນີ້ບໍ່?`,
    confirmText: "📞 ໂທເລີຍ",
    variant: "accent",
    onConfirm: () => startCall(rawTarget)
  });
}

export function renderVoiceViewHtml(ch) {
  const me = state.users.me;
  const activeFriends = state.friends.filter(f => !f.blocked);
  const remoteName = state.remotePeerId ? getFriendNameByPeer(state.remotePeerId) : null;
  const remoteHandleDisplay = state.remotePeerId ? peerIdToHandle(state.remotePeerId) : "";
  const isInThisVoice = state.connectedVoiceChannelId === ch.id;

  return `
    <div class="voice-workspace ${state.voiceChatOpen ? "" : "chat-closed"}">
      <section class="voice-stage-col">
        <form class="voice-call-bar" onsubmit="event.preventDefault(); mdc.confirmStartCall();">
          <input id="remote-id-input" type="text" placeholder="ພິມຊື່ໝູ່ (ເຊັ່ນ leo ຫຼື leo@mdc.http)..." value="${escapeHtml(remoteHandleDisplay)}" style="flex:1; min-width:170px;" />
          ${activeFriends.length ? `
            <select onchange="if(this.value){ document.getElementById('remote-id-input').value=this.value; mdc.confirmStartCall(this.value); this.value=''; }">
              <option value="">-- ໂທຫາໝູ່ທັນທີ --</option>
              ${activeFriends.map(f => `<option value="${escapeHtml(f.email || peerIdToHandle(f.peerId))}">${escapeHtml(f.name)}</option>`).join("")}
            </select>` : ""}
          ${!state.inCall
            ? `<button type="submit">📞 ໂທເຂົ້າຫ້ອງ</button>`
            : `<button type="button" class="btn-danger" onclick="mdc.hangUp()">📵 ວາງສາຍ</button>`}
          <button type="button" class="btn-small" onclick="mdc.copyInviteLink()" title="ກັອບລິ້ງເຊີນສົ່ງໃຫ້ໝູ່">🔗 ເຊີນ</button>
          <button type="button" class="btn-small" onclick="mdc.quickAddCurrentRemoteFriend()" title="ບັນທຶກຊື່ນີ້ເປັນໝູ່">+ Add ໝູ່</button>
        </form>

        <div class="voice-tiles">
          ${isInThisVoice ? `
            <div id="tile-local" class="voice-tile ${state.isLocalSpeaking ? "speaking" : ""}">
              ${state.isCameraOn
                ? `<video id="local-video" class="tile-video mirror" autoplay muted playsinline></video>`
                : `<div class="voice-avatar">${escapeHtml(initials(me.name))}</div>`}
              <div class="voice-tile-footer">
                <span class="voice-name-pill">${escapeHtml(me.name)} (You)</span>
                <span class="badge">${state.isMuted ? "🔇 Muted" : "🎙️ Live"} ${state.isCameraOn ? "• 📹" : ""} ${state.isDeafened ? "• 🔕" : ""}</span>
              </div>
            </div>` : `
            <div class="voice-tile" style="opacity:.7; border:1px dashed var(--bg-hover); background:transparent;">
              <div class="stage-sub" style="text-align:center;">ເຈົ້າອອກຈາກຫ້ອງ ${escapeHtml(ch.name)} ແລ້ວ<br/>ກົດປຸ່ມ "🔊 ເຂົ້າຫ້ອງສຽງ" ດ້ານລຸ່ມເພື່ອກັບເຂົ້າມາ</div>
            </div>`}

          ${state.inCall && remoteName ? `
            <div id="tile-remote" class="voice-tile ${state.isRemoteSpeaking ? "speaking" : ""}">
              ${state.isRemoteCameraOn
                ? `<video id="remote-video" class="tile-video" autoplay muted playsinline></video>`
                : `<div class="voice-avatar">${escapeHtml(initials(remoteName))}</div>`}
              <div class="voice-tile-footer">
                <span class="voice-name-pill">${escapeHtml(remoteName)}</span>
                <span class="badge">🟢 Connected ${state.isRemoteCameraOn ? "• 📹" : ""}</span>
              </div>
            </div>` : `
            <div class="voice-tile" style="opacity:.55; border:1px dashed var(--bg-hover); background:transparent;">
              <div class="stage-sub" style="text-align:center;">ພິມຊື່ @mdc.http ຂອງໝູ່ ຫຼື ກົດ <strong>🔗 ລິ້ງເຊີນ</strong><br/>ເພື່ອໂທສຽງ, ເປີດກ້ອງ ແລະ ຊິ້ງຂໍ້ຄວາມແບບ Real-time</div>
            </div>`}
        </div>

        <div class="voice-dock">
          <button type="button" class="dock-btn ${state.isMuted ? "active" : ""}" onclick="mdc.toggleMute()" title="ປິດ/ເປີດໄມ">${state.isMuted ? "🔇" : "🎙️"}</button>
          <button type="button" class="dock-btn ${state.isCameraOn ? "cam-on" : ""}" onclick="mdc.toggleCamera()" title="ເປີດ/ປິດກ້ອງ">${state.isCameraOn ? "📹" : "📷"}</button>
          <button type="button" class="dock-btn ${state.isDeafened ? "active" : ""}" onclick="mdc.toggleDeafen()" title="ປິດ/ເປີດສຽງ">${state.isDeafened ? "🔕" : "🎧"}</button>
          <button type="button" class="dock-btn ${state.isPTT ? "ptt-on" : ""}" onclick="mdc.togglePTT()" title="Push-to-Talk (Space)">${state.isPTT ? "PTT: Space" : "⌨️"}</button>
          ${isInThisVoice
            ? `<button type="button" class="dock-btn disconnect" onclick="mdc.leaveVoiceChannel()" title="ອອກຈາກຫ້ອງສຽງ">📵</button>`
            : `<button type="button" class="dock-btn ptt-on" onclick="mdc.joinVoiceChannel('${ch.id}')">🔊 ເຂົ້າຫ້ອງສຽງ</button>`}
        </div>
      </section>

      ${state.voiceChatOpen ? `<aside class="voice-side-chat">${renderChatSectionHtml(ch.id)}</aside>` : ""}
    </div>
  `;
}