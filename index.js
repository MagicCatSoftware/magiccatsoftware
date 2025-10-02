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



import authRouter from './server/src/routes/auth.js';
import postsRouter from './server/src/routes/posts.js';
import portfolioRouter from './server/src/routes/portfolio.js';
import clientProjectsRouter from './server/src/routes/clientProjects.js';
import { authRequired } from './server/src/middleware/auth.js';
import brandRoutes from './src/server/routes/brand.js';
import contactRoutes from './src/server/routes/contact.js';

const app = express();
const PORT = process.env.PORT || 4000;
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error('[Boot] MONGODB_URI is missing. cwd=', process.cwd());
  console.error('[Boot] Known env keys:', Object.keys(process.env).filter(k => k.startsWith('MONGO')));
  process.exit(1);
}
await mongoose.connect(uri);

// basic middleware
app.use(morgan('dev'));
app.use(express.json({ limit: '10mb' }));
app.use(cookieParser());

// CORS for your Vue client
app.use(cors({
  origin: CLIENT_URL,
  credentials: true
}));

// (Optional) session only for OAuth handshake (JWT used afterward)
app.use(session({
  secret: process.env.SESSION_SECRET || 'devsecret',
  resave: false,
  saveUninitialized: false
}));
app.use(passport.initialize());
app.use(passport.session());

// uploads dir
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.resolve(process.cwd(), 'uploads');
await fs.mkdir(UPLOAD_DIR, { recursive: true });
app.use('/uploads', express.static(UPLOAD_DIR));

// health
app.get('/api/health', (_req, res) => res.json({ ok: true }));

// routers
app.use('/api/auth', authRouter);
app.use('/api/posts', postsRouter);
app.use('/api/portfolio', portfolioRouter);
app.use('/api/client-projects', clientProjectsRouter);

// example protected ping
app.get('/api/me/protected', authRequired, (req, res) => {
  res.json({ ok: true, user: req.user });
});




// API routes
app.use('/brand', brandRoutes);
app.use('/contact', contactRoutes);


// In production, serve the built client
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
console.log(__dirname);
app.use(express.static('./public'));
app.get('*', (req, res) => {
res.sendFile(__dirname + '../client/dist/index.html');
});


app.listen(PORT, () => {
console.log(`Magic Cat Software server listening on http://localhost:${PORT}`);
});