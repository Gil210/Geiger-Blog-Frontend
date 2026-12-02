const state = {
  posts: [],
  user: null,
  token: localStorage.getItem('geigerblog-token') || '',
  mode: 'login',
  editing: null,
  activePost: null,
};

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
const authModal = $('#auth-modal');
const accountModal = $('#account-modal');
const articleModal = $('#article-modal');
const composeModal = $('#compose-modal');

const DEFAULT_API_BASE = 'https://blog-api-41w6.onrender.com';

function apiBase() {
  const configured = localStorage.getItem('geigerblog-api-base') || window.GEIGERBLOG_API_URL || DEFAULT_API_BASE;
  const normalized = configured.replace(/\/+$/, '');
  return normalized === 'http://localhost:2500' ? 'http://127.0.0.1:2500' : normalized;
}

function setApiBase(value) {
  let normalized = value.trim().replace(/\/+$/, '');
  if (!normalized) {
    localStorage.removeItem('geigerblog-api-base');
    return;
  }
  if (normalized === 'http://localhost:2500') normalized = 'http://127.0.0.1:2500';
  let url;
  try { url = new URL(normalized); } catch { throw new Error('Enter a valid API URL, including https://.'); }
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Use an HTTP or HTTPS API URL.');
  localStorage.setItem('geigerblog-api-base', normalized);
}

async function request(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (state.token) headers.set('Authorization', `Bearer ${state.token}`);
  if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  let response;
  try { response = await fetch(`${apiBase()}${path}`, { ...options, headers }); }
  catch { throw new Error('Could not reach the Geigerblog API. Check the API URL in connection settings.'); }
  const text = await response.text();
  let data = null;
  if (text) {
    try { data = JSON.parse(text); } catch { data = { message: text }; }
  }
  if (!response.ok) throw new Error(data?.message || `Request failed (${response.status}).`);
  return data;
}

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function date(value) {
  if (!value || Number.isNaN(new Date(value).getTime())) return 'JUST PUBLISHED';
  return new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' }).format(new Date(value));
}

function excerpt(value = '', max = 145) {
  const text = String(value).replace(/\s+/g, ' ').trim();
  return text.length > max ? `${text.slice(0, max).trimEnd()}…` : text;
}

function userId(user = state.user) {
  return user?.id || user?._id || '';
}

function isAllowedEmail(value) {
  return /^[^\s@]+@(?:example\.com|gmail\.com|yahoo\.com)$/i.test(String(value).trim());
}

function canManage(post) {
  const owner = post?.authorId?._id || post?.authorId;
  return state.user?.role === 'author' && String(owner || '') === String(userId());
}

function canDeleteComment(comment, post) {
  const author = comment?.author?._id || comment?.author?.id || comment?.author;
  return Boolean(state.user) && (
    String(author || '') === String(userId()) ||
    canManage(post) ||
    state.user.role === 'admin'
  );
}

function notice(message, error = false) {
  const element = $('#notice');
  element.textContent = message;
  element.classList.remove('hidden');
  element.classList.toggle('error', error);
  window.setTimeout(() => element.classList.add('hidden'), 6500);
}

function errorIn(id, message) {
  const element = $(`#${id}`);
  element.textContent = message;
  element.classList.remove('hidden');
}

function authUi() {
  $('#sign-in').classList.toggle('hidden', Boolean(state.user));
  $('#create-account').classList.toggle('hidden', Boolean(state.user));
  $('#account-open').classList.toggle('hidden', !state.user);
  $('#header-logout').classList.toggle('hidden', !state.user);
  $('#write').classList.toggle('hidden', state.user?.role !== 'author');
  $('#empty-write').classList.toggle('hidden', state.user?.role !== 'author');
}

function image(post, featured = false) {
  if (post?.image?.url) {
    return `<img class="${featured ? 'feature-image' : 'story-image'}" src="${escapeHtml(post.image.url)}" alt="${escapeHtml(post.title || 'Story cover')}" loading="lazy">`;
  }
  if (featured) return '<div class="feature-art" aria-hidden="true"><div class="orbit"></div><div class="orbit two"></div><div class="art-sun"></div><span class="art-caption">THE WORLD<br>IN FOCUS</span></div>';
  return `<div class="placeholder" aria-hidden="true"><span>${escapeHtml((post?.title || 'G').trim().charAt(0).toUpperCase())}</span></div>`;
}

