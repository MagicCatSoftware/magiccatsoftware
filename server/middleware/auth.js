// server/middleware/auth.js
import jwt from 'jsonwebtoken';
import User from '../models/User.js';

const JWT_SECRET = process.env.JWT_SECRET || 'devsecret';

/* ------------------------------- token utils ------------------------------ */
/** Create a JWT for a user */
export function signToken(user, opts = {}) {
  const payload = { sub: user._id.toString() };
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '30d', ...opts });
}

/** Extract token from header, cookie, or query */
export function extractToken(req) {
  const h = (req.headers.authorization || req.headers.Authorization || '').toString();
  // case-insensitive "Bearer "
  if (h && /^bearer\s+/i.test(h)) return h.replace(/^bearer\s+/i, '').trim();
  if (req.cookies?.token) return req.cookies.token;
  if (req.query?.token) return req.query.token.toString();
  return null;
}

/* ------------------------------- core loaders ----------------------------- */
async function loadUserFromToken(token) {
  if (!token) return null;
  let decoded;
  try {
    decoded = jwt.verify(token, JWT_SECRET);
  } catch {
    return null; // invalid/expired
  }
  const userId = decoded.sub || decoded.id || decoded._id;
  if (!userId) return null;
  const user = await User.findById(userId);
  return user || null;
}

/* --------------------------------- guards -------------------------------- */
/** Optional auth: attaches req.user if token is valid; never throws. */
export async function authOptional(req, _res, next) {
  try {
    const token = extractToken(req);
    if (!token) return next();
    const user = await loadUserFromToken(token);
    if (user) req.user = user;
    // ignore invalid/expired silently
    return next();
  } catch (e) {
    // extra safety: never block public routes
    return next();
  }
}

/** Require a valid JWT and populate req.user; block banned accounts. */
export async function authRequired(req, res, next) {
  try {
    const token = extractToken(req);
    if (!token) return res.status(401).json({ error: 'Missing token' });

    const user = await loadUserFromToken(token);
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    if (user.banned) return res.status(403).json({ error: 'Account is banned' });

    req.user = user; // keep full doc (routes use req.user._id, role, siteOwner, etc.)
    return next();
  } catch (e) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
}

/** Role gate (treat siteOwner as admin). Usage: requireRole('admin') */
export function requireRole(role = 'admin') {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });

    // siteOwner always allowed
    if (req.user.siteOwner) return next();

    const have = String(req.user.role || '').toLowerCase();
    const need = String(role || '').toLowerCase();

    if (have !== need) {
      return res.status(403).json({ error: `Requires ${need}` });
    }
    return next();
  };
}
