import { handleToPeerId, peerIdToShortHandle, showToast } from "../app/utils.js";
import { state, notify, saveMessages, savePosts, isPeerBlocked, getFriendNameByPeer } from "../app/store.js";

let peer = null;
let dataConn = null;
let localAudioStream = null;
let cameraStream = null;
let remoteMediaStream = null;
let currentCall = null;
let audioCtx = null;
let idRetryCount = 0;

function mergeById(localArr, remoteArr) {
  const map = new Map();
  (localArr || []).forEach(item => map.set(item.id, item));
  (remoteArr || []).forEach(item => { if (!map.has(item.id)) map.set(item.id, item); });
  return Array.from(map.values());
}

export function sendData(payload) {
  if (dataConn && dataConn.open) {
    try { dataConn.send(payload); } catch (e) { console.warn("Data send error:", e); }
  }
}

export function closeDataForPeer(peerId) {
  if (dataConn && dataConn.peer === peerId) {
    dataConn.close();
    dataConn = null;
  }
}

export function connectDataChannel(targetPeerId) {
  if (!peer || !targetPeerId || targetPeerId === state.myPeerId) return;
  if (dataConn && dataConn.open && dataConn.peer === targetPeerId) return;
  if (dataConn) { try { dataConn.close(); } catch {} }
  const conn = peer.connect(targetPeerId, {
    reliable: true,
    metadata: { name: state.users.me.name, email: state.users.me.email }
  });
  setupDataConnection(conn);
}

function setupDataConnection(conn) {
  if (isPeerBlocked(conn.peer)) { conn.close(); return; }
  dataConn = conn;

  conn.on("open", () => {
    state.syncedPeerId = conn.peer;
    state.syncedPeerName = conn.metadata?.name || getFriendNameByPeer(conn.peer);
    showToast("🟢 ຊິ້ງແຊັດ & ໂພສກັບ " + state.syncedPeerName + " ແລ້ວ");
    sendData({
      type: "hello_sync",
      name: state.users.me.name,
      email: state.users.me.email,
      cameraOn: state.isCameraOn,
      messagesByChannel: state.messagesByChannel,
      postsByChannel: state.postsByChannel
    });
    notify();
  });

  conn.on("data", handleIncomingData);

  conn.on("close", () => {
    if (dataConn === conn) {
      dataConn = null;
      state.syncedPeerId = "";
      state.syncedPeerName = "";
      state.isRemoteCameraOn = false;
      notify();
    }
  });
}

function handleIncomingData(data) {
  if (!data || !data.type) return;

  if (data.type === "hello_sync") {
    if (data.name) {
      state.syncedPeerName = data.name;
      if (state.remotePeerId === state.syncedPeerId) state.remoteDisplayName = data.name;
    }
    state.isRemoteCameraOn = !!data.cameraOn;
    if (data.messagesByChannel) {
      Object.entries(data.messagesByChannel).forEach(([chId, list]) => {
        state.messagesByChannel[chId] = mergeById(state.messagesByChannel[chId], list);
      });
      saveMessages();
    }
    if (data.postsByChannel) {
      Object.entries(data.postsByChannel).forEach(([chId, list]) => {
        state.postsByChannel[chId] = mergeById(state.postsByChannel[chId], list);
      });
      savePosts();
    }
    notify();
    return;
  }

  if (data.type === "video_state") {
    state.isRemoteCameraOn = !!data.active;
    notify();
    return;
  }

  if (data.type === "chat_new") {
    const list = state.messagesByChannel[data.channelId] || [];
    if (!list.some(m => m.id === data.message.id)) {
      list.push(data.message);
      state.messagesByChannel[data.channelId] = list;
      saveMessages();
      notify();
    }
  } else if (data.type === "chat_edit") {
    const msg = (state.messagesByChannel[data.channelId] || []).find(m => m.id === data.msgId);
    if (msg) { msg.text = data.text; msg.edited = true; saveMessages(); notify(); }
  } else if (data.type === "chat_delete") {
    const list = state.messagesByChannel[data.channelId] || [];
    state.messagesByChannel[data.channelId] = list.filter(m => m.id !== data.msgId);
    saveMessages();
    notify();
  } else if (data.type === "chat_react") {
    const msg = (state.messagesByChannel[data.channelId] || []).find(m => m.id === data.msgId);
    if (msg) { msg.reactions[data.emoji] = (msg.reactions[data.emoji] || 0) + 1; saveMessages(); notify(); }
  } else if (data.type === "post_new") {
    const list = state.postsByChannel[data.channelId] || [];
    if (!list.some(p => p.id === data.post.id)) {
      list.unshift(data.post);
      state.postsByChannel[data.channelId] = list;
      savePosts();
      notify();
    }
  } else if (data.type === "post_edit") {
    const post = (state.postsByChannel[data.channelId] || []).find(p => p.id === data.postId);
    if (post) {
      post.title = data.title; post.body = data.body; post.tag = data.tag; post.imageUrl = data.imageUrl; post.edited = true;
      savePosts(); notify();
    }
  } else if (data.type === "post_delete") {
    const list = state.postsByChannel[data.channelId] || [];
    state.postsByChannel[data.channelId] = list.filter(p => p.id !== data.postId);
    savePosts();
    notify();
  } else if (data.type === "post_like") {
    const post = (state.postsByChannel[data.channelId] || []).find(p => p.id === data.postId);
    if (post) { post.likes = Math.max(0, (post.likes || 0) + data.delta); savePosts(); notify(); }
  } else if (data.type === "post_comment") {
    const post = (state.postsByChannel[data.channelId] || []).find(p => p.id === data.postId);
    if (post) { post.comments.push(data.comment); savePosts(); notify(); }
  }
}

