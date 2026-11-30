import { peerIdToShortHandle } from "./utils.js";

export const KEYS = {
  FONT: "mdc_font_preset_v1",
  PREFS: "discall_ui_prefs_v1",
  USERS: "mdc_users_v1",
  SESSION: "mdc_current_session_v1",
  AUTH_LOGS: "mdc_auth_logs_v1",
  FRIENDS: "mdc_friends_v1",
  CHANNELS: "mdc_channels_v1",
  MESSAGES: "mdc_messages_v2",
  POSTS: "mdc_posts_v2"
};

export const FONT_PRESETS = {
  eng_somvang: "'Inter', 'Lao Somvang', 'Noto Sans Lao', system-ui, sans-serif",
  somvang_only: "'Lao Somvang', 'Noto Sans Lao', sans-serif",
  noto_lao: "'Inter', 'Noto Sans Lao', system-ui, sans-serif"
};

const DEFAULT_CHANNELS = [
  { id: "ch_text_general", type: "text", parentId: null, name: "ແຊັດທົ່ວໄປ", desc: "ສົນທະນາທົ່ວໄປໃນທີມ", neededJoinPower: 0 },
  { id: "ch_text_dev", type: "text", parentId: null, name: "dev-chat", desc: "ແລກປ່ຽນໂຄ້ດ ແລະ ແຈ້ງບັກ", neededJoinPower: 0 },
  { id: "ch_post_news", type: "post", parentId: null, name: "ປະກາດ-ໂພສ", desc: "ໂພສຂ່າວສານ, ອັບເດດ ແລະ ຄອມເມັ້ນ", neededJoinPower: 0 },
  { id: "ch_voice_general", type: "voice", parentId: null, name: "General Voice", desc: "ຫ້ອງໂທສຽງ & ວິດີໂອຫຼັກ", neededJoinPower: 0 },
  { id: "ch_voice_game", type: "voice", parentId: "ch_voice_general", name: "Game", desc: "ຫ້ອງຍ່ອຍເກມ", neededJoinPower: 0 },
  { id: "ch_voice_squad1", type: "voice", parentId: null, name: "Squad 1", desc: "ຫ້ອງທີມ (Join Power 10)", neededJoinPower: 10 },
  { id: "ch_voice_sub_a", type: "voice", parentId: "ch_voice_squad1", name: "Sub-channel A", desc: "ຫ້ອງຍ່ອຍຍຸດທະວິທີ (Join Power 25)", neededJoinPower: 25 }
];

const DEFAULT_MESSAGES = {
  ch_text_general: [{ id: "m_welcome_1", sender: "System", senderEmail: "", time: "09:00", text: "ຍິນດີຕ້ອນຮັບສູ່ Discall v0.7 (Modular Architecture)", reply: null, reactions: { "👍": 1 }, edited: false }],
  ch_voice_general: [{ id: "m_welcome_2", sender: "System", senderEmail: "", time: "09:00", text: "ແຊັດຍ່ອຍປະຈຳຫ້ອງ General Voice", reply: null, reactions: {}, edited: false }]
};

const DEFAULT_POSTS = {
  ch_post_news: [{
    id: "p_v07_welcome", author: "System", authorEmail: "", time: "ມື້ນີ້", tag: "ອັບເດດ",
    title: "Discall v0.7 — ໂຄງສ້າງ Modular (Phase 1)",
    body: "ແຍກໂຄ້ດອອກເປັນ Modules (auth, channels, voice, chat, forum, friends, peer.service) ພ້ອມຕໍ່ຍອດສູ່ Backend API ໃນ Phase 2.",
    imageUrl: "", likes: 1, likedByMe: false, edited: false, comments: []
  }]
};

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) ?? structuredClone(fallback)) : structuredClone(fallback);
  } catch {
    return structuredClone(fallback);
  }
}

const savedPrefs = loadJson(KEYS.PREFS, { voiceChatOpen: true });
const initialCallParam = new URLSearchParams(window.location.search).get("call");

export const state = {
  version: "0.7.0",
  viewMode: "channel",
  friendTab: "all",
  activeChannelId: "ch_voice_general",
  connectedVoiceChannelId: null,
  voiceChatOpen: savedPrefs.voiceChatOpen ?? true,
  fontPreset: localStorage.getItem(KEYS.FONT) || "eng_somvang",
  replyTo: null,
  editingMessageId: null,
  editingPostId: null,
  activePostTag: "All",
  isMuted: false,
  isDeafened: false,
  isPTT: false,
  pttPressed: false,
  isCameraOn: false,
  isRemoteCameraOn: false,
  isLocalSpeaking: false,
  isRemoteSpeaking: false,
  callStatus: "ກຳລັງຈອງຊື່ໂທ...",
  inCall: false,
  myPeerId: "",
  remotePeerId: null,
  remoteDisplayName: "",
  syncedPeerId: "",
  syncedPeerName: "",
  pendingInvite: initialCallParam ? initialCallParam.trim() : "",
  channels: loadJson(KEYS.CHANNELS, DEFAULT_CHANNELS),
  friends: loadJson(KEYS.FRIENDS, []),
  users: { me: { id: "me", name: "You", email: "", joinPower: 50, movePower: 50 } },
  messagesByChannel: loadJson(KEYS.MESSAGES, DEFAULT_MESSAGES),
  postsByChannel: loadJson(KEYS.POSTS, DEFAULT_POSTS)
};

const listeners = new Set();
export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export function notify() {
  listeners.forEach(fn => fn(state));
}

export function applyFontPreset(presetKey) {
  state.fontPreset = presetKey in FONT_PRESETS ? presetKey : "eng_somvang";
  document.documentElement.style.setProperty("--app-font", FONT_PRESETS[state.fontPreset]);
  localStorage.setItem(KEYS.FONT, state.fontPreset);
}

export function savePrefs() { localStorage.setItem(KEYS.PREFS, JSON.stringify({ voiceChatOpen: state.voiceChatOpen })); }
export function saveChannels() { localStorage.setItem(KEYS.CHANNELS, JSON.stringify(state.channels)); }
export function saveFriends() { localStorage.setItem(KEYS.FRIENDS, JSON.stringify(state.friends)); }
export function saveMessages() { localStorage.setItem(KEYS.MESSAGES, JSON.stringify(state.messagesByChannel)); }
export function savePosts() { localStorage.setItem(KEYS.POSTS, JSON.stringify(state.postsByChannel)); }

export function isPeerBlocked(peerId) {
  return state.friends.some(f => f.peerId === peerId && f.blocked);
}

export function getFriendNameByPeer(peerId) {
  const f = state.friends.find(x => x.peerId === peerId);
  if (f) return f.name;
  if (state.remotePeerId === peerId && state.remoteDisplayName) return state.remoteDisplayName;
  if (state.syncedPeerId === peerId && state.syncedPeerName) return state.syncedPeerName;
  return peerIdToShortHandle(peerId) || "Remote";
}