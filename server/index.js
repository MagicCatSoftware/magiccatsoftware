// server/index.js
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import mongoose from 'mongoose';
import cookieParser from 'cookie-parser';
import passport from 'passport';
import session from 'express-session';
import path from 'path';
import fs from 'fs/promises';
import { fileURLToPath } from 'url';

import stripeWebhooks from './routes/stripeWebhooks.js';

// If you have OAuth strategies, make sure they are registered:
// import './passport.js';

import authRouter from './routes/auth.js';
import postsRouter from './routes/posts.js';
import portfolioRouter from './routes/portfolio.js';
import { authRequired } from './middleware/auth.js';
import brandRoutes from './routes/brand.js';
import contactRoutes from './routes/contact.js';
import adminUsersRouter from './routes/adminUsers.js';


// Optional (add only if you created these files per earlier steps)
import billingRoutes from './routes/billing.js';
import ledgerRoutes from './routes/ledger.js';
import projectsRoutes from './routes/projects.js';
import User from './models/User.js';
/* -------------------------------- Paths --------------------------------- */
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Absolute path to the built Vue app (Vite dist)
const DIST_DIR = path.resolve(__dirname, '../client/dist');

// Absolute path to uploads directory (inside server/ or custom)
const UPLOAD_DIR = process.env.UPLOAD_DIR
  ? (path.isAbsolute(process.env.UPLOAD_DIR)
      ? process.env.UPLOAD_DIR
      : path.resolve(__dirname, process.env.UPLOAD_DIR))
  : path.resolve(__dirname, 'uploads');

/* ------------------------------- App init -------------------------------- */
const app = express();
const PORT = process.env.PORT || 4000;
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';

/* ------------------------------ Mongo init ------------------------------- */
const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error('[Boot] MONGODB_URI is missing. cwd=', process.cwd());
  console.error('[Boot] Known env keys:', Object.keys(process.env).filter(k => k.startsWith('MONGO')));
  process.exit(1);
}
await mongoose.connect(uri);

const OWNER_EMAIL = (process.env.OWNER_EMAIL || 'adom@magiccatsoftware.ca').toLowerCase();

async function ensureSiteOwner() {
  const hasOwner = await User.exists({ siteOwner: true });
  if (hasOwner) return;

  // Prefer configured owner email if present in DB
  const byEmail = await User.findOne({ email: OWNER_EMAIL });
  if (byEmail) {
    if (byEmail.role !== 'admin' || !byEmail.siteOwner) {
      byEmail.role = 'admin';
      byEmail.siteOwner = true;
      await byEmail.save();
    }
    console.log(`[Owner] Promoted ${byEmail.email} to site owner/admin`);
    return;
  }

  // Else promote the earliest user
  const first = await User.findOne().sort({ createdAt: 1 });
  if (first) {
    first.role = 'admin';
    first.siteOwner = true;
    await first.save();
    console.log(`[Owner] Promoted earliest user ${first.email || first._id} to site owner/admin`);
  } else {
    console.log('[Owner] No users yet. The first user to sign in will become site owner.');
  }
}

await ensureSiteOwner();

/* ------------------- Stripe webhook (raw body required) ------------------ */
// IMPORTANT: Mount this BEFORE express.json() and other body parsers.
app.use('/api/stripe/webhook', stripeWebhooks);

/* ------------------------------ Middleware ------------------------------- */
app.use(morgan('dev'));
app.use(cookieParser());

// CORS for your Vue client (adjust as needed)
app.use(cors({
  origin: [CLIENT_URL],
  credentials: true
}));

// Body parser AFTER webhook (so webhook sees raw)
app.use(express.json({ limit: '10mb' }));

// (Optional) session only for OAuth handshake (JWT used afterward)
app.use(session({
  secret: process.env.SESSION_SECRET || 'devsecret',
  resave: false,
  saveUninitialized: false
}));
app.use(passport.initialize());
app.use(passport.session());

/* ----------------------------- Static files ------------------------------ */
await fs.mkdir(UPLOAD_DIR, { recursive: true });
app.use('/uploads', express.static(UPLOAD_DIR));

/* -------------------------------- Health --------------------------------- */
app.get('/api/health', (_req, res) => res.json({ ok: true }));

/* --------------------------------- APIs ---------------------------------- */
app.use('/api/auth', authRouter);
app.use('/api/posts', postsRouter);
app.use('/api/portfolio', portfolioRouter);
app.use('/api/projects', projectsRoutes);

// Optional billing & ledger APIs (comment out if not added)
app.use('/api/billing', billingRoutes);
app.use('/api/ledger', ledgerRoutes);
app.use('/api/admin/users', adminUsersRouter);

// example protected ping
app.get('/api/me/protected', authRequired, (req, res) => {
  res.json({ ok: true, user: req.user });
});

// Non-API routes you already have
app.use('/brand', brandRoutes);
app.use('/contact', contactRoutes);

/* ------------------------------- Me/Profile ------------------------------- */
// minimal sanitizer so we never leak sensitive fields
function sanitizeUser(u) {
  if (!u) return null;
  return {
    _id: u._id,
    email: u.email,
    name: u.name,
    role: u.role,
    avatarUrl: u.avatarUrl,
    // Keep a 'profile' shape for the client Profile.vue
    profile: {
      name: u.name || '',
      company: u.company || '',
      phone: u.phone || '',
      timezone: u.timezone || '',
      bio: u.bio || '',
      avatarUrl: u.avatarUrl || '',
    },
  };
}

// GET /api/me  -> current user (requires JWT)
app.get('/api/me', authRequired, (req, res) => {
  res.json(sanitizeUser(req.user));
});

// PATCH /api/profile -> update basic profile fields
app.patch('/api/profile', authRequired, async (req, res, next) => {
  try {
    const allowed = ['name', 'company', 'phone', 'timezone', 'bio', 'avatarUrl'];
    for (const k of allowed) {
      if (Object.prototype.hasOwnProperty.call(req.body, k)) {
        const v = req.body[k];
        if (typeof v === 'string') {
          req.user[k] = v.trim();
        } else if (v == null) {
          req.user[k] = undefined;
        } else {
          req.user[k] = v;
        }
      }
    }
    await req.user.save();
    res.json(sanitizeUser(req.user));
  } catch (err) {
    next(err);
  }
});

/* --------------------------- Serve Vue (dist) ---------------------------- */
// Serve the compiled client assets
app.use(express.static(DIST_DIR));

// SPA fallback: send index.html for any non-API, non-static route
// (Place AFTER all API routes so they take priority.)
app.get(/^(?!\/(api|uploads)\/?).*/, (_req, res) => {
  res.sendFile(path.join(DIST_DIR, 'index.html'));
});

/* ------------------------------ Error Trap ------------------------------- */
app.use((err, _req, res, _next) => {
  console.error('[Error]', err);
  res.status(err.status || 500).json({ error: err.message || 'Server error' });
});

/* --------------------------------- Boot ---------------------------------- */
app.listen(PORT, () => {
  console.log(`Magic Cat Software server listening on http://localhost:${PORT}`);
  console.log(`[Static] Serving client from: ${DIST_DIR}`);
  console.log(`[Static] Serving uploads from: ${UPLOAD_DIR}`);
});