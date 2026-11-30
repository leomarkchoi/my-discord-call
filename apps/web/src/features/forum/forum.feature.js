import { escapeHtml, nowTime, showToast } from "../../app/utils.js";
import { state, notify, savePosts } from "../../app/store.js";
import { openConfirmModal } from "../../components/confirmModal.js";
import { sendData } from "../../services/peer.service.js";

export function createPost(event) {
  event.preventDefault();
  const title = document.getElementById("post-title").value.trim();
  const body = document.getElementById("post-body").value.trim();
  const tag = document.getElementById("post-tag").value;
  const imageUrl = document.getElementById("post-img").value.trim();
  if (!title || !body) return showToast("ກະລຸນາໃສ່ຫົວຂໍ້ ແລະ ເນື້ອຫາໂພສ");

  const post = {
    id: "p_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
    author: state.users.me.name,
    authorEmail: state.users.me.email,
    time: nowTime(),
    tag, title, body, imageUrl,
    likes: 0, likedByMe: false, edited: false, comments: []
  };
  const list = state.postsByChannel[state.activeChannelId] || [];
  list.unshift(post);
  state.postsByChannel[state.activeChannelId] = list;
  savePosts();
  sendData({ type: "post_new", channelId: state.activeChannelId, post });
  notify();
}

export function startEditPost(postId) { state.editingPostId = postId; notify(); }
export function cancelEditPost() { state.editingPostId = null; notify(); }

export function saveEditPost(event, postId) {
  event.preventDefault();
  const post = (state.postsByChannel[state.activeChannelId] || []).find(p => p.id === postId);
  if (!post) return;
  const title = document.getElementById("edit-post-title").value.trim();
  const body = document.getElementById("edit-post-body").value.trim();
  const tag = document.getElementById("edit-post-tag").value;
  const imageUrl = document.getElementById("edit-post-img").value.trim();
  if (!title || !body) return showToast("ຫົວຂໍ້ ແລະ ເນື້ອຫາຫ້າມວ່າງ");

  post.title = title; post.body = body; post.tag = tag; post.imageUrl = imageUrl; post.edited = true;
  state.editingPostId = null;
  savePosts();
  sendData({ type: "post_edit", channelId: state.activeChannelId, postId, title, body, tag, imageUrl });
  notify();
}

export function deletePost(postId) {
  openConfirmModal({
    icon: "🗑️",
    title: "ລົບໂພສ",
    message: "ຕ້ອງການລົບໂພສນີ້ແທ້ບໍ່? ຂໍ້ມູນ ແລະ ຄອມເມັ້ນໃນໂພສຈະຖືກລົບອອກທັງໝົດ.",
    confirmText: "🗑️ ລົບໂພສ",
    variant: "danger",
    onConfirm: () => {
      const list = state.postsByChannel[state.activeChannelId] || [];
      state.postsByChannel[state.activeChannelId] = list.filter(p => p.id !== postId);
      savePosts();
      sendData({ type: "post_delete", channelId: state.activeChannelId, postId });
      notify();
    }
  });
}

export function toggleLikePost(postId) {
  const post = (state.postsByChannel[state.activeChannelId] || []).find(p => p.id === postId);
  if (!post) return;
  post.likedByMe = !post.likedByMe;
  const delta = post.likedByMe ? 1 : -1;
  post.likes = Math.max(0, (post.likes || 0) + delta);
  savePosts();
  sendData({ type: "post_like", channelId: state.activeChannelId, postId, delta });
  notify();
}

export function addComment(event, postId) {
  event.preventDefault();
  const input = event.target.querySelector("input");
  const text = input.value.trim();
  if (!text) return;
  const post = (state.postsByChannel[state.activeChannelId] || []).find(p => p.id === postId);
  if (!post) return;
  const comment = { id: "c_" + Date.now(), author: state.users.me.name, text };
  post.comments.push(comment);
  savePosts();
  sendData({ type: "post_comment", channelId: state.activeChannelId, postId, comment });
  notify();
}

export function setPostTagFilter(tag) { state.activePostTag = tag; notify(); }

