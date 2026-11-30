import { escapeHtml, nowTime, initials, showToast } from "../../app/utils.js";
import { state, notify, saveChannels, saveMessages, savePosts, getFriendNameByPeer } from "../../app/store.js";
import { openConfirmModal } from "../../components/confirmModal.js";
import { leaveVoiceMedia } from "../../services/peer.service.js";

export function canExecute(action, { targetChannelId = null } = {}) {
  if (action === "join_channel") {
    const ch = state.channels.find(c => c.id === targetChannelId);
    if (!ch) return { allowed: false, reason: "ບໍ່ພົບຫ້ອງ" };
    return state.users.me.joinPower >= ch.neededJoinPower
      ? { allowed: true }
      : { allowed: false, reason: `ຕ້ອງການ Join Power ${ch.neededJoinPower}` };
  }
  return { allowed: true };
}

export function selectChannel(channelId) {
  const check = canExecute("join_channel", { targetChannelId: channelId });
  if (!check.allowed) return showToast("ເຂົ້າຫ້ອງບໍ່ໄດ້: " + check.reason);
  const ch = state.channels.find(c => c.id === channelId);
  state.viewMode = "channel";
  state.activeChannelId = channelId;
  if (ch?.type === "voice") {
    state.connectedVoiceChannelId = channelId;
    if (!state.inCall) state.callStatus = "🟢 ຢູ່ໃນຫ້ອງສຽງແລ້ວ";
  }
  state.replyTo = null;
  state.editingMessageId = null;
  state.editingPostId = null;
  state.activePostTag = "All";
  notify();
}

export function joinVoiceChannel(channelId) {
  const check = canExecute("join_channel", { targetChannelId: channelId });
  if (!check.allowed) return showToast("ເຂົ້າຫ້ອງບໍ່ໄດ້: " + check.reason);
  state.connectedVoiceChannelId = channelId;
  state.callStatus = "🟢 ຢູ່ໃນຫ້ອງສຽງແລ້ວ";
  notify();
}

export function leaveVoiceChannel() {
  leaveVoiceMedia();
}

export function addChannel(type) {
  const label = type === "voice" ? "ຫ້ອງໂທສຽງ" : type === "text" ? "ຫ້ອງແຊັດ" : "ຫ້ອງໂພສ";
  const name = prompt(`ຊື່ ${label} ໃໝ່:`);
  if (!name || !name.trim()) return;

  let parentId = null;
  if (type === "voice") {
    const active = state.channels.find(c => c.id === state.activeChannelId);
    if (active?.type === "voice") {
      const makeSub = confirm(`ຕ້ອງການສ້າງເປັນ Sub-channel ໃຕ້ "${active.name}" ບໍ່?\n(ກົດ Cancel ເພື່ອສ້າງເປັນຫ້ອງສຽງຫຼັກໃໝ່)`);
      if (makeSub) parentId = active.parentId || active.id;
    }
  }

  const id = `ch_${type}_${Date.now()}`;
  state.channels.push({ id, type, parentId, name: name.trim(), desc: `ສ້າງໃໝ່ (${label})`, neededJoinPower: 0 });
  saveChannels();

  if (type === "post") {
    state.postsByChannel[id] = [];
    savePosts();
  } else {
    state.messagesByChannel[id] = [{
      id: "sys_" + Date.now(), sender: "System", senderEmail: "",
      time: nowTime(), text: `ສ້າງຫ້ອງ "${name.trim()}" ແລ້ວ`, reply: null, reactions: {}, edited: false
    }];
    saveMessages();
  }

  state.viewMode = "channel";
  state.activeChannelId = id;
  if (type === "voice") state.connectedVoiceChannelId = id;
  notify();
}