function featured(post) {
  const target = $('#feature');
  if (!post) {
    target.innerHTML = `<div class="feature-copy"><div class="eyebrow"><i></i>EDITOR'S PICK</div><h2>Stories that make you<br>look a little closer.</h2><p>Our next great read is just around the corner. Find something worth thinking about in the latest stories.</p><a class="text-link" href="#latest">Read the journal ↗</a></div>${image(null, true)}`;
    return;
  }
  target.innerHTML = `<div class="feature-copy"><div class="eyebrow"><i></i>EDITOR'S PICK</div><h2>${escapeHtml(post.title)}</h2><p>${escapeHtml(excerpt(post.content, 205))}</p><div class="meta"><span>By ${escapeHtml(post.author || 'Geigerblog')}</span><span>${escapeHtml(date(post.createdAt))}</span></div><button class="text-link" data-feature-read>Read the story ↗</button></div>${image(post, true)}`;
  $('[data-feature-read]', target).addEventListener('click', () => openPost(post._id));
}

function renderPosts() {
  const query = $('#search').value.trim().toLowerCase();
  const results = state.posts.filter((post) => `${post.title || ''} ${post.content || ''} ${post.author || ''}`.toLowerCase().includes(query));
  const grid = $('#stories');
  $('#empty').classList.toggle('hidden', results.length > 0);
  grid.classList.toggle('hidden', results.length === 0);
  if (!results.length) {
    grid.innerHTML = '';
    return;
  }
  grid.innerHTML = results.map((post) => `<article class="story" tabindex="0" role="button" aria-label="Read ${escapeHtml(post.title)}" data-id="${escapeHtml(post._id)}"><div class="story-media">${image(post)}<span class="category">${escapeHtml(post.author || 'Geigerblog')}</span></div><div class="meta"><span>${escapeHtml(date(post.createdAt))}</span><span>GEIGERBLOG JOURNAL</span></div><h3>${escapeHtml(post.title)}</h3><p class="excerpt">${escapeHtml(excerpt(post.content, 150))}</p><div class="read">Read story →</div></article>`).join('');
  $$('.story', grid).forEach((card) => {
    const open = () => openPost(card.dataset.id);
    card.addEventListener('click', open);
    card.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        open();
      }
    });
  });
}

async function loadPosts() {
  const grid = $('#stories');
  grid.classList.remove('hidden');
  grid.innerHTML = '<div class="loading"><span></span> Gathering today\'s stories…</div>';
  $('#empty').classList.add('hidden');
  try {
    const result = await request('/api/posts');
    state.posts = Array.isArray(result) ? result : [];
    featured(state.posts[0]);
    renderPosts();
  } catch (error) {
    grid.innerHTML = '';
    $('#empty').classList.remove('hidden');
    $('.empty-mark').textContent = '!';
    $('#empty h3').textContent = 'The journal is out of reach';
    $('#empty p').textContent = error.message;
    $('#empty-write').classList.add('hidden');
  }
}

async function syncUser() {
  if (!state.token) {
    state.user = null;
    authUi();
    return;
  }
  try {
    const result = await request('/api/auth/me');
    state.user = result?.user || null;
  } catch {
    state.token = '';
    state.user = null;
    localStorage.removeItem('geigerblog-token');
  }
  authUi();
  featured(state.posts[0]);
}

function updateInvite() {
  const show = state.mode === 'register' && $('#auth-form').elements.role.value === 'author';
  $('#invite-row').classList.toggle('hidden', !show);
  $('#auth-form').elements.authorInviteCode.required = show;
}

function authMode(mode) {
  state.mode = mode;
  const registering = mode === 'register';
  $('#auth-title').textContent = registering ? 'Make yourself at home.' : 'Good to have you back.';
  $('#auth-intro').textContent = registering ? 'Create an account to join the conversation.' : 'Sign in to follow the conversation and share your perspective.';
  $('#name-row').classList.toggle('hidden', !registering);
  $('#role-row').classList.toggle('hidden', !registering);
  $('#auth-form').elements.name.required = registering;
  $('#email-domain-hint').classList.toggle('hidden', !registering);
  $('#auth-form').elements.email.removeAttribute('aria-invalid');
  $('#auth-form').elements.password.autocomplete = registering ? 'new-password' : 'current-password';
  $('#auth-submit').innerHTML = registering ? 'Create account <span>→</span>' : 'Sign in <span>→</span>';
  $$('.tab').forEach((tab) => tab.classList.toggle('active', tab.dataset.mode === mode));
  $('#auth-error').classList.add('hidden');
  updateInvite();
}

