import 'dotenv/config';
import express from 'express';
import mongoose from 'mongoose';
import session from 'express-session';
import MongoStore from 'connect-mongo';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import { GridFSBucket, ObjectId } from 'mongodb';
import path from 'path';
import { fileURLToPath } from 'url';
import { Post } from './models.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT || 5000);
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_FILES_PER_POST = 3;
let bucket;

if (!process.env.MONGODB_URI) {
  console.error('Missing MONGODB_URI. Copy .env.example to .env and configure MongoDB.');
  process.exit(1);
}
await mongoose.connect(process.env.MONGODB_URI);
bucket = new GridFSBucket(mongoose.connection.db, { bucketName: 'portalFiles' });
console.log('Connected to MongoDB; GridFS bucket ready.');

app.set('trust proxy', 1);
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(express.json({ limit: '1mb' }));
app.use(session({
  name: 'mgp.sid',
  secret: process.env.SESSION_SECRET || 'CHANGE-ME-TO-A-LONG-RANDOM-SECRET',
  resave: false,
  saveUninitialized: false,
  store: MongoStore.create({ mongoUrl: process.env.MONGODB_URI, collectionName: 'portalSessions' }),
  cookie: { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 8 * 60 * 60 * 1000 }
}));

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: 'draft-7', legacyHeaders: false });
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE, files: MAX_FILES_PER_POST },
  fileFilter: (_req, file, cb) => {
    const ok = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(file.mimetype);
    cb(ok ? null : new Error('Only JPG, PNG, WEBP images and PDF documents are allowed.'), ok);
  }
});

