import { escapeHtml, nowTime, initials, handleToPeerId, peerIdToHandle, peerIdToShortHandle, showToast } from "../../app/utils.js";
import { state, notify, saveFriends, isPeerBlocked } from "../../app/store.js";
import { openConfirmModal } from "../../components/confirmModal.js";
import { startCall, hangUp, closeDataForPeer } from "../../services/peer.service.js";

export function openFriendsView() {
  state.viewMode = "friends";
  notify();
}

export function setFriendTab(tab) {
  state.friendTab = tab;
  notify();
}

export function addFriend(event) {
  event.preventDefault();
  const name = document.getElementById("friend-name-input").value.trim();
  const rawHandle = document.getElementById("friend-handle-input").value.trim();
  const peerId = handleToPeerId(rawHandle);
  if (!name || !peerId) return showToast("ກະລຸນາໃສ່ຊື່ໝູ່ ແລະ ຊື່ໂທ (ເຊັ່ນ leo ຫຼື leo@mdc.http)");
  if (state.friends.some(f => f.peerId === peerId)) return showToast("ໝູ່ຄົນນີ້ມີໃນລາຍຊື່ແລ້ວ");

  state.friends.unshift({
    id: "fr_" + Date.now(), name, peerId, email: peerIdToHandle(peerId), blocked: false, addedAt: nowTime()
  });
  saveFriends();
  showToast("✓ ເພີ່ມໝູ່ " + name + " ແລ້ວ");
  notify();
}

export function quickAddCurrentRemoteFriend() {
  const rawTarget = state.remotePeerId || state.syncedPeerId || (document.getElementById("remote-id-input")?.value.trim() || "");
  const targetPeerId = handleToPeerId(rawTarget);
  if (!targetPeerId) return showToast("ກະລຸນາພິມຊື່ໂທຂອງໝູ່ກ່ອນ (ເຊັ່ນ leo@mdc.http)");
  if (state.friends.some(f => f.peerId === targetPeerId)) return showToast("ໝູ່ຄົນນີ້ຢູ່ໃນລາຍຊື່ແລ້ວ");

  const defaultName = state.remoteDisplayName || state.syncedPeerName || peerIdToShortHandle(targetPeerId);
  const name = prompt("ຕັ້ງຊື່ໃຫ້ໝູ່ຄົນນີ້:", defaultName);
  if (!name || !name.trim()) return;

  state.friends.unshift({
    id: "fr_" + Date.now(), name: name.trim(), peerId: targetPeerId,
    email: peerIdToHandle(targetPeerId), blocked: false, addedAt: nowTime()
  });
  saveFriends();
  showToast("✓ ບັນທຶກ " + name.trim() + " ເປັນໝູ່ແລ້ວ");
  notify();
}

export function callFriendByHandle(rawHandleOrPeerId) {
  const peerId = handleToPeerId(rawHandleOrPeerId);
  if (!peerId) return showToast("ຊື່ໂທບໍ່ຖືກຕ້ອງ");
  if (isPeerBlocked(peerId)) return showToast("ໝູ່ຄົນນີ້ຖືກ Block ຢູ່ — ກະລຸນາປົດ Block ກ່ອນໂທ");

  const voiceCh = state.channels.find(c => c.id === state.connectedVoiceChannelId && c.type === "voice")
    || state.channels.find(c => c.type === "voice");
  if (voiceCh) {
    state.viewMode = "channel";
    state.activeChannelId = voiceCh.id;
    state.connectedVoiceChannelId = voiceCh.id;
    notify();
  }
  startCall(rawHandleOrPeerId);
}

export function confirmCallFriend(friendId) {
  const f = state.friends.find(x => x.id === friendId);
  if (!f) return;
  if (f.blocked) return showToast("ໝູ່ຄົນນີ້ຖືກ Block ຢູ່");
  openConfirmModal({
    icon: "📞",
    title: "ຢືນຢັນການໂທຫາໝູ່",
    message: `ຕ້ອງການໂທຫາ "${f.name}" (${f.email || peerIdToHandle(f.peerId)}) ດຽວນີ້ບໍ່?`,
    confirmText: "📞 ໂທເລີຍ",
    variant: "accent",
    onConfirm: () => callFriendByHandle(f.peerId)
  });
}

