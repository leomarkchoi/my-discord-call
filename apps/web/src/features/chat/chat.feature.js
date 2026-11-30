import { escapeHtml, nowTime } from "../../app/utils.js";
import { state, notify, saveMessages } from "../../app/store.js";
import { openConfirmModal } from "../../components/confirmModal.js";
import { sendData } from "../../services/peer.service.js";

export function sendChatMessage(event) {
  event.preventDefault();
  const input = document.getElementById("chat-input");
  const text = input?.value.trim() || "";
  if (!text) return;

  const msg = {
    id: "m_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
    sender: state.users.me.name,
    senderEmail: state.users.me.email,
    time: nowTime(),
    text,
    reply: state.replyTo,
    reactions: {},
    edited: false
  };
  const list = state.messagesByChannel[state.activeChannelId] || [];
  list.push(msg);
  state.messagesByChannel[state.activeChannelId] = list;
  saveMessages();
  sendData({ type: "chat_new", channelId: state.activeChannelId, message: msg });
  state.replyTo = null;
  if (input) input.value = "";
  notify();
}

export function startEditMessage(msgId) {
  state.editingMessageId = msgId;
  notify();
  document.getElementById("edit-msg-input")?.focus();
}

export function cancelEditMessage() {
  state.editingMessageId = null;
  notify();
}

export function saveEditMessage(event, msgId) {
  event.preventDefault();
  const newText = document.getElementById("edit-msg-input")?.value.trim() || "";
  if (!newText) return;
  const msg = (state.messagesByChannel[state.activeChannelId] || []).find(m => m.id === msgId);
  if (!msg) return;
  msg.text = newText;
  msg.edited = true;
  state.editingMessageId = null;
  saveMessages();
  sendData({ type: "chat_edit", channelId: state.activeChannelId, msgId, text: newText });
  notify();
}

export function deleteChatMessage(msgId) {
  openConfirmModal({
    icon: "🗑️",
    title: "ລົບຂໍ້ຄວາມ",
    message: "ຕ້ອງການລົບຂໍ້ຄວາມນີ້ແທ້ບໍ່? (ຈະຖືກລົບອອກທັງຝັ່ງໝູ່ທີ່ຊິ້ງຢູ່)",
    confirmText: "🗑️ ລົບ",
    variant: "danger",
    onConfirm: () => {
      const list = state.messagesByChannel[state.activeChannelId] || [];
      state.messagesByChannel[state.activeChannelId] = list.filter(m => m.id !== msgId);
      saveMessages();
      sendData({ type: "chat_delete", channelId: state.activeChannelId, msgId });
      notify();
    }
  });
}

export function setReplyTo(msgId) {
  const target = (state.messagesByChannel[state.activeChannelId] || []).find(m => m.id === msgId);
  if (!target) return;
  state.replyTo = { sender: target.sender, text: target.text };
  notify();
  document.getElementById("chat-input")?.focus();
}

export function clearReply() {
  state.replyTo = null;
  notify();
}

export function toggleReaction(msgId, emoji) {
  const msg = (state.messagesByChannel[state.activeChannelId] || []).find(m => m.id === msgId);
  if (!msg) return;
  msg.reactions[emoji] = (msg.reactions[emoji] || 0) + 1;
  saveMessages();
  sendData({ type: "chat_react", channelId: state.activeChannelId, msgId, emoji });
  notify();
}

export function renderChatSectionHtml(channelId) {
  const list = state.messagesByChannel[channelId] || [];
  const me = state.users.me;

  const feedHtml = list.map(m => {
    const isMine = (m.senderEmail && m.senderEmail === me.email) || m.sender === me.name;
    const isEditing = state.editingMessageId === m.id;
    const reacts = Object.entries(m.reactions || {})
      .map(([emoji, count]) => `<button type="button" class="react-btn" onclick="mdc.toggleReaction('${m.id}','${emoji}')">${emoji} ${count}</button>`)
      .join("");

    return `
      <div class="msg-item">
        <div class="msg-top">
          <span class="msg-meta">
            <strong>${escapeHtml(m.sender)}</strong>${escapeHtml(m.time)}
            ${m.edited ? `<span class="edited-tag">(ແກ້ໄຂແລ້ວ)</span>` : ""}
          </span>
          <div class="msg-top-btns">
            <button type="button" class="btn-small" onclick="mdc.setReplyTo('${m.id}')">ຕອບກັບ</button>
            ${isMine ? `<button type="button" class="btn-small" onclick="mdc.startEditMessage('${m.id}')">✏️ ແກ້ໄຂ</button>` : ""}
            ${isMine || m.sender === "System" ? `<button type="button" class="btn-small btn-danger-soft" onclick="mdc.deleteChatMessage('${m.id}')">🗑️ ລົບ</button>` : ""}
          </div>
        </div>
        ${m.reply ? `<div class="msg-reply-ref">↳ ${escapeHtml(m.reply.sender)}: ${escapeHtml(m.reply.text)}</div>` : ""}
        ${isEditing ? `
          <form class="inline-edit-form" onsubmit="mdc.saveEditMessage(event, '${m.id}')">
            <input id="edit-msg-input" type="text" value="${escapeHtml(m.text)}" required />
            <button type="submit" class="btn-small" style="background:var(--accent);color:#05261c;">ບັນທຶກ</button>
            <button type="button" class="btn-small" onclick="mdc.cancelEditMessage()">ຍົກເລີກ</button>
          </form>` : `<div>${escapeHtml(m.text)}</div>`}
        <div class="msg-actions">
          ${reacts}
          <button type="button" class="react-btn hover-only" onclick="mdc.toggleReaction('${m.id}','👍')">+👍</button>
          <button type="button" class="react-btn hover-only" onclick="mdc.toggleReaction('${m.id}','🔥')">+🔥</button>
        </div>
      </div>
    `;
  }).join("");

  return `
    <section id="chat-messages" class="chat-feed">${feedHtml || `<div class="stage-sub">ຍັງບໍ່ມີຂໍ້ຄວາມໃນຫ້ອງນີ້</div>`}</section>
    ${state.replyTo ? `<div class="reply-banner"><span>ຕອບກັບ <strong>${escapeHtml(state.replyTo.sender)}</strong>: ${escapeHtml(state.replyTo.text)}</span><button type="button" class="btn-small" onclick="mdc.clearReply()">✕</button></div>` : ""}
    <form class="chat-input-bar" onsubmit="mdc.sendChatMessage(event)">
      <input id="chat-input" type="text" placeholder="ພິມຂໍ້ຄວາມ..." autocomplete="off" />
      <button type="submit">ສົ່ງ</button>
    </form>
  `;
}