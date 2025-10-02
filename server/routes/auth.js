// server/routes/auth.js
import { Router } from 'express';
import passport from 'passport';
import jwt from 'jsonwebtoken'; // optional if you prefer signToken helper only
import '../passport.js';
import { authRequired, signToken } from '../middleware/auth.js';

const router = Router();
const CLIENT_URL = (process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/+$/, '');

/* Current user (protected) */
router.get('/me', authRequired, (req, res) => {
  const { _id, email, name, avatarUrl, role, siteOwner, stripeCustomerId } = req.user || {};
  res.json({ _id, email, name, avatarUrl, role, siteOwner, stripeCustomerId });
});

/* Google OAuth */
router.get('/google', passport.authenticate('google', { scope: ['openid', 'email', 'profile'], prompt: 'select_account' }));

router.get('/google/callback',
  passport.authenticate('google', { session: false, failureRedirect: `${CLIENT_URL}/login?error=google` }),
  async (req, res) => {
    try {
      const token = signToken(req.user);
      const url = new URL(`${CLIENT_URL}/oauth`);
      url.searchParams.set('token', token);
      return res.redirect(url.toString());
    } catch (e) {
      console.error('[auth] google callback error:', e);
      return res.redirect(`${CLIENT_URL}/login?error=token`);
    }
  }
);

/* Facebook OAuth (only if keys present) */
const FB_ID = process.env.FACEBOOK_CLIENT_ID || process.env.FACEBOOK_APP_ID;
const FB_SECRET = process.env.FACEBOOK_CLIENT_SECRET || process.env.FACEBOOK_APP_SECRET;

if (FB_ID && FB_SECRET) {
  router.get('/facebook', passport.authenticate('facebook', { scope: ['email'] }));

  router.get('/facebook/callback',
    passport.authenticate('facebook', { session: false, failureRedirect: `${CLIENT_URL}/login?error=facebook` }),
    async (req, res) => {
      try {
        const token = signToken(req.user);
        const url = new URL(`${CLIENT_URL}/oauth`);
        url.searchParams.set('token', token);
        return res.redirect(url.toString());
      } catch (e) {
        console.error('[auth] facebook callback error:', e);
        return res.redirect(`${CLIENT_URL}/login?error=token`);
      }
    }
  );
}

/* Optional logout stub so client POST doesn't 404 */
router.post('/logout', (_req, res) => res.json({ ok: true }));

export default router;


