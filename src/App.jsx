import React, { useEffect, useMemo, useRef, useState } from 'react';
import { api } from './api.js';

const date = (value) => {
  if (!value || Number.isNaN(new Date(value).getTime())) return 'Just published';
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(new Date(value));
};

const excerpt = (value = '', length = 150) => {
  const text = String(value).replace(/\s+/g, ' ').trim();
  return text.length > length ? `${text.slice(0, length).trimEnd()}…` : text;
};

const userId = (user) => user?.id || user?._id || '';
const isAllowedEmail = (email) => /^[^\s@]+@(?:example\.com|gmail\.com|yahoo\.com)$/i.test(email.trim());

function canManage(post, user) {
  const owner = post?.authorId?._id || post?.authorId;
  return user?.role === 'author' && String(owner || '') === String(userId(user));
}

function canDeleteComment(comment, post, user) {
  const author = comment?.author?._id || comment?.author?.id || comment?.author;
  return Boolean(user) && (
    String(author || '') === String(userId(user)) ||
    canManage(post, user) ||
    user.role === 'admin'
  );
}

function getCoverImages(post) {
  for (const images of [post?.coverImages, post?.images]) {
    if (!Array.isArray(images)) continue;
    const covers = images
      .map((image) => ({ ...image, url: image?.url || image?.image?.url }))
      .filter((image) => image.url);
    if (covers.length) return covers;
  }
  const image = post?.image;
  return image?.url ? [image] : image?.image?.url ? [image.image] : [];
}

const MAX_COVER_IMAGES = 10;
const MAX_COVER_IMAGE_SIZE = 5 * 1024 * 1024;

function Mark({ className = '' }) {
  return <span className={`brand-mark ${className}`} aria-hidden="true">G</span>;
}

function Button({ children, variant = 'primary', className = '', ...props }) {
  return <button className={`button button-${variant} ${className}`} {...props}>{children}</button>;
}

function Modal({ title, kicker, onClose, className = '', children }) {
  useEffect(() => {
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className={`modal ${className}`} role="dialog" aria-modal="true" aria-label={title}>
        <button className="modal-close" type="button" onClick={onClose} aria-label="Close dialog">×</button>
        {kicker && <p className="modal-kicker">{kicker}</p>}
        {title && <h2>{title}</h2>}
        {children}
      </section>
    </div>
  );
}

function StoryArtwork({ post, feature = false }) {
  const coverImage = getCoverImages(post)[0];
  const [failedImageUrl, setFailedImageUrl] = useState('');
  if (coverImage && failedImageUrl !== coverImage.url) {
    return (
      <img
        className={feature ? 'feature-image' : 'story-image'}
        src={coverImage.url}
        alt={post.title || 'Story cover'}
        loading={feature ? 'eager' : 'lazy'}
        onError={() => setFailedImageUrl(coverImage.url)}
      />
    );
  }
  return (
    <div className={`artwork ${feature ? 'artwork-feature' : ''}`} aria-hidden="true">
      <span>{(post?.title || 'G').trim().charAt(0).toUpperCase()}</span>
      {feature && <small>GEIGER JOURNAL / VOL. 01</small>}
    </div>
  );
}

function CoverGallery({ post }) {
  const images = getCoverImages(post);
  const [activeIndex, setActiveIndex] = useState(0);

  if (!images.length) return null;

  return (
    <div className="cover-gallery">
      <img className="article-cover" src={images[activeIndex]?.url || images[0].url} alt={`${post.title || 'Story'} cover ${activeIndex + 1}`} />
      {images.length > 1 && (
        <div className="cover-gallery-controls">
          <button type="button" onClick={() => setActiveIndex((index) => (index + images.length - 1) % images.length)} aria-label="Previous cover image">← Previous</button>
          <span>{activeIndex + 1} / {images.length}</span>
          <button type="button" onClick={() => setActiveIndex((index) => (index + 1) % images.length)} aria-label="Next cover image">Next →</button>
        </div>
      )}
    </div>
  );
}

function Field({ label, children, note }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {note && <small className="field-note">{note}</small>}
    </label>
  );
}