export function removeFriend(friendId) {
  const f = state.friends.find(x => x.id === friendId);
  if (!f) return;
  openConfirmModal({
    icon: "🗑️",
    title: "ຢືນຢັນການລົບໝູ່",
    message: `ຕ້ອງການລົບ "${f.name}" (${f.email || peerIdToHandle(f.peerId)}) ອອກຈາກລາຍຊື່ໝູ່ແທ້ບໍ່?`,
    confirmText: "🗑️ ລົບໝູ່",
    variant: "danger",
    onConfirm: () => {
      state.friends = state.friends.filter(x => x.id !== friendId);
      saveFriends();
      showToast("🗑️ ລົບ " + f.name + " ແລ້ວ");
      notify();
    }
  });
}

export function toggleBlockFriend(friendId) {
  const f = state.friends.find(x => x.id === friendId);
  if (!f) return;
  const willBlock = !f.blocked;
  openConfirmModal({
    icon: willBlock ? "🚫" : "✅",
    title: willBlock ? "ຢືນຢັນການ Block ໝູ່" : "ຢືນຢັນການປົດ Block",
    message: willBlock
      ? `ຕ້ອງການ Block "${f.name}" ແທ້ບໍ່? ລະບົບຈະຕັດສາຍທັນທີ ແລະ ບລັອກສາຍໂທເຂົ້າຈາກບັນຊີນີ້ອັດຕະໂນມັດ.`
      : `ຕ້ອງການປົດ Block ໃຫ້ "${f.name}" ເພື່ອກັບມາໂທ ແລະ ຊິ້ງແຊັດໄດ້ອີກຄັ້ງບໍ່?`,
    confirmText: willBlock ? "🚫 ຢືນຢັນ Block" : "✅ ປົດ Block",
    variant: willBlock ? "danger" : "accent",
    onConfirm: () => {
      f.blocked = willBlock;
      saveFriends();
      if (f.blocked) {
        if (state.inCall && state.remotePeerId === f.peerId) hangUp();
        closeDataForPeer(f.peerId);
        showToast("🚫 ບລັອກ " + f.name + " ແລ້ວ");
      } else {
        showToast("✓ ປົດ Block " + f.name + " ແລ້ວ");
      }
      notify();
    }
  });
}

export function renderFriendsViewHtml() {
  const list = state.friends.filter(f => state.friendTab === "blocked" ? f.blocked : !f.blocked);
  return `
    <div class="friends-layout">
      <form class="add-friend-card" onsubmit="mdc.addFriend(event)">
        <strong style="font-size:14px;">➕ ເພີ່ມໝູ່ໃໝ່ (ໃຊ້ຊື່ @mdc.http ຖາວອນ)</strong>
        <div class="add-friend-row">
          <input id="friend-name-input" type="text" placeholder="ຊື່ສະແດງ (ເຊັ່ນ Leo)" required />
          <input id="friend-handle-input" type="text" placeholder="ຊື່ໂທ (ເຊັ່ນ leo ຫຼື leo@mdc.http)" required />
          <button type="submit">ບັນທຶກໝູ່</button>
        </div>
      </form>

      ${list.map(f => `
        <div class="friend-card">
          <div class="friend-info">
            <div class="friend-avatar">${escapeHtml(initials(f.name))}</div>
            <div>
              <strong>${escapeHtml(f.name)} ${f.blocked ? '<span class="badge" style="color:#fca5a5;">Blocked</span>' : ""}</strong>
              <div class="user-email-mini">${escapeHtml(f.email || peerIdToHandle(f.peerId))}</div>
            </div>
          </div>
          <div class="friend-actions">
            ${!f.blocked ? `<button type="button" onclick="mdc.confirmCallFriend('${f.id}')">📞 ໂທຫາ</button>` : ""}
            ${!f.blocked ? `<button type="button" class="btn-small" onclick="mdc.connectDataChannel('${escapeHtml(f.peerId)}')">💬 ຊິ້ງແຊັດ</button>` : ""}
            <button type="button" class="btn-small" onclick="mdc.toggleBlockFriend('${f.id}')">${f.blocked ? "ປົດ Block" : "🚫 Block"}</button>
            <button type="button" class="btn-small btn-danger-soft" onclick="mdc.removeFriend('${f.id}')">🗑️ ລົບໝູ່</button>
          </div>
        </div>
      `).join("") || `<div class="stage-sub">${state.friendTab === "blocked" ? "ຍັງບໍ່ມີລາຍຊື່ທີ່ຖືກ Block" : "ຍັງບໍ່ມີໝູ່ໃນລາຍຊື່ — ເພີ່ມຊື່ @mdc.http ຂອງໝູ່ດ້ານເທິງໄດ້ເລີຍ"}</div>`}
    </div>
  `;
}