export function renderForumViewHtml(channelId) {
  const allPosts = state.postsByChannel[channelId] || [];
  const tags = ["All", "ທົ່ວໄປ", "ອັບເດດ", "ຄຳຖາມ", "ຜົນງານ"];
  const filtered = state.activePostTag === "All" ? allPosts : allPosts.filter(p => p.tag === state.activePostTag);
  const me = state.users.me;

  return `
    <div class="post-layout">
      <form class="post-composer" onsubmit="mdc.createPost(event)">
        <div class="post-composer-row">
          <input id="post-title" type="text" placeholder="ຫົວຂໍ້ໂພສໃໝ່..." required />
          <select id="post-tag">
            <option value="ທົ່ວໄປ">ທົ່ວໄປ</option>
            <option value="ອັບເດດ">ອັບເດດ</option>
            <option value="ຄຳຖາມ">ຄຳຖາມ</option>
            <option value="ຜົນງານ">ຜົນງານ</option>
          </select>
        </div>
        <textarea id="post-body" rows="3" placeholder="ຂຽນລາຍລະອຽດໂພສ..." required></textarea>
        <div class="post-composer-row">
          <input id="post-img" type="url" placeholder="ລິ້ງຮູບພາບ (ຖ້າມີ)..." />
          <button type="submit">ໂພສໃໝ່</button>
        </div>
      </form>

      <div class="tag-bar">
        ${tags.map(t => `<button type="button" class="tag-pill ${state.activePostTag === t ? "active" : ""}" onclick="mdc.setPostTagFilter('${t}')">${t}</button>`).join("")}
      </div>

      ${filtered.map(p => {
        const canManage = (p.authorEmail && p.authorEmail === me.email) || p.author === me.name || p.author === "System";
        const isEditing = state.editingPostId === p.id;
        return `
          <article class="post-card">
            ${isEditing ? `
              <form class="post-composer" style="padding:0; background:transparent;" onsubmit="mdc.saveEditPost(event, '${p.id}')">
                <div class="post-composer-row">
                  <input id="edit-post-title" type="text" value="${escapeHtml(p.title)}" required />
                  <select id="edit-post-tag">
                    ${["ທົ່ວໄປ", "ອັບເດດ", "ຄຳຖາມ", "ຜົນງານ"].map(t => `<option value="${t}" ${p.tag === t ? "selected" : ""}>${t}</option>`).join("")}
                  </select>
                </div>
                <textarea id="edit-post-body" rows="3" required>${escapeHtml(p.body)}</textarea>
                <div class="post-composer-row">
                  <input id="edit-post-img" type="url" value="${escapeHtml(p.imageUrl || "")}" placeholder="ລິ້ງຮູບພາບ (ຖ້າມີ)..." />
                  <button type="submit">ບັນທຶກ</button>
                  <button type="button" class="btn-small" onclick="mdc.cancelEditPost()">ຍົກເລີກ</button>
                </div>
              </form>
            ` : `
              <div class="post-header">
                <div>
                  <h3 class="post-title">${escapeHtml(p.title)} ${p.edited ? `<span class="edited-tag">(ແກ້ໄຂແລ້ວ)</span>` : ""}</h3>
                  <div class="stage-sub">ໂດຍ ${escapeHtml(p.author)} • ${escapeHtml(p.time)}</div>
                </div>
                <div class="post-header-right">
                  <span class="badge">${escapeHtml(p.tag)}</span>
                  ${canManage ? `<button type="button" class="btn-small" onclick="mdc.startEditPost('${p.id}')">✏️ ແກ້ໄຂ</button>` : ""}
                  ${canManage ? `<button type="button" class="btn-small btn-danger-soft" onclick="mdc.deletePost('${p.id}')">🗑️ ລົບ</button>` : ""}
                </div>
              </div>
              <p class="post-body">${escapeHtml(p.body)}</p>
              ${p.imageUrl ? `<img class="post-img" src="${escapeHtml(p.imageUrl)}" alt="post image" />` : ""}
            `}
            <div class="post-footer">
              <button type="button" class="react-btn" onclick="mdc.toggleLikePost('${p.id}')">${p.likedByMe ? "❤️" : "🤍"} ${p.likes}</button>
              <span class="stage-sub">💬 ${p.comments.length} ຄອມເມັ້ນ</span>
            </div>
            <div class="comment-box">
              ${p.comments.map(c => `<div class="comment-item"><span><strong>${escapeHtml(c.author)}:</strong> ${escapeHtml(c.text)}</span></div>`).join("")}
              <form class="comment-form" onsubmit="mdc.addComment(event, '${p.id}')">
                <input type="text" placeholder="ຂຽນຄອມເມັ້ນ..." autocomplete="off" />
                <button type="submit" class="btn-small">ສົ່ງ</button>
              </form>
            </div>
          </article>`;
      }).join("") || `<div class="stage-sub">ຍັງບໍ່ມີໂພສໃນໝວດນີ້</div>`}
    </div>
  `;
}