function PasswordInput({ name, autoComplete, minLength, required }) {
  const [visible, setVisible] = useState(false);
  return (
    <span className="password-input">
      <input
        type={visible ? 'text' : 'password'}
        name={name}
        autoComplete={autoComplete}
        minLength={minLength}
        required={required}
      />
      <button
        className="password-toggle"
        type="button"
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        onClick={() => setVisible((current) => !current)}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24">
          <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
          <circle cx="12" cy="12" r="3" />
          {visible && <path d="m3 3 18 18" />}
        </svg>
      </button>
    </span>
  );
}

function Alert({ children, kind = 'error' }) {
  return children ? <p className={`form-message ${kind}`} role={kind === 'error' ? 'alert' : 'status'}>{children}</p> : null;
}

export default function App() {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [query, setQuery] = useState('');
  const [token, setToken] = useState(() => localStorage.getItem('geigerblog-token') || '');
  const [user, setUser] = useState(null);
  const [notice, setNotice] = useState(null);
  const [modal, setModal] = useState(null);
  const [authMode, setAuthMode] = useState('login');
  const [registerRole, setRegisterRole] = useState('user');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [activePost, setActivePost] = useState(null);
  const [comments, setComments] = useState([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentsError, setCommentsError] = useState('');
  const [commentError, setCommentError] = useState('');
  const [commentBusy, setCommentBusy] = useState(false);
  const [composePost, setComposePost] = useState(null);
  const [composeError, setComposeError] = useState('');
  const [composeBusy, setComposeBusy] = useState(false);
  const [selectedCoverFiles, setSelectedCoverFiles] = useState([]);
  const selectedCoverFilesRef = useRef([]);
  const coverInputRef = useRef(null);
  const [profileError, setProfileError] = useState('');
  const [profileSuccess, setProfileSuccess] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState('');
  const searchRef = useRef(null);

  const showNotice = (message, error = false) => setNotice({ message, error });
  const closeModal = () => setModal(null);
  const updateSelectedCoverFiles = (files) => {
    selectedCoverFilesRef.current = files;
    setSelectedCoverFiles(files);
  };

  async function loadPosts() {
    setLoading(true);
    setLoadError('');
    try {
      const result = await api.listPosts();
      setPosts(Array.isArray(result) ? result : []);
    } catch (error) {
      setLoadError(error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPosts();
    if (!token) return;
    api.getMe()
      .then((result) => setUser(result?.user || null))
      .catch(() => {
        localStorage.removeItem('geigerblog-token');
        setToken('');
        setUser(null);
      });
  }, []);

  useEffect(() => {
    if (!notice) return undefined;
    const timeout = window.setTimeout(() => setNotice(null), 6000);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  useEffect(() => {
    if (modal !== 'article' || !activePost?._id) return undefined;
    let active = true;
    setComments([]);
    setCommentsError('');
    setCommentsLoading(true);
    api.listComments(activePost._id)
      .then((result) => {
        if (active) setComments(Array.isArray(result?.data) ? result.data : []);
      })
      .catch((error) => {
        if (active) setCommentsError(error.message);
      })
      .finally(() => {
        if (active) setCommentsLoading(false);
      });
    return () => { active = false; };
  }, [modal, activePost]);

  const filteredPosts = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return posts;
    return posts.filter((post) =>
      `${post.title || ''} ${post.content || ''} ${post.author || ''}`.toLowerCase().includes(normalized),
    );
  }, [posts, query]);

  function openAuth(mode = 'login') {
    setAuthMode(mode);
    setRegisterRole('user');
    setAuthError('');
    setModal('auth');
  }

  async function handleAuth(event) {
    event.preventDefault();
    setAuthError('');
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form).entries());
    const registering = authMode === 'register';
    if (registering && !isAllowedEmail(values.email)) {
      setAuthError('Email must use the @example.com, @gmail.com, or @yahoo.com domain.');
      return;
    }
    setAuthBusy(true);
    try {
      const result = registering ? await api.register(values) : await api.login(values);
      localStorage.setItem('geigerblog-token', result.token);
      setToken(result.token);
      setUser(result.user);
      closeModal();
      showNotice(registering ? 'Account created successfully.' : `Welcome back, ${result.user.name}.`);
      await loadPosts();
    } catch (error) {
      setAuthError(error.message);
    } finally {
      setAuthBusy(false);
    }
  }

  async function openPost(id) {
    try {
      const post = await api.getPost(id);
      setActivePost(post);
      setModal('article');
    } catch (error) {
      showNotice(error.message, true);
    }
  }

  async function refreshComments(postId) {
    const result = await api.listComments(postId);
    setComments(Array.isArray(result?.data) ? result.data : []);
  }

  async function handleComment(event) {
    event.preventDefault();
    const form = event.currentTarget;
    setCommentError('');
    setCommentBusy(true);
    try {
      await api.createComment(activePost._id, form.elements.content.value.trim());
      form.reset();
      showNotice('Comment successfully posted.');
      setCommentsError('');
      try {
        await refreshComments(activePost._id);
      } catch (error) {
        setCommentsError(error.message);
      }
    } catch (error) {
      setCommentError(error.message);
    } finally {
      setCommentBusy(false);
    }
  }

  async function removeComment(commentId) {
    if (!window.confirm('Delete this comment? This cannot be undone.')) return;
    try {
      await api.deleteComment(activePost._id, commentId);
      await refreshComments(activePost._id);
      showNotice('Comment successfully deleted.');
    } catch (error) {
      showNotice(error.message, true);
    }
  }

  function openComposer(post = null) {
    setComposePost(post);
    setComposeError('');
    updateSelectedCoverFiles([]);
    setModal('compose');
  }

  function handleCoverFileSelection(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (selectedCoverFilesRef.current.length >= MAX_COVER_IMAGES) {
      setComposeError(`Choose no more than ${MAX_COVER_IMAGES} cover images.`);
      return;
    }
    if (file.size > MAX_COVER_IMAGE_SIZE) {
      setComposeError('Each cover image must be 5 MB or smaller.');
      return;
    }
    setComposeError('');
    updateSelectedCoverFiles([...selectedCoverFilesRef.current, file]);
  }

  async function handlePostSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const coverFiles = selectedCoverFilesRef.current;
    setComposeError('');

    if (coverFiles.length > MAX_COVER_IMAGES) {
      setComposeError(`Choose no more than ${MAX_COVER_IMAGES} cover images.`);
      return;
    }

    if (coverFiles.some((file) => file.size > MAX_COVER_IMAGE_SIZE)) {
      setComposeError('Each cover image must be 5 MB or smaller.');
      return;
    }

    const data = new FormData();
    data.set('title', form.elements.title.value.trim());
    data.set('content', form.elements.content.value.trim());
    data.set('author', user?.name || '');
    coverFiles.forEach((file) => data.append('coverImages', file));
    if (composePost && form.elements.removeImage?.checked && !coverFiles.length) {
      data.set('removeImage', 'true');
    }

    setComposeBusy(true);
    try {
      if (composePost) await api.updatePost(composePost._id, data);
      else await api.createPost(data);
      closeModal();
      showNotice(composePost ? 'Your story has been updated.' : 'Post successfully published.');
      updateSelectedCoverFiles([]);
      await loadPosts();
    } catch (error) {
      setComposeError(error.message);
    } finally {
      setComposeBusy(false);
    }
  }

  async function removePost(post) {
    if (!window.confirm(`Delete “${post.title}”? This cannot be undone.`)) return;
    try {
      await api.deletePost(post._id);
      closeModal();
      showNotice('Story deleted.');
      await loadPosts();
    } catch (error) {
      showNotice(error.message, true);
    }
  }

  async function openAccount() {
    setProfileError('');
    setProfileSuccess('');
    setPasswordError('');
    setPasswordSuccess('');
    try {
      const result = await api.getMe();
      setUser(result.user);
      setModal('account');
    } catch (error) {
      showNotice(error.message, true);
      if (/unauthorized|token/i.test(error.message)) signOut();
    }
  }

  async function handleProfile(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const email = form.elements.email.value.trim();
    setProfileError('');
    setProfileSuccess('');
    if (!isAllowedEmail(email)) {
      setProfileError('Email must use the @example.com, @gmail.com, or @yahoo.com domain.');
      return;
    }
    try {
      const result = await api.updateProfile({
        name: form.elements.name.value.trim(),
        email,
      });
      setUser(result.user);
      setProfileSuccess('Profile updated successfully.');
      showNotice('Profile updated successfully.');
    } catch (error) {
      setProfileError(error.message);
    }
  }

  async function handlePassword(event) {
    event.preventDefault();
    const form = event.currentTarget;
    setPasswordError('');
    setPasswordSuccess('');
    try {
      await api.updatePassword({
        currentPassword: form.elements.currentPassword.value,
        newPassword: form.elements.newPassword.value,
      });
      form.reset();
      setPasswordSuccess('Password updated successfully.');
      showNotice('Password updated successfully.');
    } catch (error) {
      setPasswordError(error.message);
    }
  }

  function signOut() {
    localStorage.removeItem('geigerblog-token');
    setToken('');
    setUser(null);
    if (modal === 'account') closeModal();
    showNotice('You have signed out.');
  }

  async function removeAccount() {
    if (!window.confirm('Delete your account and all of your posts? This cannot be undone.')) return;
    try {
      await api.deleteAccount();
      closeModal();
      localStorage.removeItem('geigerblog-token');
      setToken('');
      setUser(null);
      showNotice('Account successfully deleted.');
      await loadPosts();
    } catch (error) {
      showNotice(error.message, true);
    }
  }

  const featuredPost = posts[0];
  const today = new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date());

  return (
    <>
      <div className="ticker"><time>{today}</time></div>
      <header className="site-header">
        <a className="brand" href="/" aria-label="Geiger blog home"><Mark /><span>Geiger <span className="brand-word-light">blog</span></span></a>
        <nav className="main-nav" aria-label="Main navigation">
          <a href="#stories">Stories</a>
          <a href="#about">About the journal</a>
        </nav>
        <div className="header-actions">
          <button type="button" className="search-trigger" aria-label="Search stories" onClick={() => {
            searchRef.current?.focus();
            document.querySelector('#stories')?.scrollIntoView({ behavior: 'smooth' });
          }}>⌕</button>
          {user ? (
            <>
              <button type="button" className="header-link" onClick={openAccount}>My account</button>
              <Button variant="dark" onClick={signOut}>Sign out</Button>
            </>
          ) : (
            <>
              <button type="button" className="header-link" onClick={() => openAuth('login')}>Sign in</button>
              <Button variant="dark" onClick={() => openAuth('register')}>Create account <span>↗</span></Button>
            </>
          )}
        </div>
      </header>

      {notice && <div className={`notice ${notice.error ? 'notice-error' : ''}`} role="status">{notice.message}<button type="button" onClick={() => setNotice(null)} aria-label="Dismiss notification">×</button></div>}

      <main>
        <section className="hero" id="about">
          <div className="hero-copy">
            <p className="eyebrow"><span /> A JOURNAL FOR THE CURIOUS</p>
            <h1>Where the best come to post <em>daily news</em> and information.</h1>
            <p className="hero-description">Fresh perspectives, thoughtful reporting, and ideas worth sharing — from voices shaping the conversation.</p>
            <a className="arrow-link" href="#stories">Explore the latest <span>↓</span></a>
          </div>
          <div className="hero-art" aria-hidden="true">
            <div className="art-sun" />
            <div className="art-ribbon ribbon-one" />
            <div className="art-ribbon ribbon-two" />
            <span className="art-index">READ / THINK / SHARE</span>
            <span className="art-number">01</span>
          </div>
          <div className="hero-foot"><span>VOL. 01 / EVERY DAY, A NEW PERSPECTIVE</span><span>SCROLL TO EXPLORE ↓</span></div>
        </section>

        <section className="featured-section" aria-label="Editor's pick">
          <div className="section-label"><span>01</span> THE EDITOR'S PICK</div>
          {featuredPost ? (
            <article className="featured-card">
              <div className="featured-copy">
                <p className="eyebrow">EDITOR'S PICK</p>
                <h2>{featuredPost.title}</h2>
                <p>{excerpt(featuredPost.content, 205)}</p>
                <div className="featured-meta"><span>By {featuredPost.author || 'Geigerblog'}</span><span>{date(featuredPost.createdAt)}</span></div>
                <button type="button" className="arrow-link" onClick={() => openPost(featuredPost._id)}>Read the story <span>↗</span></button>
              </div>
              <div className="featured-media"><StoryArtwork post={featuredPost} feature /></div>
            </article>
          ) : (
            <article className="featured-card featured-empty">
              <div className="featured-copy">
                <p className="eyebrow">EDITOR'S PICK</p>
                <h2>{loading ? 'Finding your next good read.' : 'Stories that make you look a little closer.'}</h2>
                <p>{loadError || 'The next great story is just around the corner. Explore the journal and find a perspective worth sharing.'}</p>
                {!loading && !loadError && <a className="arrow-link" href="#stories">Browse stories <span>↓</span></a>}
              </div>
              <div className="featured-media"><StoryArtwork feature /></div>
            </article>
          )}
        </section>

        <section className="stories-section" id="stories">
          <div className="section-label"><span>02</span> HANDPICKED FOR YOU</div>
          <div className="stories-heading">
            <div><h2>The latest stories<span className="period">.</span></h2><p>Thoughtful reads and fresh perspectives from our community.</p></div>
            <div className="story-tools">
              <label className="search-box"><span aria-hidden="true">⌕</span><input ref={searchRef} type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a story" aria-label="Search stories" /></label>
              {user?.role === 'author' && <Button onClick={() => openComposer()}>＋ Write a story</Button>}
            </div>
          </div>

          {loading && <div className="loading-state"><span className="spinner" /> Gathering today's stories…</div>}
          {!loading && loadError && <div className="empty-state"><span className="empty-symbol">!</span><h3>The journal is out of reach</h3><p>{loadError}</p><Button variant="outline" onClick={loadPosts}>Try again</Button></div>}
          {!loading && !loadError && filteredPosts.length > 0 && (
            <div className="story-grid">
              {filteredPosts.map((post, index) => (
                <article className="story-card" key={post._id || `${post.title}-${index}`}>
                  <button type="button" className="story-open" onClick={() => openPost(post._id)} aria-label={`Read ${post.title}`}>
                    <div className="story-cover"><StoryArtwork post={post} /><span className="story-category">{post.author || 'Geigerblog'}</span></div>
                    <div className="story-meta"><time>{date(post.createdAt)}</time><span>GEIGERBLOG JOURNAL</span></div>
                    <h3>{post.title}</h3>
                    <p className="story-excerpt">{excerpt(post.content)}</p>
                    <span className="read-link">Read story <span>↗</span></span>
                  </button>
                </article>
              ))}
            </div>
          )}
          {!loading && !loadError && filteredPosts.length === 0 && (
            <div className="empty-state">
              <span className="empty-symbol">G.</span>
              <h3>{posts.length ? 'No matching stories' : 'No stories just yet'}</h3>
              <p>{posts.length ? 'Try another search, or clear the search field.' : 'Be the first to share something worth reading.'}</p>
              {!posts.length && user?.role === 'author' && <Button onClick={() => openComposer()}>Write the first story</Button>}
            </div>
          )}
        </section>

        <section className="join-banner">
          <div><p className="eyebrow">YOUR VOICE BELONGS HERE</p><h2>Have a story<br />worth sharing?</h2></div>
          <div className="join-copy"><p>Geiger blog is a place for ideas that move us forward. Join our community of writers and curious readers.</p><Button variant="light" onClick={() => {
            if (user?.role === 'author') openComposer();
            else if (user) showNotice('Author accounts are needed to publish a story.', true);
            else openAuth('register');
          }}>Join the conversation <span>↗</span></Button></div>
          <span className="join-decoration" aria-hidden="true">G.</span>
        </section>
      </main>

      <footer className="site-footer">
        <a className="brand" href="/"><Mark /><span>Geiger <span className="brand-word-light">blog</span></span></a>
        <p>Where the best come to post daily news and information.</p>
        <small>© {new Date().getFullYear()} GEIGER BLOG</small>
        <a className="api-docs" href="https://blog-api-41w6.onrender.com/api-docs" target="_blank" rel="noopener noreferrer">API documentation ↗</a>
      </footer>

      {modal === 'auth' && (
        <Modal title={authMode === 'register' ? 'Join the conversation.' : 'Good to have you back.'} kicker="WELCOME TO GEIGERBLOG" onClose={closeModal}>
          <p className="modal-intro">{authMode === 'register' ? 'Create an account to share your perspective.' : 'Sign in to follow the conversation and share your perspective.'}</p>
          <div className="tabs" role="tablist" aria-label="Account action">
            <button type="button" role="tab" aria-selected={authMode === 'login'} className={authMode === 'login' ? 'active' : ''} onClick={() => { setAuthMode('login'); setAuthError(''); }}>Sign in</button>
            <button type="button" role="tab" aria-selected={authMode === 'register'} className={authMode === 'register' ? 'active' : ''} onClick={() => { setAuthMode('register'); setRegisterRole('user'); setAuthError(''); }}>Create account</button>
          </div>
          <form className="form-stack" onSubmit={handleAuth}>
            {authMode === 'register' && <Field label="Your name"><input name="name" autoComplete="name" minLength="2" required /></Field>}
            <Field label="Email address" note={authMode === 'register' ? 'Use an @example.com, @gmail.com, or @yahoo.com address.' : null}><input type="email" name="email" autoComplete="email" required /></Field>
            <Field label="Password"><PasswordInput name="password" autoComplete={authMode === 'register' ? 'new-password' : 'current-password'} minLength="6" required /></Field>
            {authMode === 'register' && <Field label="Account type"><select name="role" value={registerRole} onChange={(event) => setRegisterRole(event.target.value)}><option value="user">Reader</option><option value="author">Author</option></select></Field>}
            {authMode === 'register' && registerRole === 'author' && <Field label="Author invite code"><input name="authorInviteCode" autoComplete="off" required /></Field>}
            <Alert>{authError}</Alert>
            <Button className="full-button" disabled={authBusy}>{authBusy ? 'Please wait…' : authMode === 'register' ? 'Create account →' : 'Sign in →'}</Button>
          </form>
        </Modal>
      )}

      {modal === 'account' && user && (
        <Modal title="Your account." kicker="YOUR GEIGERBLOG" onClose={closeModal} className="account-modal">
          <p className="modal-intro">{user.role === 'author' ? 'Author' : 'Reader'} account</p>
          <form className="form-stack" onSubmit={handleProfile}>
            <h3>Profile details</h3>
            <Field label="Name"><input name="name" defaultValue={user.name || ''} autoComplete="name" required /></Field>
            <Field label="Email address" note="Use an @example.com, @gmail.com, or @yahoo.com address."><input name="email" type="email" defaultValue={user.email || ''} autoComplete="email" required /></Field>
            <Alert kind="success">{profileSuccess}</Alert><Alert>{profileError}</Alert>
            <Button className="full-button">Save profile</Button>
          </form>
          <form className="form-stack form-separated" onSubmit={handlePassword}>
            <h3>Change password</h3>
            <Field label="Current password"><PasswordInput name="currentPassword" autoComplete="current-password" required /></Field>
            <Field label="New password"><PasswordInput name="newPassword" minLength="6" autoComplete="new-password" required /></Field>
            <Alert kind="success">{passwordSuccess}</Alert><Alert>{passwordError}</Alert>
            <Button variant="outline" className="full-button">Update password</Button>
          </form>
          <div className="account-actions"><button type="button" className="text-button" onClick={signOut}>Sign out →</button><button type="button" className="danger-button" onClick={removeAccount}>Delete account</button></div>
        </Modal>
      )}

      {modal === 'article' && activePost && (
        <Modal title={activePost.title} kicker="GEIGERBLOG JOURNAL" onClose={closeModal} className="article-modal">
          <p className="article-byline">By {activePost.author || 'Geigerblog'} · {date(activePost.createdAt)}</p>
          <CoverGallery key={activePost._id} post={activePost} />
          <div className="article-body">{activePost.content}</div>
          {canManage(activePost, user) && <div className="article-actions"><Button onClick={() => openComposer(activePost)}>Edit story</Button><Button variant="outline" onClick={() => removePost(activePost)}>Delete story</Button></div>}
          <section className="comments">
            <div className="comments-title"><h3>The conversation</h3><span>{comments.length} COMMENTS</span></div>
            {commentsLoading && <p className="comments-status">Loading comments…</p>}
            {commentsError && <p className="form-message error" role="alert">{commentsError}</p>}
            {!commentsLoading && !commentsError && comments.length === 0 && <p className="comments-status">No comments yet. Start the conversation.</p>}
            <div className="comment-list">
              {comments.map((comment) => (
                <article className="comment" key={comment._id}>
                  <div className="comment-meta"><strong>{comment.author?.name || 'Reader'}</strong><time>{date(comment.createdAt)}</time>
                    {canDeleteComment(comment, activePost, user) && <button type="button" onClick={() => removeComment(comment._id)}>Delete</button>}
                  </div>
                  <p>{comment.content}</p>
                </article>
              ))}
            </div>
            {user ? (
              <form className="comment-form" onSubmit={handleComment}>
                <Field label="Add your perspective"><textarea name="content" rows="3" maxLength="1000" required placeholder="Keep the conversation thoughtful…" /></Field>
                <Alert>{commentError}</Alert><Button disabled={commentBusy}>{commentBusy ? 'Posting…' : 'Post comment →'}</Button>
              </form>
            ) : <button type="button" className="text-button comment-signin" onClick={() => openAuth('login')}>Sign in to join the conversation →</button>}
          </section>
        </Modal>
      )}

      {modal === 'compose' && (
        <Modal title={composePost ? 'Edit your story.' : 'Write a story.'} kicker="YOUR NEXT GREAT READ" onClose={closeModal} className="compose-modal">
          <p className="modal-intro">A good story starts with a point of view. The rest is yours.</p>
          <form className="form-stack" onSubmit={handlePostSubmit}>
            <Field label="Headline"><input name="title" defaultValue={composePost?.title || ''} maxLength="160" required placeholder="Give your story a title" /></Field>
            <Field label="Your story"><textarea name="content" defaultValue={composePost?.content || ''} rows="8" required placeholder="What would you like the world to know?" /></Field>
            <div className="field">
              <span>Cover images</span>
              <input
                ref={coverInputRef}
                className="cover-file-input"
                type="file"
                accept="image/*"
                onChange={handleCoverFileSelection}
              />
              <Button type="button" variant="outline" onClick={() => coverInputRef.current?.click()} disabled={selectedCoverFiles.length >= MAX_COVER_IMAGES}>
                {selectedCoverFiles.length ? 'Add another image' : 'Select an image'}
              </Button>
              <small className="field-note">Optional · Add up to {MAX_COVER_IMAGES} images, one at a time (5 MB each). Choosing new images replaces the current cover set.</small>
            </div>
            {selectedCoverFiles.length > 0 && (
              <>
                <p className="cover-file-count" role="status">{selectedCoverFiles.length} {selectedCoverFiles.length === 1 ? 'image' : 'images'} selected</p>
                <ul className="cover-file-list">
                  {selectedCoverFiles.map((file, index) => (
                    <li key={`${file.name}-${file.lastModified}-${index}`}>
                      <span>Image {index + 1} selected: {file.name}</span>
                      <button type="button" onClick={() => updateSelectedCoverFiles(selectedCoverFilesRef.current.filter((_, fileIndex) => fileIndex !== index))} aria-label={`Remove ${file.name}`}>Remove</button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {composePost && getCoverImages(composePost).length > 0 && (
              <div className="cover-preview-grid" aria-label="Current cover images">
                {getCoverImages(composePost).map((image, index) => (
                  <img key={image.publicId || image.url || index} src={image.url} alt={`Current cover ${index + 1}`} />
                ))}
              </div>
            )}
            {composePost && getCoverImages(composePost).length > 0 && <label className="remove-image"><input type="checkbox" name="removeImage" value="true" /> Remove all current cover images</label>}
            <Alert>{composeError}</Alert><Button className="full-button" disabled={composeBusy}>{composeBusy ? 'Saving…' : composePost ? 'Save changes →' : 'Publish story →'}</Button>
          </form>
        </Modal>
      )}
    </>
  );
}
