// Threadline frontend — vanilla JS, no build step.
(() => {
  const state = {
    user: null,       // the logged-in user's public profile
    view: 'global',    // 'global' | 'following'
    page: 1,
    viewingProfile: null, // username currently shown in the profile view, or null
  };

  // ---------- small DOM helpers ----------
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function showToast(message) {
    const toast = $('#toast');
    toast.textContent = message;
    toast.classList.remove('is-hidden');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toast.classList.add('is-hidden'), 2600);
  }

  function initials(name) {
    return name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0].toUpperCase())
      .join('');
  }

  function paintAvatar(el, { displayName, avatarColor }) {
    el.textContent = initials(displayName || '?');
    el.style.background = avatarColor || '#8B8579';
  }

  function relativeTime(iso) {
    const then = new Date(iso.replace(' ', 'T') + 'Z');
    const diffMs = Date.now() - then.getTime();
    const sec = Math.floor(diffMs / 1000);
    if (sec < 60) return 'just now';
    const min = Math.floor(sec / 60);
    if (min < 60) return `${min}m`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return `${hr}h`;
    const day = Math.floor(hr / 24);
    if (day < 7) return `${day}d`;
    return then.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }

  // ===========================================================
  // Auth screen
  // ===========================================================
  function initAuthScreen() {
    $$('.auth-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        $$('.auth-tab').forEach((t) => t.classList.remove('is-active'));
        tab.classList.add('is-active');
        const target = tab.dataset.tab;
        $('#login-form').classList.toggle('is-hidden', target !== 'login');
        $('#register-form').classList.toggle('is-hidden', target !== 'register');
      });
    });

    $('#login-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errorEl = $('[data-error-for="login"]');
      errorEl.textContent = '';
      const form = new FormData(e.target);
      try {
        const { token, user } = await Api.login({
          identifier: form.get('identifier').trim(),
          password: form.get('password'),
        });
        localStorage.setItem('threadline_token', token);
        await enterApp(user);
      } catch (err) {
        errorEl.textContent = err.message;
      }
    });

    $('#register-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errorEl = $('[data-error-for="register"]');
      errorEl.textContent = '';
      const form = new FormData(e.target);
      try {
        const { token, user } = await Api.register({
          displayName: form.get('displayName').trim(),
          username: form.get('username').trim(),
          email: form.get('email').trim(),
          password: form.get('password'),
        });
        localStorage.setItem('threadline_token', token);
        await enterApp(user);
      } catch (err) {
        errorEl.textContent = err.message;
      }
    });
  }

  function showAuthScreen() {
    $('#auth-screen').classList.remove('is-hidden');
    $('#app-shell').classList.add('is-hidden');
  }

  // ===========================================================
  // App shell bootstrap
  // ===========================================================
  async function enterApp(user) {
    state.user = user;
    $('#auth-screen').classList.add('is-hidden');
    $('#app-shell').classList.remove('is-hidden');
    $('#topbar-username').textContent = `@${user.username}`;
    await refreshMeCard();
    await loadFeed({ reset: true });
  }

  async function refreshMeCard() {
    const full = await Api.getUser(state.user.username);
    state.user = { ...state.user, ...full };
    paintAvatar($('#me-avatar'), full);
    $('#me-display-name').textContent = full.displayName;
    $('#me-username').textContent = `@${full.username}`;
    $('#me-bio').textContent = full.bio || 'No bio yet.';
    $('#me-followers').textContent = full.followerCount;
    $('#me-following').textContent = full.followingCount;
    $('#me-posts').textContent = full.postCount;
  }

  function initTopbarNav() {
    $$('.nav-link').forEach((btn) => {
      btn.addEventListener('click', () => {
        $$('.nav-link').forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        state.view = btn.dataset.view;
        showFeedSection();
        loadFeed({ reset: true });
      });
    });

    $('#logout-btn').addEventListener('click', () => {
      localStorage.removeItem('threadline_token');
      state.user = null;
      showAuthScreen();
    });
  }

  function showFeedSection() {
    $('#profile-view').classList.add('is-hidden');
    $('.feed-column').classList.remove('is-hidden');
    $('.sidebar').classList.remove('is-hidden');
  }

  // ===========================================================
  // Composer
  // ===========================================================
  function initComposer() {
    const textarea = $('#composer textarea');
    textarea.addEventListener('input', () => {
      $('#composer-count').textContent = textarea.value.length;
    });

    $('#composer').addEventListener('submit', async (e) => {
      e.preventDefault();
      const content = textarea.value.trim();
      if (!content) return;
      try {
        await Api.createPost(content);
        textarea.value = '';
        $('#composer-count').textContent = '0';
        showToast('Posted.');
        await loadFeed({ reset: true });
        await refreshMeCard();
      } catch (err) {
        showToast(err.message);
      }
    });
  }

  // ===========================================================
  // Profile edit
  // ===========================================================
  function initProfileEdit() {
    $('#edit-profile-btn').addEventListener('click', () => {
      const form = $('#edit-profile-form');
      form.displayName.value = state.user.displayName;
      form.bio.value = state.user.bio || '';
      form.classList.remove('is-hidden');
      $('#me-card').classList.add('is-hidden');
    });

    $('#cancel-edit-btn').addEventListener('click', () => {
      $('#edit-profile-form').classList.add('is-hidden');
      $('#me-card').classList.remove('is-hidden');
    });

    $('#edit-profile-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const form = new FormData(e.target);
      try {
        await Api.updateMe({
          displayName: form.get('displayName').trim(),
          bio: form.get('bio').trim(),
        });
        $('#edit-profile-form').classList.add('is-hidden');
        $('#me-card').classList.remove('is-hidden');
        await refreshMeCard();
        showToast('Profile updated.');
      } catch (err) {
        showToast(err.message);
      }
    });
  }

  // ===========================================================
  // Feed rendering (shared by global/following feed and profile feed)
  // ===========================================================
  function renderPost(post, { showDelete }) {
    const tpl = $('#post-template');
    const node = tpl.content.firstElementChild.cloneNode(true);
    node.dataset.postId = post.id;

    paintAvatar($('[data-role="avatar"]', node), post.author);
    const authorBtn = $('[data-role="author-name"]', node);
    authorBtn.textContent = post.author.displayName;
    authorBtn.addEventListener('click', () => openProfile(post.author.username));

    $('[data-role="author-handle"]', node).textContent = `@${post.author.username}`;
    $('[data-role="time"]', node).textContent = relativeTime(post.createdAt);
    $('[data-role="time"]', node).title = post.createdAt;
    $('[data-role="content"]', node).textContent = post.content;

    const likeBtn = $('[data-role="like-btn"]', node);
    $('[data-role="like-count"]', node).textContent = post.likeCount;
    likeBtn.classList.toggle('is-liked', post.isLikedByMe);
    likeBtn.addEventListener('click', () => toggleLike(post.id, likeBtn));

    $('[data-role="comment-count"]', node).textContent = post.commentCount;
    const commentToggle = $('[data-role="comment-toggle"]', node);
    const commentsPanel = $('[data-role="comments-panel"]', node);
    commentToggle.addEventListener('click', () => toggleComments(post.id, node, commentsPanel));

    const deleteBtn = $('[data-role="delete-btn"]', node);
    if (showDelete && post.author.id === state.user.id) {
      deleteBtn.classList.remove('is-hidden');
      deleteBtn.addEventListener('click', () => deletePost(post.id, node));
    }

    const commentForm = $('[data-role="comment-form"]', node);
    commentForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = commentForm.content;
      const content = input.value.trim();
      if (!content) return;
      try {
        const comment = await Api.addComment(post.id, content);
        appendComment(node, comment);
        input.value = '';
        const countEl = $('[data-role="comment-count"]', node);
        countEl.textContent = Number(countEl.textContent) + 1;
      } catch (err) {
        showToast(err.message);
      }
    });

    return node;
  }

  async function toggleLike(postId, likeBtn) {
    const liked = likeBtn.classList.contains('is-liked');
    try {
      const result = liked ? await Api.unlike(postId) : await Api.like(postId);
      likeBtn.classList.toggle('is-liked', result.isLikedByMe);
      $('[data-role="like-count"]', likeBtn.closest('.post')).textContent = result.likeCount;
    } catch (err) {
      showToast(err.message);
    }
  }

  async function toggleComments(postId, postNode, panel) {
    const isHidden = panel.classList.contains('is-hidden');
    if (!isHidden) {
      panel.classList.add('is-hidden');
      return;
    }
    panel.classList.remove('is-hidden');
    const list = $('[data-role="comments-list"]', panel);
    if (list.dataset.loaded === 'true') return;
    try {
      const comments = await Api.getComments(postId);
      list.innerHTML = '';
      comments.forEach((c) => appendComment(postNode, c));
      list.dataset.loaded = 'true';
    } catch (err) {
      showToast(err.message);
    }
  }

  function appendComment(postNode, comment) {
    const tpl = $('#comment-template');
    const node = tpl.content.firstElementChild.cloneNode(true);
    node.dataset.commentId = comment.id;
    paintAvatar($('[data-role="avatar"]', node), comment.author);
    $('[data-role="author-name"]', node).textContent = comment.author.displayName;
    $('[data-role="content"]', node).textContent = comment.content;

    const deleteBtn = $('[data-role="delete-btn"]', node);
    if (comment.author.id === state.user.id) {
      deleteBtn.classList.remove('is-hidden');
      deleteBtn.addEventListener('click', async () => {
        const postId = postNode.dataset.postId;
        try {
          await Api.deleteComment(postId, comment.id);
          node.remove();
          const countEl = $('[data-role="comment-count"]', postNode);
          countEl.textContent = Math.max(0, Number(countEl.textContent) - 1);
        } catch (err) {
          showToast(err.message);
        }
      });
    }

    $('[data-role="comments-list"]', postNode).appendChild(node);
  }

  async function deletePost(postId, node) {
    if (!confirm('Delete this post? This cannot be undone.')) return;
    try {
      await Api.deletePost(postId);
      node.remove();
      showToast('Post deleted.');
      await refreshMeCard();
    } catch (err) {
      showToast(err.message);
    }
  }

  // ---------- main feed (global/following) ----------
  async function loadFeed({ reset = false } = {}) {
    if (reset) {
      state.page = 1;
      $('#feed').innerHTML = '';
    }
    try {
      const posts = await Api.getFeed({ scope: state.view, page: state.page });
      $('#feed-empty').classList.toggle('is-hidden', !(reset && posts.length === 0));
      posts.forEach((p) => $('#feed').appendChild(renderPost(p, { showDelete: true })));
      $('#load-more-btn').classList.toggle('is-hidden', posts.length < 20);
    } catch (err) {
      showToast(err.message);
    }
  }

  function initLoadMore() {
    $('#load-more-btn').addEventListener('click', async () => {
      state.page += 1;
      await loadFeed({ reset: false });
    });
  }

  // ===========================================================
  // Profile view (viewing another user, or reached via clicking a name)
  // ===========================================================
  async function openProfile(username) {
    state.viewingProfile = username;
    $('.feed-column').classList.add('is-hidden');
    $('.sidebar').classList.add('is-hidden');
    $('#profile-view').classList.remove('is-hidden');
    $('#pv-feed').innerHTML = '';

    try {
      const profile = await Api.getUser(username);
      paintAvatar($('#pv-avatar'), profile);
      $('#pv-display-name').textContent = profile.displayName;
      $('#pv-username').textContent = `@${profile.username}`;
      $('#pv-bio').textContent = profile.bio || 'No bio yet.';
      $('#pv-followers').textContent = profile.followerCount;
      $('#pv-following').textContent = profile.followingCount;
      $('#pv-posts').textContent = profile.postCount;

      const followBtn = $('#pv-follow-btn');
      if (profile.isMe) {
        followBtn.classList.add('is-hidden');
      } else {
        followBtn.classList.remove('is-hidden');
        renderFollowButton(followBtn, profile);
      }

      const posts = await Api.getFeed({ user: username });
      posts.forEach((p) => $('#pv-feed').appendChild(renderPost(p, { showDelete: true })));
    } catch (err) {
      showToast(err.message);
    }
  }

  function renderFollowButton(btn, profile) {
    let following = profile.isFollowedByMe;
    const paint = () => {
      btn.textContent = following ? 'Following' : 'Follow';
      btn.classList.toggle('btn-primary', !following);
      btn.classList.toggle('btn-outline', following);
    };
    paint();
    btn.onclick = async () => {
      try {
        if (following) {
          await Api.unfollow(profile.id);
        } else {
          await Api.follow(profile.id);
        }
        following = !following;
        paint();
        $('#pv-followers').textContent = Number($('#pv-followers').textContent) + (following ? 1 : -1);
      } catch (err) {
        showToast(err.message);
      }
    };
  }

  function initBackButton() {
    $('#back-to-feed-btn').addEventListener('click', () => {
      state.viewingProfile = null;
      showFeedSection();
    });
  }

  // ===========================================================
  // Boot
  // ===========================================================
  async function boot() {
    initAuthScreen();
    initTopbarNav();
    initComposer();
    initProfileEdit();
    initLoadMore();
    initBackButton();

    const token = localStorage.getItem('threadline_token');
    if (!token) {
      showAuthScreen();
      return;
    }

    // Validate the stored token by trying to load a known-shape resource.
    try {
      const payload = JSON.parse(atob(token.split('.')[1]));
      const profile = await Api.getUser(payload.username);
      await enterApp({ id: profile.id, username: profile.username, displayName: profile.displayName });
    } catch (err) {
      localStorage.removeItem('threadline_token');
      showAuthScreen();
    }
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