function createDummyVideoTrack() {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 2; canvas.height = 2;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, 2, 2);
    const track = canvas.captureStream(1).getVideoTracks()[0];
    if (track) track.enabled = false;
    return track;
  } catch { return null; }
}

function updateSpeakingClasses() {
  document.getElementById("tile-local")?.classList.toggle("speaking", state.isLocalSpeaking);
  document.getElementById("tile-remote")?.classList.toggle("speaking", state.isRemoteSpeaking);
  document.getElementById("mini-avatar-local")?.classList.toggle("speaking", state.isLocalSpeaking);
}

function startSpeakingMonitor(stream, isLocal) {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
    const source = audioCtx.createMediaStreamSource(stream);
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    source.connect(analyser);
    const data = new Uint8Array(analyser.frequencyBinCount);

    const interval = setInterval(() => {
      if (!stream.active) { clearInterval(interval); return; }
      analyser.getByteFrequencyData(data);
      const avg = data.reduce((a, b) => a + b, 0) / data.length;
      const speaking = avg > 18 && (isLocal ? !state.isMuted : !state.isDeafened);
      const prev = isLocal ? state.isLocalSpeaking : state.isRemoteSpeaking;
      if (speaking !== prev) {
        if (isLocal) state.isLocalSpeaking = speaking;
        else state.isRemoteSpeaking = speaking;
        updateSpeakingClasses();
      }
    }, 120);
  } catch {}
}

export function applyAudioTrackStates() {
  if (!localAudioStream) return;
  const track = localAudioStream.getAudioTracks()[0];
  if (track) track.enabled = state.isPTT ? (!state.isMuted && state.pttPressed) : !state.isMuted;
}

async function buildLocalCallStream() {
  localAudioStream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
  });
  const tracks = [...localAudioStream.getAudioTracks()];
  if (state.isCameraOn && cameraStream?.getVideoTracks()[0]) {
    tracks.push(cameraStream.getVideoTracks()[0]);
  } else {
    const dummy = createDummyVideoTrack();
    if (dummy) tracks.push(dummy);
  }
  applyAudioTrackStates();
  startSpeakingMonitor(localAudioStream, true);
  return new MediaStream(tracks);
}