function openAuth(mode = 'login') {
  authMode(mode);
  $('#api-base').value = apiBase();
  authModal.showModal();
}

async function submitAuth(event) {
  event.preventDefault();
  $('#auth-error').classList.add('hidden');
  const isRegister = state.mode === 'register';
  const emailField = event.currentTarget.elements.email;
  emailField.removeAttribute('aria-invalid');
  if (isRegister && !isAllowedEmail(emailField.value)) {
    emailField.setAttribute('aria-invalid', 'true');
    errorIn('auth-error', 'Email must use the @example.com, @gmail.com, or @yahoo.com domain.');
    return;
  }
  try {
    setApiBase($('#api-base').value);
    const result = await request(isRegister ? '/api/auth/register' : '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget).entries())),
    });
    state.token = result.token;
    state.user = result.user;
    localStorage.setItem('geigerblog-token', state.token);
    authModal.close();
    authUi();
    notice(isRegister ? 'Account created successfully.' : `Welcome back, ${state.user.name}.`);
    await loadPosts();
  } catch (error) {
    errorIn('auth-error', error.message);
  }
}

async function openPost(id) {
  try {
    const post = await request(`/api/posts/${encodeURIComponent(id)}`);
    state.activePost = post;
    const actions = canManage(post) ? '<div class="article-actions"><button class="button wine-button" id="edit-post">Edit story</button><button class="button outline" id="delete-post">Delete story</button></div>' : '';
    $('#article').innerHTML = `
      <div class="modal-kicker">GEIGERBLOG JOURNAL</div>
      <h2 class="article-title">${escapeHtml(post.title)}</h2>
      <div class="article-meta">By ${escapeHtml(post.author || 'Geigerblog')} · ${escapeHtml(date(post.createdAt))}</div>
      ${post.image?.url ? `<img class="cover" src="${escapeHtml(post.image.url)}" alt="${escapeHtml(post.title)}">` : ''}
      <div class="article-body">${escapeHtml(post.content)}</div>
      ${actions}
      <section class="comments" aria-labelledby="comments-title">
        <div class="comments-heading"><h3 id="comments-title">The conversation</h3><span class="comments-label">COMMENTS</span></div>
        <p id="comment-feedback" class="comment-feedback hidden" role="status" aria-live="polite"></p>
        <div id="comment-list" class="comment-list" aria-live="polite"><p class="comments-status">Loading comments…</p></div>
        <form id="comment-form" class="comment-form" data-post-id="${escapeHtml(post._id)}">
          ${state.user ? `<label class="field" for="comment-content">Add your perspective<textarea id="comment-content" name="content" rows="3" maxlength="1000" required placeholder="Keep the conversation thoughtful…"></textarea></label><button class="button wine-button" type="submit">Post comment <span>→</span></button><p class="error hidden" id="comment-error" role="alert"></p>` : '<button class="text-link" type="button" id="comment-sign-in">Sign in to join the conversation →</button>'}
        </form>
      </section>`;
    articleModal.showModal();
    $('#comment-form').addEventListener('submit', submitComment);
    $('#comment-sign-in')?.addEventListener('click', () => {
      articleModal.close();
      openAuth();
    });
    $('#edit-post')?.addEventListener('click', () => {
      articleModal.close();
      openComposer(post);
    });
    $('#delete-post')?.addEventListener('click', () => deletePost(post));
    await loadComments(post);
  } catch (error) {
    notice(error.message, true);
  }
}

function renderComments(comments, post) {
  const list = $('#comment-list');
  if (!comments.length) {
    list.innerHTML = '<p class="comments-status">No comments yet. Start the conversation.</p>';
    return;
  }
  list.innerHTML = comments.map((comment) => {
    const authorName = comment.author?.name || 'Reader';
    const removeButton = canDeleteComment(comment, post)
      ? `<button class="comment-delete" type="button" data-comment-id="${escapeHtml(comment._id)}">Delete</button>`
      : '';
    return `<article class="comment"><div class="comment-meta"><strong>${escapeHtml(authorName)}</strong><time>${escapeHtml(date(comment.createdAt))}</time>${removeButton}</div><p>${escapeHtml(comment.content)}</p></article>`;
  }).join('');
  $$('.comment-delete', list).forEach((button) => {
    button.addEventListener('click', () => deleteComment(post, button.dataset.commentId));
  });
}