function requireAdmin(req, res, next) {
  if (!req.session?.admin) return res.status(401).json({ message: 'Please sign in to continue.' });
  next();
}
function safePost(post) {
  const p = post.toObject ? post.toObject() : post;
  return { ...p, attachments: (p.attachments || []).map(a => ({ ...a, url: `/files/${a.fileId}` })) };
}
async function saveFiles(files = []) {
  const saved = [];
  for (const file of files) {
    // Confirm actual file signatures rather than trusting the browser MIME header.
    const b = file.buffer;
    const isJpeg = b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
    const isPng = b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
    const isWebp = b.length > 12 && b.toString('ascii',0,4)==='RIFF' && b.toString('ascii',8,12)==='WEBP';
    const isPdf = b.length > 4 && b.toString('ascii',0,5)==='%PDF-';
    if (!(isJpeg || isPng || isWebp || isPdf)) throw new Error(`File signature check failed for ${file.originalname}`);
    const kind = isPdf ? 'pdf' : 'image';
    const contentType = isJpeg ? 'image/jpeg' : isPng ? 'image/png' : isWebp ? 'image/webp' : 'application/pdf';
    const filename = `${Date.now()}-${file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const id = new ObjectId();
    await new Promise((resolve, reject) => {
      const stream = bucket.openUploadStreamWithId(id, filename, { contentType, metadata: { kind, originalName: file.originalname } });
      stream.on('error', reject); stream.on('finish', resolve); stream.end(file.buffer);
    });
    saved.push({ fileId: id, filename: file.originalname, contentType, size: file.size, kind });
  }
  return saved;
}
async function removeGridFiles(attachments) {
  for (const item of attachments || []) {
    try { await bucket.delete(new ObjectId(item.fileId)); } catch { /* already removed */ }
  }
}

app.get('/api/health', (_req,res) => res.json({ ok: true, database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected' }));
app.get('/api/auth/me', (req,res) => res.json({ authenticated: !!req.session?.admin, username: req.session?.admin?.username || null }));
app.post('/api/auth/login', loginLimiter, (req,res) => {
  const username = String(req.body?.username || '');
  const password = String(req.body?.password || '');
  const expectedUser = process.env.ADMIN_USERNAME || 'admin';
  const expectedPassword = process.env.ADMIN_PASSWORD || '';
  if (!expectedPassword || username !== expectedUser || password !== expectedPassword) {
    return res.status(401).json({ message: 'Incorrect username or password.' });
  }
  req.session.regenerate(err => {
    if (err) return res.status(500).json({ message: 'Could not start secure session.' });
    req.session.admin = { username };
    req.session.save(() => res.json({ authenticated: true, username }));
  });
});
app.post('/api/auth/logout', requireAdmin, (req,res) => req.session.destroy(() => {
  res.clearCookie('mgp.sid'); res.json({ ok: true });
}));

app.get('/api/posts/:id', async (req,res,next) => {
  try {
    if (!ObjectId.isValid(req.params.id)) return res.sendStatus(404);
    const post = await Post.findOne({_id:req.params.id,status:'published'}).lean();
    if (!post) return res.sendStatus(404);
    const newer = await Post.countDocuments({status:'published',createdAt:{$gt:post.createdAt}});
    res.json({post:{...post,attachments:(post.attachments||[]).map(a=>({...a,url:`/files/${a.fileId}`}))},page:Math.floor(newer/15)+1});
  } catch(e){next(e);}
});

app.get('/share/:id', async (req,res,next) => {
  try {
    if (!ObjectId.isValid(req.params.id)) return res.sendStatus(404);
    const post = await Post.findOne({_id:req.params.id,status:'published'}).lean();
    if (!post) return res.sendStatus(404);
    const base = (process.env.PUBLIC_BASE_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/,'');
    const esc = value => String(value||'').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const image = (post.attachments||[]).find(a=>a.kind==='image');
    const imageUrl = image ? `${base}/files/${image.fileId}` : '';
    const description = String(post.body||'').replace(/\s+/g,' ').slice(0,220);
    const target = `${base}/?post=${post._id}`;
    res.type('html').send(`<!doctype html><html><head><meta charset="utf-8"><meta property="og:type" content="article"><meta property="og:site_name" content="Manjeshwar Grama Panchayath"><meta property="og:title" content="${esc(post.title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(`${base}/share/${post._id}`)}">${imageUrl?`<meta property="og:image" content="${esc(imageUrl)}">`:''}<meta name="twitter:card" content="${imageUrl?'summary_large_image':'summary'}"><meta http-equiv="refresh" content="0;url=${esc(target)}"><title>${esc(post.title)}</title></head><body><a href="${esc(target)}">Open announcement</a></body></html>`);
  } catch(e){next(e);}
});

app.get('/api/posts', async (req,res,next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const perPage = 15;
    const filter = { status: 'published' };
    const total = await Post.countDocuments(filter);
    const pages = Math.max(1, Math.ceil(total / perPage));
    const current = Math.min(page, pages);
    const posts = await Post.find(filter).sort({ createdAt: -1, _id: -1 }).skip((current-1)*perPage).limit(perPage).lean();
    res.json({ posts: posts.map(p => ({ ...p, attachments: (p.attachments || []).map(a => ({ ...a, url: `/files/${a.fileId}` })) })), total, page: current, pages, perPage });
  } catch(e) { next(e); }
});
app.get('/api/admin/posts', requireAdmin, async (_req,res,next) => {
  try { const posts = await Post.find().sort({createdAt:-1}).limit(300).lean(); res.json(posts.map(p=>safePost(p))); } catch(e){next(e);}
});
app.post('/api/admin/posts', requireAdmin, upload.array('files',MAX_FILES_PER_POST), async (req,res,next) => {
  try {
    const { title, category, body, eventDate, eventTime, venue, status } = req.body;
    if (!String(title||'').trim() || !String(body||'').trim()) return res.status(400).json({message:'Title and announcement text are required.'});
    const attachments = await saveFiles(req.files || []);
    const post = await Post.create({ title, category, body, eventDate: eventDate || null, eventTime, venue, status: status === 'published' ? 'published' : 'draft', attachments, author: req.session.admin.username });
    res.status(201).json(safePost(post));
  } catch(e){next(e);}
});
app.put('/api/admin/posts/:id', requireAdmin, upload.array('files',MAX_FILES_PER_POST), async (req,res,next) => {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({message:'Post not found.'});
    const { title, category, body, eventDate, eventTime, venue, status } = req.body;
    if (!String(title||'').trim() || !String(body||'').trim()) return res.status(400).json({message:'Title and announcement text are required.'});
    const removeIds = JSON.parse(req.body.removeFileIds || '[]');
    const removed = post.attachments.filter(a => removeIds.includes(String(a.fileId)));
    post.attachments = post.attachments.filter(a => !removeIds.includes(String(a.fileId)));
    await removeGridFiles(removed);
    post.attachments.push(...await saveFiles(req.files || []));
    Object.assign(post, { title, category, body, eventDate: eventDate || null, eventTime, venue, status: status === 'published' ? 'published' : 'draft' });
    await post.save(); res.json(safePost(post));
  } catch(e){next(e);}
});
app.delete('/api/admin/posts/:id', requireAdmin, async (req,res,next) => {
  try { const post=await Post.findById(req.params.id); if(!post)return res.status(404).json({message:'Post not found.'}); await removeGridFiles(post.attachments); await post.deleteOne(); res.json({ok:true}); } catch(e){next(e);}
});
app.get('/files/:id', async (req,res,next) => {
  try {
    if (!ObjectId.isValid(req.params.id)) return res.sendStatus(404);
    const id = new ObjectId(req.params.id);
    const file = await mongoose.connection.db.collection('portalFiles.files').findOne({_id:id});
    if (!file) return res.sendStatus(404);
    res.set('Content-Type', file.contentType || 'application/octet-stream');
    res.set('Content-Length', String(file.length));
    res.set('X-Content-Type-Options','nosniff');
    res.set('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(file.filename)}`);
    bucket.openDownloadStream(id).on('error',next).pipe(res);
  } catch(e){next(e);}
});

if (process.env.NODE_ENV === 'production') {
  const dist = path.resolve(__dirname, '../dist');
  app.use(express.static(dist));
  app.get('*', (_req,res) => res.sendFile(path.join(dist,'index.html')));
}
app.use((err,_req,res,_next) => {
  console.error(err);
  const message = err instanceof multer.MulterError ? `Upload error: ${err.message}` : (err.message || 'Server error');
  res.status(400).json({ message });
});
app.listen(PORT, () => console.log(`Manjeshwar portal API listening on port ${PORT}`));