export async function toggleCamera() {
  if (!state.isCameraOn) {
    try {
      cameraStream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 360 } } });
      const camTrack = cameraStream.getVideoTracks()[0];
      state.isCameraOn = true;
      if (currentCall?.peerConnection) {
        const sender = currentCall.peerConnection.getSenders().find(s => s.track?.kind === "video");
        if (sender) await sender.replaceTrack(camTrack);
      }
      sendData({ type: "video_state", active: true });
      notify();
    } catch (err) {
      showToast("ບໍ່ສາມາດເປີດກ້ອງໄດ້: " + err.message);
    }
  } else {
    if (cameraStream) { cameraStream.getTracks().forEach(t => t.stop()); cameraStream = null; }
    state.isCameraOn = false;
    if (currentCall?.peerConnection) {
      const sender = currentCall.peerConnection.getSenders().find(s => s.track?.kind === "video");
      const dummy = createDummyVideoTrack();
      if (sender && dummy) await sender.replaceTrack(dummy);
    }
    sendData({ type: "video_state", active: false });
    notify();
  }
}

export function attachMediaStreamsToUI() {
  const localVid = document.getElementById("local-video");
  if (localVid && state.isCameraOn && cameraStream) {
    if (localVid.srcObject !== cameraStream) localVid.srcObject = cameraStream;
    localVid.play().catch(() => {});
  }
  const remoteVid = document.getElementById("remote-video");
  if (remoteVid && state.isRemoteCameraOn && remoteMediaStream) {
    if (remoteVid.srcObject !== remoteMediaStream) remoteVid.srcObject = remoteMediaStream;
    remoteVid.play().catch(() => {});
  }
}

function setupCallEvents(call) {
  currentCall = call;
  state.inCall = true;
  state.remotePeerId = call.peer;
  notify();

  call.on("stream", remoteStream => {
    remoteMediaStream = remoteStream;
    const audioEl = document.getElementById("remote-audio");
    if (audioEl) {
      audioEl.srcObject = remoteStream;
      audioEl.muted = state.isDeafened;
      audioEl.volume = 1.0;
      audioEl.play().catch(() => {});
    }
    startSpeakingMonitor(remoteStream, false);
    state.callStatus = "🟢 ກຳລັງໂທກັບ " + getFriendNameByPeer(call.peer);
    notify();
  });

  call.on("close", () => resetCallUI(true));
}

export function initPeer(customIdOverride = null) {
  if (peer && !peer.destroyed) peer.destroy();
  const desiredId = customIdOverride || handleToPeerId(state.users.me.email);

  peer = new window.Peer(desiredId || undefined, {
    config: {
      iceServers: [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" }
      ]
    }
  });

  peer.on("open", id => {
    idRetryCount = 0;
    state.myPeerId = id;
    state.callStatus = "🟢 ພ້ອມໂທສຽງ/ວິດີໂອ (ຊື່ໂທ: " + peerIdToShortHandle(id) + ")";
    notify();
  });

  peer.on("connection", conn => setupDataConnection(conn));

  peer.on("disconnected", () => {
    state.callStatus = "⚠️ ສັນຍານຫຼຸດ — ກຳລັງເຊື່ອມຕໍ່ໃໝ່...";
    notify();
    setTimeout(() => { if (peer && !peer.destroyed) peer.reconnect(); }, 2000);
  });

  peer.on("error", err => {
    if (err.type === "unavailable-id") {
      idRetryCount++;
      if (idRetryCount <= 2) {
        state.callStatus = "⏳ ກຳລັງຈອງຊື່ໂທຄືນ...";
        notify();
        setTimeout(() => initPeer(desiredId), 2200);
      } else {
        initPeer(desiredId + "-" + Math.floor(100 + Math.random() * 900));
      }
      return;
    }
    if (err.type === "peer-unavailable") {
      state.callStatus = "✕ ບໍ່ພົບຄູ່ສາຍ (ໝູ່ອາດຍັງບໍ່ໄດ້ເປີດໜ້າເວັບ)";
      resetCallUI(false);
      return;
    }
    state.callStatus = "Error: " + err.type;
    notify();
  });

  peer.on("call", async call => {
    if (isPeerBlocked(call.peer)) {
      call.close();
      state.callStatus = "🚫 ບລັອກສາຍເຂົ້າຈາກ " + getFriendNameByPeer(call.peer);
      notify();
      return;
    }
    try {
      state.remotePeerId = call.peer;
      state.remoteDisplayName = call.metadata?.name || peerIdToShortHandle(call.peer);
      state.callStatus = "ກຳລັງຮັບສາຍຈາກ " + getFriendNameByPeer(call.peer) + "...";
      if (!state.connectedVoiceChannelId) {
        const firstVoice = state.channels.find(c => c.type === "voice");
        if (firstVoice) state.connectedVoiceChannelId = firstVoice.id;
      }
      notify();
      const stream = await buildLocalCallStream();
      call.answer(stream);
      setupCallEvents(call);
      connectDataChannel(call.peer);
    } catch (err) {
      showToast("ບໍ່ສາມາດເປີດໄມໄດ້: " + err.message);
    }
  });
}