function commentFeedback(message) {
  const feedback = $('#comment-feedback');
  feedback.textContent = message;
  feedback.classList.remove('hidden');
}

async function loadComments(post) {
  const list = $('#comment-list');
  if (!list) return;
  list.innerHTML = '<p class="comments-status">Loading comments…</p>';
  try {
    const result = await request(`/api/posts/${encodeURIComponent(post._id)}/comments`);
    renderComments(Array.isArray(result?.data) ? result.data : [], post);
  } catch (error) {
    list.innerHTML = `<p class="comments-status comments-error">${escapeHtml(error.message)}</p>`;
  }
}

async function submitComment(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const submit = $('button[type="submit"]', form);
  $('#comment-error').classList.add('hidden');
  submit.disabled = true;
  try {
    await request(`/api/posts/${encodeURIComponent(form.dataset.postId)}/comments`, {
      method: 'POST',
      body: JSON.stringify({ content: form.elements.content.value.trim() }),
    });
    form.reset();
    await loadComments(state.activePost);
    commentFeedback('Comment successfully posted.');
  } catch (error) {
    errorIn('comment-error', error.message);
  } finally {
    submit.disabled = false;
  }
}

async function deleteComment(post, commentId) {
  if (!window.confirm('Delete this comment? This cannot be undone.')) return;
  try {
    await request(`/api/posts/${encodeURIComponent(post._id)}/comments/${encodeURIComponent(commentId)}`, { method: 'DELETE' });
    await loadComments(post);
    commentFeedback('Comment successfully deleted.');
  } catch (error) {
    notice(error.message, true);
  }
}

function openComposer(post = null) {
  state.editing = post;
  const form = $('#compose-form');
  form.reset();
  $('#compose-error').classList.add('hidden');
  $('#compose-title').textContent = post ? 'Edit your story.' : 'Write a story.';
  $('#compose-submit').innerHTML = post ? 'Save changes <span>→</span>' : 'Publish story <span>→</span>';
  $('#remove-image-row').classList.toggle('hidden', !post?.image?.url);
  if (post) {
    form.elements.title.value = post.title || '';
    form.elements.content.value = post.content || '';
  }
  composeModal.showModal();
}

async function submitPost(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const data = new FormData();
  data.set('title', form.elements.title.value.trim());
  data.set('content', form.elements.content.value.trim());
  data.set('author', state.user?.name || '');
  if (form.elements.image.files[0]) data.set('image', form.elements.image.files[0]);
  if (state.editing && form.elements.removeImage.checked && !form.elements.image.files[0]) data.set('removeImage', 'true');
  const id = state.editing?._id;
  $('#compose-error').classList.add('hidden');
  $('#compose-submit').disabled = true;
  try {
    await request(id ? `/api/posts/${encodeURIComponent(id)}` : '/api/posts', { method: id ? 'PUT' : 'POST', body: data });
    composeModal.close();
    notice(id ? 'Your story has been updated.' : 'Your story is now published.');
    await loadPosts();
  } catch (error) {
    errorIn('compose-error', error.message);
  } finally {
    $('#compose-submit').disabled = false;
  }
}

async function deletePost(post) {
  if (!window.confirm(`Delete “${post.title}”? This cannot be undone.`)) return;
  try {
    await request(`/api/posts/${encodeURIComponent(post._id)}`, { method: 'DELETE' });
    articleModal.close();
    notice('Story deleted.');
    await loadPosts();
  } catch (error) {
    notice(error.message, true);
  }
}

async function openAccount() {
  try {
    const result = await request('/api/auth/me');
    state.user = result.user;
    $('#account-summary').textContent = `${state.user.role === 'author' ? 'Author' : 'Reader'} account`;
    $('#profile-form').elements.name.value = state.user.name || '';
    $('#profile-form').elements.email.value = state.user.email || '';
    $('#profile-error').classList.add('hidden');
    $('#password-error').classList.add('hidden');
    accountModal.showModal();
  } catch (error) {
    notice(error.message, true);
    if (/unauthorized|token/i.test(error.message)) signOut();
  }
}

