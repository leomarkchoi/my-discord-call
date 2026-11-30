import { escapeHtml, DOMAIN, handleToPeerId, peerIdToHandle } from "../app/utils.js";
import { state, getFriendNameByPeer } from "../app/store.js";
import { attachMediaStreamsToUI } from "../services/peer.service.js";
import { renderChannelTreeHtml } from "../features/channels/channels.feature.js";
import { renderFriendsViewHtml } from "../features/friends/friends.feature.js";
import { renderVoiceViewHtml } from "../features/voice/voice.feature.js";
import { renderChatSectionHtml } from "../features/chat/chat.feature.js";
import { renderForumViewHtml } from "../features/forum/forum.feature.js";

export function renderWorkspaceHtml() {
  const me = state.users.me;
  const connVoice = state.channels.find(c => c.id === state.connectedVoiceChannelId);
  const activeCh = state.channels.find(c => c.id === state.activeChannelId);
  const callHandleDisplay = state.myPeerId ? peerIdToHandle(state.myPeerId) : "ກຳລັງເຊື່ອມຕໍ່...";

  const syncPill = state.syncedPeerId
    ? `<span class="badge badge-sync">🟢 ຊິ້ງກັບ ${escapeHtml(state.syncedPeerName || getFriendNameByPeer(state.syncedPeerId))}</span>`
    : `<span class="badge">⚪ ຍັງບໍ່ໄດ້ຊິ້ງກັບໝູ່ (ໂທຫາໝູ່ເພື່ອຊິ້ງ)</span>`;

  let headerTitle = "General Voice";
  let headerSub = state.callStatus;
  let headerActions = syncPill;
  let bodyHtml = "";

  if (state.viewMode === "friends") {
    headerTitle = "👥 ໝູ່ເພື່ອນ (Friends)";
    headerSub = "ເພີ່ມໝູ່ດ້ວຍຊື່ @mdc.http ແລ້ວກົດໂທຫາ ຫຼື ຊິ້ງແຊັດໄດ້ທັນທີ";
    headerActions = `
      ${syncPill}
      <button type="button" class="tag-pill ${state.friendTab === "all" ? "active" : ""}" onclick="mdc.setFriendTab('all')">ທັງໝົດ (${state.friends.filter(f => !f.blocked).length})</button>
      <button type="button" class="tag-pill ${state.friendTab === "blocked" ? "active" : ""}" onclick="mdc.setFriendTab('blocked')">ບລັອກແລ້ວ (${state.friends.filter(f => f.blocked).length})</button>
    `;
    bodyHtml = renderFriendsViewHtml();
  } else if (activeCh) {
    headerTitle = (activeCh.type === "voice" ? "🔊 " : activeCh.type === "text" ? "# " : "▤ ") + activeCh.name;
    headerSub = activeCh.type === "voice" ? state.callStatus : activeCh.desc;
    headerActions = activeCh.type === "voice"
      ? `${syncPill}<button type="button" class="btn-small" onclick="mdc.toggleVoiceChatDrawer()">💬 ${state.voiceChatOpen ? "ເຊື່ອງແຊັດ" : "ເປີດແຊັດ"}</button>`
      : `${syncPill}<span class="badge">${activeCh.type === "text" ? "Text Channel" : "Forum / Post"}</span>`;

    if (activeCh.type === "voice") bodyHtml = renderVoiceViewHtml(activeCh);
    else if (activeCh.type === "text") bodyHtml = renderChatSectionHtml(activeCh.id);
    else if (activeCh.type === "post") bodyHtml = renderForumViewHtml(activeCh.id);
  }

  const showInvite = state.pendingInvite && handleToPeerId(state.pendingInvite) !== state.myPeerId;
  const inviteLabel = state.pendingInvite.includes("@") ? state.pendingInvite : state.pendingInvite + DOMAIN;

  return `
    <div class="app-shell">
      <aside class="sidebar">
        <div class="server-header">
          <div class="brand-title" style="font-size:15px;"><span class="brand-dot"></span><span>MDC Hub</span></div>
          <span class="badge">v${escapeHtml(state.version)}</span>
        </div>

        <div class="font-bar">
          <span class="stage-sub">Font:</span>
          <select onchange="mdc.changeFont(this.value)" aria-label="ເລືອກ Font">
            <option value="eng_somvang" ${state.fontPreset === "eng_somvang" ? "selected" : ""}>Eng + Lao Somvang</option>
            <option value="somvang_only" ${state.fontPreset === "somvang_only" ? "selected" : ""}>Lao Somvang</option>
            <option value="noto_lao" ${state.fontPreset === "noto_lao" ? "selected" : ""}>Eng + Noto Sans Lao</option>
          </select>
        </div>

        <div class="call-id-card">
          <div class="call-id-row">
            <span class="stage-sub">ຊື່ໂທຂອງເຈົ້າ:</span>
            <span class="id-text">${escapeHtml(callHandleDisplay)}</span>
          </div>
          <div class="call-id-actions">
            <button type="button" class="btn-small" onclick="mdc.copyMyHandle()">📋 Copy ຊື່</button>
            <button type="button" class="btn-small" style="background:var(--accent-soft); color:var(--accent);" onclick="mdc.copyInviteLink()">🔗 ລິ້ງເຊີນ</button>
          </div>
        </div>

        <div class="nav-friends-btn ${state.viewMode === "friends" ? "active" : ""}" onclick="mdc.openFriendsView()">
          <span>👥 ໝູ່ເພື່ອນ (Friends)</span>
          <span class="badge">${state.friends.filter(f => !f.blocked).length}</span>
        </div>

        <nav class="channel-tree" aria-label="Channels">${renderChannelTreeHtml()}</nav>

        ${connVoice ? `
          <div class="user-footer" style="margin-bottom:0; background:var(--accent-soft);">
            <div class="user-meta">
              <div>
                <div style="font-size:11px; color:var(--accent); font-weight:700;">🔊 ເຊື່ອມຕໍ່ຫ້ອງສຽງ</div>
                <div style="font-size:12px; color:var(--text-main);">${escapeHtml(connVoice.name)}</div>
              </div>
              <button type="button" class="btn-small btn-danger" onclick="mdc.leaveVoiceChannel()" title="ອອກຈາກຫ້ອງສຽງ">📵 ອອກ</button>
            </div>
          </div>` : ""}

        <div class="user-footer">
          <div class="user-meta">
            <strong style="font-size:13px;">${escapeHtml(me.name)}</strong>
            <div style="display:flex; gap:6px;">
              <button type="button" class="btn-small" onclick="mdc.openAuthLogModal()">ປະຫວັດ</button>
              <button type="button" class="btn-small btn-danger-soft" onclick="mdc.confirmLogout()">Logout</button>
            </div>
          </div>
          <div class="user-email-mini">${escapeHtml(me.email)}</div>
        </div>
      </aside>

      <main class="main-stage">
        <header class="stage-header">
          <div>
            <h2>${escapeHtml(headerTitle)}</h2>
            <div class="stage-sub">${escapeHtml(headerSub)}</div>
          </div>
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">${headerActions}</div>
        </header>

        ${showInvite ? `
          <div class="invite-banner">
            <span>📞 ໄດ້ຮັບຄຳເຊີນໂທຈາກ <strong>${escapeHtml(inviteLabel)}</strong></span>
            <div style="display:flex; gap:8px;">
              <button type="button" onclick="mdc.acceptInviteCall()">📞 ໂທເຂົ້າຫ້ອງທັນທີ</button>
              <button type="button" class="btn-small" onclick="mdc.dismissInvite()">✕</button>
            </div>
          </div>` : ""}

        <div class="stage-body">${bodyHtml}</div>
      </main>
    </div>
  `;
}

export function postRenderWorkspace() {
  attachMediaStreamsToUI();
  const feed = document.getElementById("chat-messages");
  if (feed) feed.scrollTop = feed.scrollHeight;
}