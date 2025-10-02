import { Router } from 'express';
import Post from '../models/Post.js';
import { authOptional, authRequired, requireRole } from '../middleware/auth.js';

// If you don't have authOptional, you can create a no-op middleware that sets req.user = undefined and calls next().
const router = Router();

/* ------------------------------ utilities -------------------------------- */
function slugify(s) {
  return String(s || '')
    .toLowerCase().trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '');
}

async function uniqueSlug(baseSlug, excludeId = null) {
  let slug = baseSlug || 'post';
  let i = 1;
  // Ensure uniqueness; add -2, -3 suffixes if taken
  // eslint-disable-next-line no-constant-condition
  while (true) {
    // Exclude current ID if updating
    const q = excludeId ? { slug, _id: { $ne: excludeId } } : { slug };
    const exists = await Post.exists(q);
    if (!exists) return slug;
    i += 1;
    slug = `${baseSlug}-${i}`;
  }
}

/* -------------------------- public: list posts ---------------------------- */
// GET /api/posts?q=&limit=&page=&status=published|draft|all&all=1
// - Public: returns published only, as an array (backwards compatible).
// - Admin (all=1 or explicitly authenticated admin): returns { rows, total, page, limit } and can include drafts.
router.get('/', authOptional, async (req, res, next) => {
  try {
    const isAdmin = !!(req.user?.siteOwner || (req.user?.role || '').toLowerCase() === 'admin');
    const { q = '', page = 1, limit = 20, all, status } = req.query || {};

    const text = String(q || '').trim();
    const pg = Math.max(1, parseInt(page, 10) || 1);
    const lim = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));

    const query = {};
    if (text) {
      const rx = new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      query.$or = [{ title: rx }, { summary: rx }, { content: rx }, { tags: rx }];
    }

    const wantAll = !!all || (isAdmin && (status === 'all' || status === 'draft' || status === 'published'));
    if (!wantAll) {
      query.published = true;
    } else if (status === 'draft') {
      query.published = false;
    } else if (status === 'published') {
      query.published = true;
    }

    const [rows, total] = await Promise.all([
      Post.find(query)
        .sort({ createdAt: -1 })
        .skip((pg - 1) * lim)
        .limit(lim)
        .lean(),
      Post.countDocuments(query),
    ]);

    if (wantAll) {
      return res.json({ rows, total, page: pg, limit: lim });
    }
    // Public array response (compat with existing Blog.vue)
    return res.json(rows);
  } catch (e) {
    next(e);
  }
});

/* -------------------------- public: read by slug -------------------------- */
// GET /api/posts/:slug
// - Public can only read published posts.
// - Admin can read drafts too (if authenticated).
router.get('/:slug', authOptional, async (req, res, next) => {
  try {
    const isAdmin = !!(req.user?.siteOwner || (req.user?.role || '').toLowerCase() === 'admin');
    const slug = String(req.params.slug || '').trim();
    const query = { slug };
    if (!isAdmin) query.published = true;

    const p = await Post.findOne(query).lean();
    if (!p) return res.status(404).json({ error: 'Not found' });
    res.json(p);
  } catch (e) { next(e); }
});

/* ------------------------------ admin: create ----------------------------- */
// POST /api/posts
router.post('/', authRequired, requireRole('admin'), async (req, res, next) => {
  try {
    const {
      title = '',
      slug = '',
      summary = '',
      content = '',
      tags = [],
      published = false,
      coverImageUrl = '',
    } = req.body || {};

    if (!String(title).trim()) return res.status(400).json({ error: 'title is required' });

    const baseSlug = slugify(slug || title);
    const unique = await uniqueSlug(baseSlug);

    const doc = await Post.create({
      title: String(title).trim(),
      slug: unique,
      summary: String(summary || '').trim(),
      content: String(content || ''),
      tags: Array.isArray(tags) ? tags : String(tags || '').split(',').map(s => s.trim()).filter(Boolean),
      published: !!published,
      coverImageUrl: String(coverImageUrl || ''),
      authorId: req.user._id,
    });

    res.status(201).json(doc);
  } catch (e) { next(e); }
});

/* ------------------------------ admin: update ----------------------------- */
// PATCH /api/posts/:id
router.patch('/:id([0-9a-fA-F]{24})', authRequired, requireRole('admin'), async (req, res, next) => {
  try {
    const id = req.params.id;
    const p = await Post.findById(id);
    if (!p) return res.status(404).json({ error: 'Not found' });

    const allowed = ['title','slug','summary','content','tags','published','coverImageUrl'];
    for (const k of allowed) {
      if (Object.prototype.hasOwnProperty.call(req.body, k)) {
        let v = req.body[k];
        if (k === 'tags') {
          v = Array.isArray(v) ? v : String(v || '').split(',').map(s => s.trim()).filter(Boolean);
        } else if (typeof v === 'string') {
          v = v.trim();
        }
        p[k] = v;
      }
    }

    // slug uniqueness
    if (req.body.slug || req.body.title) {
      const base = slugify(p.slug || p.title);
      p.slug = await uniqueSlug(base, p._id);
    }

    await p.save();
    res.json(p);
  } catch (e) { next(e); }
});

/* ------------------------------ admin: delete ----------------------------- */
// DELETE /api/posts/:id
router.delete('/:id([0-9a-fA-F]{24})', authRequired, requireRole('admin'), async (req, res, next) => {
  try {
    const id = req.params.id;
    const p = await Post.findById(id);
    if (!p) return res.status(404).json({ error: 'Not found' });
    await Post.deleteOne({ _id: id });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

export default router;
