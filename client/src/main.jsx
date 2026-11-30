import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';

const API_URL =
  import.meta.env.VITE_API_URL ||
  'https://script.google.com/macros/s/AKfycbxJX3R4a34SkfM5jGdSSv5LUHkaq1eJ3FJNxBMKCOfz1DztEKtYG0z2bXEOKFqdG9rQcg/exec';
const PER_PAGE = 15;
const HTML_MARKER = '<!--MGP_HTML-->';

const isHtmlPost = post => typeof post?.body === 'string' && post.body.startsWith(HTML_MARKER);
const getRawHtml = body => (body || '').replace(HTML_MARKER, '').trim();

const fmtDate = value =>
  value
    ? new Date(value).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      })
    : '';

const fmtDateTime = value =>
  value
    ? new Date(value).toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      })
    : '';

const publicUrl = () => window.location.href.split('?')[0];

function getSavedAuth() {
  try {
    return JSON.parse(sessionStorage.getItem('mgp_auth') || 'null');
  } catch {
    return null;
  }
}

async function apiPost(payload) {
  const res = await fetch(API_URL, {
    method: 'POST',
    redirect: 'follow',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (!data.success) throw new Error(data.message || data.error || 'Request failed');
  return data;
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve({
        filename: file.name,
        mimeType: file.type,
        size: file.size,
        base64: reader.result.split(',')[1]
      });
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function App() {
  const [page, setPage] = useState(Number(new URLSearchParams(location.search).get('page') || 1));
  const [allPosts, setAllPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [auth, setAuth] = useState(getSavedAuth);
  const [showLogin, setShowLogin] = useState(false);
  const [showComposer, setShowComposer] = useState(false);
  const [composerMode, setComposerMode] = useState('standard'); // 'standard' | 'html'
  const [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [liveTime, setLiveTime] = useState(new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setLiveTime(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const admin = Boolean(auth);

  async function loadFeed(targetPage = page) {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(API_URL);
      const data = await res.json();
      if (!data.success) throw new Error(data.message || data.error || 'Failed to load announcements');
      const posts = data.posts || [];
      setAllPosts(posts);

      const sharedId = new URLSearchParams(location.search).get('post');
      if (sharedId) {
        const idx = posts.findIndex(p => String(p._id) === String(sharedId));
        if (idx >= 0) targetPage = Math.floor(idx / PER_PAGE) + 1;
      }
      setPage(targetPage);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadFeed(page);
  }, []);

  const visiblePosts = admin ? allPosts : allPosts.filter(p => p.status !== 'draft');
  const total = visiblePosts.length;
  const totalPages = Math.max(1, Math.ceil(total / PER_PAGE));
  const currentPosts = visiblePosts.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  useEffect(() => {
    const sharedId = new URLSearchParams(location.search).get('post');
    if (sharedId && currentPosts.length) {
      requestAnimationFrame(() =>
        document.getElementById(`post-${sharedId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      );
    }
  }, [currentPosts]);

  function changePage(p) {
    setPage(p);
    history.replaceState(null, '', p === 1 ? location.pathname : `?page=${p}`);
    document.getElementById('feed')?.scrollIntoView({ behavior: 'smooth' });
  }

  function shareWhatsApp(post) {
    const text = isHtmlPost(post)
      ? `${post.title}\n\nManjeshwar Grama Panchayath\n${publicUrl()}?post=${post._id}`
      : `${post.title}\n\n${post.body}\n\nManjeshwar Grama Panchayath\n${publicUrl()}?post=${post._id}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  }

  function shareFacebook(post) {
    const url = `${publicUrl()}?post=${post._id}`;
    window.open(
      `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
      'facebook-share',
      'width=650,height=500,noopener,noreferrer'
    );
  }

  async function downloadJpg(id, title) {
    const node = document.getElementById(`post-${id}`);
    if (!node) return;
    try {
      if (!window.html2canvas) {
        await new Promise((resolve, reject) => {
          const s = document.createElement('script');
          s.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';
          s.onload = resolve;
          s.onerror = reject;
          document.head.appendChild(s);
        });
      }
      const canvas = await window.html2canvas(node, {
        backgroundColor: '#ffffff',
        scale: 2,
        useCORS: true,
        logging: false
      });
      const a = document.createElement('a');
      a.download = (title || 'panchayat-announcement').replace(/[^a-z0-9-_]+/gi, '-').toLowerCase() + '.jpg';
      a.href = canvas.toDataURL('image/jpeg', 0.94);
      a.click();
    } catch {
      setError('Could not create JPG. Please try again or check image access permissions.');
    }
  }

  async function savePost(payload, id) {
    await apiPost({
      ...payload,
      action: id ? 'update' : 'create',
      id,
      username: auth.username,
      password: auth.password
    });
    setShowComposer(false);
    setEditing(null);
    setNotice('Announcement saved successfully.');
    await loadFeed(1);
  }

  async function deletePost(id) {
    if (!confirm('Delete this announcement and its stored files permanently?')) return;
    try {
      await apiPost({ action: 'delete', id, username: auth.username, password: auth.password });
      setNotice('Post deleted.');
      await loadFeed(1);
    } catch (e) {
      setError(e.message);
    }
  }

  function logout() {
    sessionStorage.removeItem('mgp_auth');
    setAuth(null);
    setNotice('You have signed out.');
  }

  const pages = Array.from({ length: totalPages }, (_, i) => i + 1).filter(
    n => n === 1 || n === totalPages || (n >= page - 2 && n <= page + 2)
  );

  return (
    <>
      <div className="utility-bar">
        <div className="utility-inner">
          <span className="utility-welcome"><i className="live-pulse" /> Official public information portal</span>
          <span className="utility-time">{liveTime.toLocaleDateString('en-IN', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })} <b>·</b> {liveTime.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
        </div>
      </div>
      <header className="topbar">
        <a className="brand" href="/">
          <span className="seal">MG</span>
          <span>
            <b>MANJESHWAR GRAMA PANCHAYATH</b>
            <small>OFFICIAL ANNOUNCEMENTS & PUBLIC UPDATES</small>
          </span>
        </a>
        <nav className="main-nav" aria-label="Main navigation">
          <a href="#feed">Announcements</a>
          <a href="#about">About portal</a>
        </nav>
        <div className="top-actions">
          {admin ? (
            <>
              <button
                className="staff-btn"
                onClick={() => {
                  setEditing(null);
                  setComposerMode('standard');
                  setShowComposer(true);
                }}
              >
                ＋ Create post
              </button>
              <button
                className="staff-btn"
                onClick={() => {
                  setEditing(null);
                  setComposerMode('html');
                  setShowComposer(true);
                }}
              >
                &lt;/&gt; HTML / CSS post
              </button>
              <button className="login-btn" onClick={logout}>
                Sign out
              </button>
            </>
          ) : (
            <button className="login-btn" onClick={() => setShowLogin(true)}>
              Staff login ↗
            </button>
          )}
        </div>
      </header>

      <section className="hero">
        <div className="hero-grid" aria-hidden="true" />
        <div className="hero-inner">
          <div className="hero-copy">
            <div className="eyebrow"><span className="eyebrow-line" /> PUBLIC INFORMATION PORTAL</div>
            <h1>One community.<br /><em>One informed future.</em></h1>
            <p>Discover official announcements, public notices, community programmes and important updates from Manjeshwar Grama Panchayath — all in one trusted place.</p>
            <div className="hero-actions">
              <a href="#feed" className="hero-link">Explore announcements <span>↘</span></a>
              <span className="hero-trust"><span className="trust-check">✓</span> Official Panchayath updates</span>
            </div>
          </div>
          <div className="hero-art" aria-hidden="true">
            <div className="orbit orbit-one" /><div className="orbit orbit-two" />
            <div className="hero-glass-card">
              <div className="glass-card-top"><span className="mini-seal">MG</span><span className="glass-live"><i /> LIVE PORTAL</span></div>
              <div className="hero-emblem">✦</div>
              <strong>Manjeshwar</strong><span className="glass-caption">Grama Panchayath</span>
              <div className="glass-rule" />
              <div className="glass-bottom"><span>PUBLIC SERVICE</span><b>● CONNECTED</b></div>
            </div>
            <span className="float-chip chip-one">✧ Community first</span>
            <span className="float-chip chip-two">⌁ Updates in one place</span>
          </div>
        </div>
        <div className="hero-bottom"><div><b>TRUSTED INFORMATION</b><span>Clear · Accessible · Connected</span></div><div className="hero-bottom-mark">MANJESHWAR <span>✳</span> KASARAGOD</div></div>
      </section>
      <main className="main" id="feed">
        <div className="feed-head">
          <div>
            <div className="eyebrow dark"><span className="eyebrow-line" /> FROM YOUR PANCHAYATH</div>
            <h2>Latest <span>announcements.</span></h2>
            <p>Important information and community updates, published for everyone.</p>
          </div>
          <div className="feed-total">
            <div className="feed-total-icon">↗</div>
            <strong>{String(total).padStart(2, '0')}</strong>
            <span>published updates</span>
          </div>
        </div>
        {notice && (
          <div className="notice">
            {notice}
            <button onClick={() => setNotice('')}>×</button>
          </div>
        )}
        {error && (
          <div className="error">
            {error}
            <button onClick={() => setError('')}>×</button>
          </div>
        )}
        {loading ? (
          <div className="loading">Loading announcements…</div>
        ) : currentPosts.length ? (
          <div className="feed-grid">
            {currentPosts.map(post => (
              <PostCard
                key={post._id}
                post={post}
                admin={admin}
                onWhatsApp={shareWhatsApp}
                onFacebook={shareFacebook}
                onJpg={downloadJpg}
                onEdit={() => {
                  setEditing(post);
                  setComposerMode(isHtmlPost(post) ? 'html' : 'standard');
                  setShowComposer(true);
                }}
                onDelete={() => deletePost(post._id)}
              />
            ))}
          </div>
        ) : (
          <div className="empty">
            <span>✦</span>
            <h3>Announcements will appear here</h3>
            <p>Official updates from Manjeshwar Grama Panchayath will be published on this page.</p>
          </div>
        )}
        {totalPages > 1 && (
          <>
            <nav className="pagination">
              <button disabled={page <= 1} onClick={() => changePage(page - 1)}>
                ← Previous
              </button>
              <div>
                {pages.map((n, i) => (
                  <React.Fragment key={n}>
                    {i > 0 && n - pages[i - 1] > 1 && <span className="dots">…</span>}
                    <button className={page === n ? 'current' : ''} onClick={() => changePage(n)}>
                      {n}
                    </button>
                  </React.Fragment>
                ))}
              </div>
              <button disabled={page >= totalPages} onClick={() => changePage(page + 1)}>
                Next →
              </button>
            </nav>
            <p className="page-caption">
              Showing {currentPosts.length} posts · Page {page} of {totalPages} · {PER_PAGE} posts per page
            </p>
          </>
        )}
      </main>

      <footer id="about">
        <div className="footer-brand"><span className="footer-seal">MG</span><div><b>MANJESHWAR GRAMA PANCHAYATH</b><span>Official public information and announcements</span></div></div>
        <div className="footer-note"><span>Serving our community with information.</span><small>© {new Date().getFullYear()} Manjeshwar Grama Panchayath</small></div>
      </footer>

      {showLogin && (
        <LoginModal
          onClose={() => setShowLogin(false)}
          onSuccess={creds => {
            sessionStorage.setItem('mgp_auth', JSON.stringify(creds));
            setAuth(creds);
            setShowLogin(false);
            setNotice('Staff login successful.');
          }}
        />
      )}
      {showComposer && (
        <Composer
          post={editing}
          mode={composerMode}
          onClose={() => {
            setShowComposer(false);
            setEditing(null);
          }}
          onSave={savePost}
        />
      )}
    </>
  );
}

function PostCard({ post, admin, onWhatsApp, onFacebook, onJpg, onEdit, onDelete }) {
  const images = post.attachments?.filter(a => a.kind === 'image') || [];
  const pdfs = post.attachments?.filter(a => a.kind === 'pdf') || [];
  const htmlMode = isHtmlPost(post);

  return (
    <article className="post-card" id={`post-${post._id}`}>
      <div className="post-accent" />
      <div className="post-header">
        <div className="office-avatar">MG</div>
        <div className="post-author">
          <b>Manjeshwar Grama Panchayath</b>
          <span>Official update · {post.category || 'General'}</span>
        </div>
        <div className="post-time" title={fmtDateTime(post.createdAt)}>
          <span className="time-dot" /> {fmtDateTime(post.createdAt)}
        </div>
      </div>
      <div className="post-body">
        {post.title && <h3>{post.title}</h3>}
        {!htmlMode && (post.eventDate || post.eventTime || post.venue) ? (
          <div className="event-info">
            {post.eventDate && <span>▣ {fmtDate(post.eventDate)}</span>}
            {post.eventTime && <span>◷ {post.eventTime}</span>}
            {post.venue && <span>⌖ {post.venue}</span>}
          </div>
        ) : null}
        {htmlMode ? (
          <div
            className="html-post-content"
            style={{ width: '100%', overflowX: 'auto' }}
            dangerouslySetInnerHTML={{ __html: getRawHtml(post.body) }}
          />
        ) : (
          <p>{post.body}</p>
        )}
      </div>
      {images.length > 0 && (
        <div className={`image-layout ${images.length === 1 ? 'one' : images.length === 2 ? 'two' : 'many'}`}>
          {images.map((img, i) => (
            <a
              href={`https://drive.google.com/file/d/${img.fileId}/view`}
              target="_blank"
              rel="noreferrer"
              key={String(img.fileId)}
              className="post-image"
            >
              <img
                src={`https://lh3.googleusercontent.com/d/${img.fileId}=w1200`}
                alt={`Announcement ${i + 1}`}
                loading="lazy"
                referrerPolicy="no-referrer"
                decoding="async"
              />
            </a>
          ))}
          {images.length > 4 && <span className="more-images">+{images.length - 4}</span>}
        </div>
      )}
      {pdfs.length > 0 && (
        <div className="documents">
          {pdfs.map(pdf => (
            <a key={String(pdf.fileId)} href={pdf.url} target="_blank" rel="noreferrer">
              <span className="pdf-icon">PDF</span>
              <span>
                <b>{pdf.filename}</b>
                <small>{(pdf.size / 1024 / 1024).toFixed(2)} MB · Open / download</small>
              </span>
              <span className="download-icon">↓</span>
            </a>
          ))}
        </div>
      )}
      <div className="post-foot">
        <span>Published {fmtDateTime(post.createdAt)}</span>
        <span>
          {htmlMode
            ? 'Custom HTML / CSS Block'
            : `${images.length} photo${images.length === 1 ? '' : 's'} · ${pdfs.length} PDF${pdfs.length === 1 ? '' : 's'}`}
        </span>
      </div>
      <div className="share-actions">
        <button onClick={() => onWhatsApp(post)} className="whatsapp">
          <span>◉</span> WhatsApp
        </button>
        <button onClick={() => onFacebook(post)} className="facebook">
          <span>f</span> Facebook
        </button>
        <button onClick={() => onJpg(post._id, post.title)} className="jpg">
          <span>⇩</span> Download JPG
        </button>
      </div>
      {admin && (
        <div className="admin-actions">
          <button onClick={onEdit}>Edit post</button>
          <button onClick={onDelete}>Delete</button>
        </div>
      )}
    </article>
  );
}

function LoginModal({ onClose, onSuccess }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await apiPost({ action: 'login', username, password });
      onSuccess({ username, password });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="overlay" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <form className="dialog login-dialog" onSubmit={submit}>
        <button type="button" className="close" onClick={onClose}>
          ×
        </button>
        <span className="seal big">MG</span>
        <div className="eyebrow dark">STAFF ACCESS</div>
        <h2>Publisher login</h2>
        <p>Sign in to publish official Panchayat announcements.</p>
        {error && <div className="error">{error}</div>}
        <label>
          Username
          <input value={username} onChange={e => setUsername(e.target.value)} autoComplete="username" required />
        </label>
        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
        </label>
        <button className="primary-btn" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in securely →'}
        </button>
      </form>
    </div>
  );
}

function Composer({ post, mode, onClose, onSave }) {
  const isHtml = mode === 'html';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [removeIds, setRemoveIds] = useState([]);
  const [htmlCode, setHtmlCode] = useState(post && isHtml ? getRawHtml(post.body) : '');
  const [showPreview, setShowPreview] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [previewUrls, setPreviewUrls] = useState([]);
  const fileRef = useRef();

  useEffect(() => {
    const urls = selectedFiles.filter(file => file.type.startsWith('image/')).map(file => ({
      name: file.name,
      url: URL.createObjectURL(file),
      size: (file.size / 1024 / 1024).toFixed(2)
    }));
    setPreviewUrls(urls);
    return () => urls.forEach(item => URL.revokeObjectURL(item.url));
  }, [selectedFiles]);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const form = new FormData(e.currentTarget);
      const selectedFiles = isHtml ? [] : Array.from(fileRef.current?.files || []).slice(0, 3);
      for (const f of selectedFiles) {
        if (f.size > 5 * 1024 * 1024) throw new Error(`${f.name} exceeds the 5 MB limit.`);
      }
      const files = await Promise.all(selectedFiles.map(fileToBase64));

      await onSave(
        {
          title: form.get('title'),
          category: form.get('category'),
          status: form.get('status'),
          eventDate: isHtml ? '' : form.get('eventDate'),
          eventTime: isHtml ? '' : form.get('eventTime'),
          venue: isHtml ? '' : form.get('venue'),
          body: isHtml ? `${HTML_MARKER}\n${htmlCode}` : form.get('body'),
          removeFileIds: removeIds,
          files
        },
        post?._id
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="overlay composer-overlay">
      <form className="dialog composer" onSubmit={submit}>
        <div className="dialog-head">
          <div>
            <div className="eyebrow dark">
              {isHtml ? 'CUSTOM HTML / CSS BLOCK' : post ? 'UPDATE PUBLICATION' : 'NEW PUBLICATION'}
            </div>
            <h2>
              {isHtml
                ? post
                  ? 'Edit HTML / CSS post'
                  : 'Create HTML / CSS post'
                : post
                ? 'Edit announcement'
                : 'Create announcement'}
            </h2>
          </div>
          <button type="button" className="close" onClick={onClose}>
            ×
          </button>
        </div>
        {error && <div className="error">{error}</div>}
        <label>
          Post heading
          <input
            name="title"
            required
            maxLength="220"
            defaultValue={post?.title || ''}
            placeholder="Enter announcement title"
          />
        </label>
        <div className="two-fields">
          <label>
            Category
            <select name="category" defaultValue={post?.category || 'General'}>
              {[
                'General',
                'Event Programme',
                'Public Notice',
                'Meeting',
                'Project Update',
                'Public Alert',
                'Welfare Scheme',
                'Recruitment',
                'Tender'
              ].map(x => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            Status
            <select name="status" defaultValue={post?.status || 'published'}>
              <option value="published">Publish now</option>
              <option value="draft">Save draft</option>
            </select>
          </label>
        </div>

        {isHtml ? (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <label style={{ margin: 0 }}>HTML &amp; CSS code</label>
              <button
                type="button"
                className="login-btn"
                style={{ padding: '4px 10px', fontSize: 12 }}
                onClick={() => setShowPreview(p => !p)}
              >
                {showPreview ? 'Back to code' : 'Live preview'}
              </button>
            </div>
            {showPreview ? (
              <div
                style={{
                  border: '1px solid #d1d5db',
                  borderRadius: 10,
                  padding: 16,
                  minHeight: 200,
                  background: '#ffffff',
                  overflowX: 'auto'
                }}
                dangerouslySetInnerHTML={{ __html: htmlCode }}
              />
            ) : (
              <textarea
                name="body"
                rows="12"
                required
                value={htmlCode}
                onChange={e => setHtmlCode(e.target.value)}
                style={{ fontFamily: 'monospace', fontSize: 13 }}
                placeholder={`<style>\n  .mgp-box { padding: 16px; background: #f0fdf4; border-left: 4px solid #15803d; border-radius: 8px; }\n</style>\n<div class="mgp-box">\n  <h4>Notice Title</h4>\n  <p>Your formatted HTML content here...</p>\n</div>`}
              />
            )}
          </>
        ) : (
          <>
            <div className="two-fields">
              <label>
                Event date
                <input
                  name="eventDate"
                  type="date"
                  defaultValue={post?.eventDate ? new Date(post.eventDate).toISOString().slice(0, 10) : ''}
                />
              </label>
              <label>
                Event time
                <input name="eventTime" defaultValue={post?.eventTime || ''} placeholder="e.g. 10:30 AM" />
              </label>
            </div>
            <label>
              Venue
              <input name="venue" defaultValue={post?.venue || ''} placeholder="Programme venue" />
            </label>
            <label>
              Announcement details
              <textarea
                name="body"
                rows="7"
                required
                defaultValue={post?.body || ''}
                placeholder="Write the full announcement and public information…"
              />
            </label>
            {post?.attachments?.length > 0 && (
              <div className="existing-files">
                <b>Existing files (check to remove)</b>
                {post.attachments.map(f => (
                  <label key={String(f.fileId)}>
                    <input
                      type="checkbox"
                      checked={removeIds.includes(String(f.fileId))}
                      onChange={e =>
                        setRemoveIds(old =>
                          e.target.checked ? [...old, String(f.fileId)] : old.filter(x => x !== String(f.fileId))
                        )
                      }
                    />
                    {f.kind === 'pdf' ? 'PDF' : 'Image'} · {f.filename}{' '}
                    <a href={f.url} target="_blank" rel="noreferrer">
                      View
                    </a>
                  </label>
                ))}
              </div>
            )}
            <label className="file-drop">
              <span>＋</span>
              <b>Add photographs or PDF documents</b>
              <small>JPG, PNG, WEBP or PDF · max 5 MB each · up to 3 files (Google Drive storage)</small>
              <input
                ref={fileRef}
                type="file"
                name="files"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                multiple
                onChange={e => setSelectedFiles(Array.from(e.target.files || []).slice(0, 3))}
              />
            </label>
            {previewUrls.length > 0 && (
              <div className="upload-preview" aria-live="polite">
                <div className="upload-preview-heading"><b>Image preview</b><span>{previewUrls.length} selected photo{previewUrls.length === 1 ? '' : 's'}</span></div>
                <div className="upload-preview-grid">
                  {previewUrls.map((item, index) => (
                    <div className="upload-preview-item" key={`${item.name}-${index}`}>
                      <img src={item.url} alt={`Selected upload ${index + 1}: ${item.name}`} />
                      <div><b>{item.name}</b><small>{item.size} MB</small></div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        <div className="composer-actions">
          <span>Posting time is recorded automatically.</span>
          <button className="primary-btn" disabled={busy}>
            {busy ? 'Saving…' : post ? 'Save changes' : 'Publish post →'}
          </button>
        </div>
      </form>
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);