async function updateProfile(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const emailField = form.elements.email;
  const email = emailField.value.trim();
  $('#profile-success').textContent = '';
  $('#profile-success').classList.add('hidden');
  $('#profile-error').classList.add('hidden');
  emailField.removeAttribute('aria-invalid');
  if (!isAllowedEmail(email)) {
    emailField.setAttribute('aria-invalid', 'true');
    errorIn('profile-error', 'Email must use the @example.com, @gmail.com, or @yahoo.com domain.');
    return;
  }
  try {
    const result = await request('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify({ name: form.elements.name.value.trim(), email }),
    });
    state.user = result.user;
    $('#account-summary').textContent = `${state.user.role === 'author' ? 'Author' : 'Reader'} account`;
    authUi();
    featured(state.posts[0]);
    $('#profile-success').textContent = 'Profile updated successfully.';
    $('#profile-success').classList.remove('hidden');
    notice('Profile updated successfully.');
  } catch (error) {
    errorIn('profile-error', error.message);
  }
}

async function updatePassword(event) {
  event.preventDefault();
  const form = event.currentTarget;
  $('#password-success').textContent = '';
  $('#password-success').classList.add('hidden');
  $('#password-error').classList.add('hidden');
  try {
    const result = await request('/api/auth/password', {
      method: 'PATCH',
      body: JSON.stringify({ currentPassword: form.elements.currentPassword.value, newPassword: form.elements.newPassword.value }),
    });
    form.reset();
    $('#password-success').textContent = 'Password updated successfully.';
    $('#password-success').classList.remove('hidden');
    notice('Password updated successfully.');
  } catch (error) {
    errorIn('password-error', error.message);
  }
}

function signOut() {
  state.token = '';
  state.user = null;
  localStorage.removeItem('geigerblog-token');
  authUi();
  featured(state.posts[0]);
}

async function deleteAccount() {
  if (!window.confirm('Delete your account and all of your posts? This cannot be undone.')) return;
  try {
    await request('/api/auth/me', { method: 'DELETE' });
    accountModal.close();
    signOut();
    notice('Account successfully deleted.');
    await loadPosts();
  } catch (error) {
    notice(error.message, true);
  }
}

async function saveApi() {
  try {
    setApiBase($('#api-base').value);
    authModal.close();
    notice('API connection updated.');
    await Promise.all([syncUser(), loadPosts()]);
  } catch (error) {
    errorIn('auth-error', error.message);
  }
}

function init() {
  $('#date').textContent = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(new Date()).toUpperCase();
  $('#year').textContent = new Date().getFullYear();
  $('#api-base').value = apiBase();
  $('#sign-in').addEventListener('click', openAuth);
  $('#create-account').addEventListener('click', () => openAuth('register'));
  $('#join').addEventListener('click', openAuth);
  $('#account-open').addEventListener('click', openAccount);
  $('#header-logout').addEventListener('click', () => {
    signOut();
    notice('You have signed out.');
  });
  $('#write').addEventListener('click', () => openComposer());
  $('#empty-write').addEventListener('click', () => openComposer());
  $('#search-focus').addEventListener('click', () => {
    $('#search').focus();
    $('#latest').scrollIntoView({ behavior: 'smooth' });
  });
  $('#search').addEventListener('input', renderPosts);
  $('#auth-form').addEventListener('submit', submitAuth);
  $('#auth-form').elements.role.addEventListener('change', updateInvite);
  $$('[data-password-toggle]').forEach((button) => {
    button.addEventListener('click', () => {
      const input = button.parentElement.querySelector('input');
      const visible = input.type === 'password';
      input.type = visible ? 'text' : 'password';
      button.setAttribute('aria-pressed', String(visible));
      button.setAttribute('aria-label', visible ? 'Hide password' : 'Show password');
    });
  });
  $('#save-api').addEventListener('click', saveApi);
  $$('.tab').forEach((tab) => tab.addEventListener('click', () => authMode(tab.dataset.mode)));
  $('#compose-form').addEventListener('submit', submitPost);
  $('#profile-form').addEventListener('submit', updateProfile);
  $('#password-form').addEventListener('submit', updatePassword);
  $('#logout').addEventListener('click', () => {
    signOut();
    accountModal.close();
    notice('You have signed out.');
  });
  $('#delete-account').addEventListener('click', deleteAccount);
  $$('[data-close]').forEach((button) => button.addEventListener('click', () => $(`#${button.dataset.close}`).close()));
  [authModal, accountModal, articleModal, composeModal].forEach((modal) => {
    modal.addEventListener('click', (event) => {
      if (event.target === modal) modal.close();
    });
  });
  authUi();
  Promise.all([syncUser(), loadPosts()]);
}

init();