export async function startCall(rawTarget) {
  const targetPeerId = handleToPeerId(rawTarget);
  if (!targetPeerId) return showToast("ຮູບແບບຊື່ໂທບໍ່ຖືກຕ້ອງ");
  if (targetPeerId === state.myPeerId) return showToast("ບໍ່ສາມາດໂທຫາຊື່ຂອງຕົວເອງໄດ້");
  if (isPeerBlocked(targetPeerId)) return showToast("ໝູ່ຄົນນີ້ຖືກ Block ຢູ່");

  const activeCh = state.channels.find(c => c.id === state.activeChannelId);
  if (activeCh && activeCh.type === "voice") state.connectedVoiceChannelId = activeCh.id;

  try {
    state.remotePeerId = targetPeerId;
    state.remoteDisplayName = getFriendNameByPeer(targetPeerId);
    state.callStatus = "ກຳລັງໂທຫາ " + state.remoteDisplayName + "...";
    notify();

    connectDataChannel(targetPeerId);
    const stream = await buildLocalCallStream();
    const call = peer.call(targetPeerId, stream, {
      metadata: { name: state.users.me.name, email: state.users.me.email }
    });
    setupCallEvents(call);
  } catch (err) {
    showToast("ບໍ່ສາມາດເປີດໄມໄດ້: " + err.message);
  }
}

export function hangUp() {
  if (currentCall) currentCall.close();
  resetCallUI(true);
}

export function resetCallUI(resetStatus = true) {
  if (localAudioStream) { localAudioStream.getTracks().forEach(t => t.stop()); localAudioStream = null; }
  remoteMediaStream = null;
  currentCall = null;
  state.inCall = false;
  state.remotePeerId = null;
  state.remoteDisplayName = "";
  state.isLocalSpeaking = false;
  state.isRemoteSpeaking = false;
  state.isRemoteCameraOn = false;
  if (resetStatus) state.callStatus = "🟢 ພ້ອມໂທສຽງ/ວິດີໂອ (ຊື່ໂທ: " + peerIdToShortHandle(state.myPeerId) + ")";
  notify();
}

export function leaveVoiceMedia() {
  if (currentCall) currentCall.close();
  if (localAudioStream) { localAudioStream.getTracks().forEach(t => t.stop()); localAudioStream = null; }
  if (cameraStream) { cameraStream.getTracks().forEach(t => t.stop()); cameraStream = null; }
  remoteMediaStream = null;
  currentCall = null;
  state.inCall = false;
  state.isCameraOn = false;
  state.isRemoteCameraOn = false;
  state.remotePeerId = null;
  state.remoteDisplayName = "";
  state.isLocalSpeaking = false;
  state.isRemoteSpeaking = false;
  state.connectedVoiceChannelId = null;
  state.callStatus = "ອອກຈາກຫ້ອງສຽງແລ້ວ";
  notify();
}

export function destroyPeer() {
  leaveVoiceMedia();
  if (dataConn) { dataConn.close(); dataConn = null; }
  if (peer) { peer.destroy(); peer = null; }
  state.myPeerId = "";
  state.syncedPeerId = "";
  state.syncedPeerName = "";
}

export function toggleMute() { state.isMuted = !state.isMuted; applyAudioTrackStates(); notify(); }
export function toggleDeafen() {
  state.isDeafened = !state.isDeafened;
  const el = document.getElementById("remote-audio");
  if (el) el.muted = state.isDeafened;
  notify();
}
export function togglePTT() { state.isPTT = !state.isPTT; state.pttPressed = false; applyAudioTrackStates(); notify(); }
export function setPttPressed(pressed) { state.pttPressed = pressed; applyAudioTrackStates(); }

window.addEventListener("beforeunload", () => {
  if (peer && !peer.destroyed) peer.destroy();
});