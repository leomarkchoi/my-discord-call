import "./styles/tokens.css";
import "./styles/app.css";

import { state, subscribe, applyFontPreset, notify } from "./app/store.js";
import { closeConfirmModal } from "./components/confirmModal.js";
import {
  initPeer, hangUp, toggleMute, toggleDeafen, togglePTT, toggleCamera,
  connectDataChannel, setPttPressed
} from "./services/peer.service.js";
import {
  getSession, applySessionToState, switchAuthTab, updateEmailPreview,
  handleLogin, handleRegister, confirmLogout, openAuthLogModal, renderAuthGateHtml
} from "./features/auth/auth.feature.js";
import {
  selectChannel, joinVoiceChannel, leaveVoiceChannel, addChannel, deleteChannel
} from "./features/channels/channels.feature.js";
import {
  openFriendsView, setFriendTab, addFriend, quickAddCurrentRemoteFriend,
  confirmCallFriend, removeFriend, toggleBlockFriend
} from "./features/friends/friends.feature.js";
import {
  sendChatMessage, startEditMessage, cancelEditMessage, saveEditMessage,
  deleteChatMessage, setReplyTo, clearReply, toggleReaction
} from "./features/chat/chat.feature.js";
import {
  createPost, startEditPost, cancelEditPost, saveEditPost,
  deletePost, toggleLikePost, addComment, setPostTagFilter
} from "./features/forum/forum.feature.js";
import {
  copyMyHandle, copyInviteLink, acceptInviteCall, dismissInvite,
  confirmStartCall, toggleVoiceChatDrawer
} from "./features/voice/voice.feature.js";
import { renderWorkspaceHtml, postRenderWorkspace } from "./layouts/workspace.js";

// ລວມ Action Registry ໃຫ້ Template ຮຽກໃຊ້ຢ່າງເປັນລະບຽບ
window.mdc = {
  switchAuthTab, updateEmailPreview, handleLogin, handleRegister, confirmLogout, openAuthLogModal,
  selectChannel, joinVoiceChannel, leaveVoiceChannel, addChannel, deleteChannel,
  openFriendsView, setFriendTab, addFriend, quickAddCurrentRemoteFriend, confirmCallFriend, removeFriend, toggleBlockFriend,
  sendChatMessage, startEditMessage, cancelEditMessage, saveEditMessage, deleteChatMessage, setReplyTo, clearReply, toggleReaction,
  createPost, startEditPost, cancelEditPost, saveEditPost, deletePost, toggleLikePost, addComment, setPostTagFilter,
  copyMyHandle, copyInviteLink, acceptInviteCall, dismissInvite, confirmStartCall, toggleVoiceChatDrawer,
  hangUp, toggleMute, toggleDeafen, togglePTT, toggleCamera, connectDataChannel,
  changeFont(preset) { applyFontPreset(preset); notify(); }
};

function renderApp() {
  const app = document.getElementById("app");
  if (!app) return;

  // ຮັກສາຂໍ້ຄວາມທີ່ກຳລັງພິມຢູ່ບໍ່ໃຫ້ຫາຍເມື່ອມີ Sync ຈາກໝູ່ເຂົ້າມາ
  const activeEl = document.activeElement;
  const focusState = (activeEl && activeEl.id && (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA"))
    ? { id: activeEl.id, value: activeEl.value, start: activeEl.selectionStart, end: activeEl.selectionEnd }
    : null;

  const session = getSession();
  if (!session) {
    app.innerHTML = renderAuthGateHtml();
  } else {
    app.innerHTML = renderWorkspaceHtml();
    postRenderWorkspace();
  }

  if (focusState) {
    const restored = document.getElementById(focusState.id);
    if (restored) {
      restored.value = focusState.value;
      restored.focus();
      try { restored.setSelectionRange(focusState.start, focusState.end); } catch {}
    }
  }
}

window.addEventListener("keydown", e => {
  if (e.key === "Escape") { closeConfirmModal(); return; }
  const tag = document.activeElement?.tagName;
  if (state.isPTT && e.code === "Space" && tag !== "INPUT" && tag !== "TEXTAREA") {
    e.preventDefault();
    setPttPressed(true);
  }
});

window.addEventListener("keyup", e => {
  if (state.isPTT && e.code === "Space") setPttPressed(false);
});

// Boot
applyFontPreset(state.fontPreset);
subscribe(renderApp);

const existingSession = getSession();
if (existingSession) {
  applySessionToState(existingSession);
  initPeer();
}
renderApp();