// server/passport.js
import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { Strategy as FacebookStrategy } from 'passport-facebook';
import User from './models/User.js';

/* --------------------------- Callback URL setup --------------------------- */
const BASE = (process.env.OAUTH_CALLBACK_BASE || 'http://localhost:4000').replace(/\/+$/, '');
const GOOGLE_CALLBACK_URL =
  process.env.GOOGLE_CALLBACK_URL || `${BASE}/api/auth/google/callback`;
const FACEBOOK_CALLBACK_URL =
  process.env.FACEBOOK_CALLBACK_URL || `${BASE}/api/auth/facebook/callback`;

/* ------------------------- Owner / Role configuration --------------------- */
const OWNER_EMAIL = (process.env.OWNER_EMAIL || 'adom@magiccatsoftware.ca').toLowerCase();

const ROLE_ENUM =
  User.schema.path('role')?.enumValues && Array.isArray(User.schema.path('role').enumValues)
    ? User.schema.path('role').enumValues
    : null;

const DEFAULT_ROLE = ROLE_ENUM?.includes('user')
  ? 'user'
  : (ROLE_ENUM?.[0] ?? undefined);

const ADMIN_ALLOWED = ROLE_ENUM?.includes('admin');

/* -------------------------------- Helpers -------------------------------- */
function normalizeEmail(v) {
  return typeof v === 'string' ? v.trim().toLowerCase() : undefined;
}

function normalizeName(profile) {
  if (profile?.displayName) return profile.displayName;
  const given = profile?.name?.givenName || '';
  const family = profile?.name?.familyName || '';
  return [given, family].filter(Boolean).join(' ').trim() || undefined;
}

async function upsertOAuthUser({ provider, providerId, email, name, avatarUrl }) {
  const emailNorm = normalizeEmail(email);
  const q = emailNorm
    ? { $or: [{ provider, providerId }, { email: emailNorm }] }
    : { provider, providerId };

  // Determine ownership/admin promotion
  const userCount = await User.estimatedDocumentCount();
  const hasOwner  = await User.exists({ siteOwner: true });
  const isFirst   = userCount === 0;
  const isOwnerEmail = !!emailNorm && emailNorm === OWNER_EMAIL;
  const shouldBeOwner = isFirst || (!hasOwner && isOwnerEmail);

  let user = await User.findOne(q);

  if (!user) {
    const doc = {
      email: emailNorm,
      name,
      avatarUrl,
      provider,
      providerId,
      siteOwner: !!shouldBeOwner,
    };

    // Assign role if enum allows; owner prefers 'admin', else default
    const roleToSet = shouldBeOwner && ADMIN_ALLOWED ? 'admin' : DEFAULT_ROLE;
    if (roleToSet) doc.role = roleToSet;

    try {
      user = await User.create(doc);
    } catch (e) {
      // If role enum rejected, retry without role (keeps siteOwner flag)
      if (String(e?.message || '').includes('is not a valid enum value for path `role`')) {
        delete doc.role;
        user = await User.create(doc);
      } else {
        throw e;
      }
    }
  } else {
    let changed = false;

    if (name && user.name !== name) { user.name = name; changed = true; }
    if (avatarUrl && user.avatarUrl !== avatarUrl) { user.avatarUrl = avatarUrl; changed = true; }
    if (!user.provider || !user.providerId) { user.provider = provider; user.providerId = providerId; changed = true; }

    // If no owner exists yet and this is the configured owner email, promote now
    if (!hasOwner && isOwnerEmail) {
      if (!user.siteOwner) { user.siteOwner = true; changed = true; }
      if (ADMIN_ALLOWED && user.role !== 'admin') { user.role = 'admin'; changed = true; }
    }

    if (changed) await user.save();
  }

  return user;
}

/* -------------------------------- Google --------------------------------- */
passport.use(new GoogleStrategy(
  {
    clientID: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    callbackURL: GOOGLE_CALLBACK_URL,
  },
  async (_accessToken, _refreshToken, profile, done) => {
    try {
      const email = profile.emails?.[0]?.value;
      const name = normalizeName(profile);
      const avatar = profile.photos?.[0]?.value;
      const user = await upsertOAuthUser({
        provider: 'google',
        providerId: profile.id,
        email,
        name,
        avatarUrl: avatar,
      });
      done(null, user);
    } catch (e) { done(e); }
  }
));

/* ------------------------------- Facebook -------------------------------- */
const FACEBOOK_APP_ID =
  process.env.FACEBOOK_CLIENT_ID || process.env.FACEBOOK_APP_ID;
const FACEBOOK_APP_SECRET =
  process.env.FACEBOOK_CLIENT_SECRET || process.env.FACEBOOK_APP_SECRET;

passport.use(new FacebookStrategy(
  {
    clientID: FACEBOOK_APP_ID,
    clientSecret: FACEBOOK_APP_SECRET,
    callbackURL: FACEBOOK_CALLBACK_URL,
    profileFields: ['id', 'displayName', 'name', 'emails', 'photos'],
  },
  async (_accessToken, _refreshToken, profile, done) => {
    try {
      const email = profile.emails?.[0]?.value; // may be undefined if permission not granted
      const name = normalizeName(profile);
      const avatar = profile.photos?.[0]?.value;
      const user = await upsertOAuthUser({
        provider: 'facebook',
        providerId: profile.id,
        email,
        name,
        avatarUrl: avatar,
      });
      done(null, user);
    } catch (e) { done(e); }
  }
));

/* ----------------------------- Session glue ------------------------------ */
// Sessions aren't required for JWT, but harmless to include for OAuth handshake
passport.serializeUser((user, done) => done(null, user._id.toString()));
passport.deserializeUser(async (id, done) => {
  try {
    const u = await User.findById(id);
    done(null, u || false);
  } catch (e) { done(e); }
});

export { passport };