export function deleteChannel(event, channelId) {
  event.stopPropagation();
  const ch = state.channels.find(c => c.id === channelId);
  if (!ch) return;

  const sameType = state.channels.filter(c => c.type === ch.type && c.parentId === null);
  if (ch.type === "voice" && !ch.parentId && sameType.length <= 1) {
    return showToast("ຕ້ອງເຫຼືອຫ້ອງສຽງຫຼັກໄວ້ຢ່າງໜ້ອຍ 1 ຫ້ອງ");
  }

  const childCount = state.channels.filter(c => c.parentId === channelId).length;
  const msg = childCount > 0
    ? `ຕ້ອງການລົບຫ້ອງ "${ch.name}" ແລະ Sub-channel ອີກ ${childCount} ຫ້ອງແທ້ບໍ່?`
    : `ຕ້ອງການລົບຫ້ອງ "${ch.name}" ແທ້ບໍ່?`;

  openConfirmModal({
    icon: "🗑️",
    title: "ຢືນຢັນການລົບຫ້ອງ",
    message: msg,
    confirmText: "🗑️ ລົບຫ້ອງ",
    variant: "danger",
    onConfirm: () => {
      const idsToRemove = new Set([channelId]);
      state.channels.forEach(c => { if (c.parentId === channelId) idsToRemove.add(c.id); });
      state.channels = state.channels.filter(c => !idsToRemove.has(c.id));
      saveChannels();

      if (idsToRemove.has(state.connectedVoiceChannelId)) leaveVoiceMedia();
      if (idsToRemove.has(state.activeChannelId)) {
        state.activeChannelId = state.channels[0]?.id || null;
      }
      notify();
    }
  });
}

export function renderChannelTreeHtml() {
  const me = state.users.me;
  const groups = [
    { type: "text", title: "ຫ້ອງແຊັດ (Text)", icon: "#" },
    { type: "post", title: "ຫ້ອງໂພສ (Forum)", icon: "▤" },
    { type: "voice", title: "ຫ້ອງໂທສຽງ (Voice)", icon: "🔊" }
  ];

  let html = "";
  groups.forEach(group => {
    html += `<div class="cat-label"><span>${group.title}</span><button type="button" class="cat-add" title="ສ້າງຫ້ອງໃໝ່" onclick="mdc.addChannel('${group.type}')">+</button></div>`;

    const renderLevel = (parentId) => {
      state.channels.filter(c => c.type === group.type && c.parentId === parentId).forEach(ch => {
        const locked = me.joinPower < ch.neededJoinPower;
        const isActive = state.viewMode === "channel" && ch.id === state.activeChannelId;
        html += `
          <div class="channel-item ${ch.parentId ? "is-sub" : ""} ${isActive ? "active" : ""} ${locked ? "locked" : ""}" onclick="mdc.selectChannel('${ch.id}')">
            <span class="channel-name">${ch.parentId ? "↳ " : group.icon + " "}${escapeHtml(ch.name)}</span>
            <span class="channel-right">
              ${ch.type === "voice" && ch.neededJoinPower > 0 ? `<span class="badge">${locked ? "🔒" : "JP"}${ch.neededJoinPower}</span>` : ""}
              <button type="button" class="ch-del-btn" title="ລົບຫ້ອງ" onclick="mdc.deleteChannel(event, '${ch.id}')">✕</button>
            </span>
          </div>
        `;

        if (ch.type === "voice" && state.connectedVoiceChannelId === ch.id) {
          html += `
            <div class="voice-occupants">
              <div class="voice-occ-item">
                <span id="mini-avatar-local" class="mini-avatar ${state.isLocalSpeaking ? "speaking" : ""}">${escapeHtml(initials(me.name))}</span>
                <span>${escapeHtml(me.name)} ${state.isMuted ? "🔇" : ""} ${state.isCameraOn ? "📹" : ""}</span>
              </div>
              ${state.inCall && state.remotePeerId ? `
                <div class="voice-occ-item">
                  <span class="mini-avatar ${state.isRemoteSpeaking ? "speaking" : ""}">${escapeHtml(initials(getFriendNameByPeer(state.remotePeerId)))}</span>
                  <span>${escapeHtml(getFriendNameByPeer(state.remotePeerId))} ${state.isRemoteCameraOn ? "📹" : ""}</span>
                </div>` : ""}
            </div>
          `;
        }
        renderLevel(ch.id);
      });
    };
    renderLevel(null);
  });
  return html;
}