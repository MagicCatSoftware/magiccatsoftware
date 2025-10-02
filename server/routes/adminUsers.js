// server/routes/adminUsers.js
import { Router } from 'express';
import { authRequired, requireRole } from '../middleware/auth.js';
import User from '../models/User.js';

const router = Router();

// Apply admin guard to everything in this router
router.use(authRequired, requireRole('admin'));

/* ------------------------------- list users ------------------------------- */
// GET /api/admin/users?q=&role=&banned=&page=&limit=
router.get('/', async (req, res, next) => {
  try {
    const {
      q = '',
      role = 'all',   // 'all' | 'user' | 'admin' | any valid role in your schema
      banned,         // '1' | '0' | undefined
      page = 1,
      limit = 20,
    } = req.query || {};

    const query = {};

    const text = String(q || '').trim();
    if (text) {
      const rx = new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      query.$or = [{ email: rx }, { name: rx }];
    }

    const uRole = String(role || 'all').toLowerCase();
    if (uRole !== 'all') {
      query.role = uRole;
    }

    if (banned === '1') query.banned = true;
    if (banned === '0') query.banned = false;

    const pg = Math.max(1, parseInt(page, 10) || 1);
    const lim = Math.min(200, Math.max(1, parseInt(limit, 10) || 20));

    const [rows, total] = await Promise.all([
      User.find(query)
        .sort({ createdAt: -1 })
        .skip((pg - 1) * lim)
        .limit(lim)
        .select('email name role siteOwner banned note provider avatarUrl stripeCustomerId createdAt updatedAt')
        .lean(),
      User.countDocuments(query),
    ]);

    res.json({ total, page: pg, limit: lim, rows });
  } catch (e) {
    next(e);
  }
});

/* --------------------------------- update -------------------------------- */
// PATCH /api/admin/users/:id
router.patch('/:id', async (req, res, next) => {
  try {
    const id = req.params.id;
    const allowed = ['name', 'role', 'banned', 'note'];
    const patch = {};

    for (const k of allowed) {
      if (Object.prototype.hasOwnProperty.call(req.body, k)) {
        patch[k] = req.body[k];
      }
    }

    // Load target user to enforce safety rails
    const target = await User.findById(id);
    if (!target) return res.status(404).json({ error: 'User not found' });

    // Safety: never ban or demote the site owner
    if (target.siteOwner) {
      if ('role' in patch && String(patch.role).toLowerCase() !== String(target.role).toLowerCase()) {
        return res.status(400).json({ error: 'Cannot change role of the site owner' });
      }
      if ('banned' in patch && !!patch.banned !== !!target.banned) {
        return res.status(400).json({ error: 'Cannot ban the site owner' });
      }
    }

    // Optional: prevent an admin from demoting themselves
    if (String(req.user._id) === String(target._id) && 'role' in patch) {
      const nextRole = String(patch.role || '').toLowerCase();
      const curRole = String(target.role || '').toLowerCase();
      if (curRole === 'admin' && nextRole !== 'admin') {
        return res.status(400).json({ error: 'Admins cannot demote themselves' });
      }
    }

    // If role has enum, verify
    const rolePath = User.schema.path('role');
    if ('role' in patch && rolePath?.enumValues?.length) {
      const v = String(patch.role || '');
      if (!rolePath.enumValues.includes(v)) {
        return res.status(400).json({ error: `Invalid role: ${v}` });
      }
    }

    Object.assign(target, patch);
    await target.save();

    const shaped = await User.findById(target._id)
      .select('email name role siteOwner banned note provider avatarUrl stripeCustomerId createdAt updatedAt')
      .lean();

    res.json(shaped);
  } catch (e) {
    next(e);
  }
});

/* -------------------------------- ban/unban ------------------------------- */
// POST /api/admin/users/:id/ban
router.post('/:id/ban', async (req, res, next) => {
  try {
    const u = await User.findById(req.params.id);
    if (!u) return res.status(404).json({ error: 'User not found' });
    if (u.siteOwner) return res.status(400).json({ error: 'Cannot ban the site owner' });
    u.banned = true;
    await u.save();
    res.json({
      _id: u._id, email: u.email, name: u.name, role: u.role, siteOwner: u.siteOwner,
      banned: u.banned, note: u.note, provider: u.provider, avatarUrl: u.avatarUrl,
      stripeCustomerId: u.stripeCustomerId, createdAt: u.createdAt, updatedAt: u.updatedAt
    });
  } catch (e) { next(e); }
});

// POST /api/admin/users/:id/unban
router.post('/:id/unban', async (req, res, next) => {
  try {
    const u = await User.findById(req.params.id);
    if (!u) return res.status(404).json({ error: 'User not found' });
    u.banned = false;
    await u.save();
    res.json({
      _id: u._id, email: u.email, name: u.name, role: u.role, siteOwner: u.siteOwner,
      banned: u.banned, note: u.note, provider: u.provider, avatarUrl: u.avatarUrl,
      stripeCustomerId: u.stripeCustomerId, createdAt: u.createdAt, updatedAt: u.updatedAt
    });
  } catch (e) { next(e); }
});

/* --------------------------------- delete -------------------------------- */
// DELETE /api/admin/users/:id
router.delete('/:id', async (req, res, next) => {
  try {
    const u = await User.findById(req.params.id);
    if (!u) return res.status(404).json({ error: 'User not found' });
    if (u.siteOwner) return res.status(400).json({ error: 'Cannot delete the site owner' });
    if (String(u._id) === String(req.user._id)) {
      return res.status(400).json({ error: 'You cannot delete your own account' });
    }
    await User.deleteOne({ _id: u._id });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

export default router;