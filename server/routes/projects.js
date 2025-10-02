// server/routes/projects.js
import { Router } from 'express';
import Stripe from 'stripe';
import { authRequired, requireRole } from '../middleware/auth.js';
import Project from '../models/Project.js';

const router = Router();

// Stripe client with a hard timeout so requests don't hang
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
  apiVersion: '2024-06-20',
  timeout: 15000,
});

const STATUS = ['draft', 'pending_quote', 'quoted', 'pending_payment', 'active', 'completed', 'canceled'];
const normalizeStatus = (v) => {
  if (!v) return undefined;
  const s = String(v).toLowerCase();
  return STATUS.includes(s) ? s : undefined;
};

// Small in-memory cache for the reusable "Custom Project" product
let CACHED_CUSTOM_PRODUCT_ID = null;
async function getOrCreateCustomProjectProduct() {
  if (CACHED_CUSTOM_PRODUCT_ID) return CACHED_CUSTOM_PRODUCT_ID;

  // Try ENV first (and verify it exists in this mode)
  const envProd = (process.env.STRIPE_CUSTOM_PROJECT_PRODUCT_ID || '').trim();
  if (envProd && envProd !== 'prod_XXXXXXXXXXXX') {
    try {
      const p = await stripe.products.retrieve(envProd);
      CACHED_CUSTOM_PRODUCT_ID = p.id;
      return CACHED_CUSTOM_PRODUCT_ID;
    } catch (_) {
      // fall through to search/create
      console.warn('[projects] Provided STRIPE_CUSTOM_PROJECT_PRODUCT_ID not found; will search/create a product.');
    }
  }

  // Try to find a previously created product by metadata flag
  try {
    const found = await stripe.products.search({
      query: "metadata['magiccat_custom_project']:'1' AND active:'true'",
      limit: 1,
    });
    if (found.data?.[0]?.id) {
      CACHED_CUSTOM_PRODUCT_ID = found.data[0].id;
      return CACHED_CUSTOM_PRODUCT_ID;
    }
  } catch (e) {
    console.warn('[projects] product search failed; creating product:', e?.message || e);
  }

  // Create a reusable product
  const created = await stripe.products.create({
    name: 'Custom Project',
    description: 'One-off quoted project',
    metadata: { magiccat_custom_project: '1' },
    active: true,
  });
  CACHED_CUSTOM_PRODUCT_ID = created.id;
  console.log('[projects] created reusable product', created.id);
  return created.id;
}

/* -------------------------------- Create --------------------------------- */
router.post('/', authRequired, async (req, res, next) => {
  try {
    const { name, description = '', templateId = '', status } = req.body || {};
    if (!name?.trim()) return res.status(400).json({ error: 'name is required' });

    const doc = await Project.create({
      user: req.user._id,
      name: name.trim(),
      description: String(description || '').trim(),
      templateId: String(templateId || '').trim(),
      status: normalizeStatus(status) || 'pending_quote',
    });

    res.status(201).json(doc);
  } catch (e) { next(e); }
});

/* ------------------------------- List (mine) ------------------------------ */
router.get('/', authRequired, async (req, res, next) => {
  try {
    const { status = 'all', q = '' } = req.query || {};
    const query = { user: req.user._id };

    const st = normalizeStatus(status);
    if (st && status !== 'all') query.status = st;

    const text = String(q || '').trim();
    if (text) {
      query.$or = [
        { name:        { $regex: text, $options: 'i' } },
        { description: { $regex: text, $options: 'i' } },
      ];
    }

    const rows = await Project.find(query).sort({ createdAt: -1 }).lean();
    res.json(rows);
  } catch (e) { next(e); }
});

/* ===================== ADMIN (declare BEFORE any '/:id') ================== */
/* ----------------------------- Admin: list all ---------------------------- */
router.get('/admin', authRequired, requireRole('admin'), async (req, res, next) => {
  try {
    const { status = 'all', q = '', page = 1, limit = 50 } = req.query || {};
    const query = {};

    const st = normalizeStatus(status);
    if (st && status !== 'all') query.status = st;

    const text = String(q || '').trim();
    if (text) {
      query.$or = [
        { name:        { $regex: text, $options: 'i' } },
        { description: { $regex: text, $options: 'i' } },
      ];
    }

    const pg = Math.max(1, parseInt(page, 10) || 1);
    const lim = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));

    const [rows, total] = await Promise.all([
      Project.find(query)
        .sort({ createdAt: -1 })
        .skip((pg - 1) * lim)
        .limit(lim)
        .populate('user', 'email name') // <-- so AdminProjects can show user email/name
        .lean(),
      Project.countDocuments(query),
    ]);

    res.json({ total, page: pg, limit: lim, rows });
  } catch (e) { next(e); }
});

/* ------------------------------- Admin: quote ----------------------------- */
/**
 * Admin sets/updates a quote for a project:
 * body: { amount_cents, currency='cad', priceId?, notes? }
 * - Sets project.quote = {...}
 * - Sets status -> 'quoted'
 */
router.patch('/:id([0-9a-fA-F]{24})/quote', authRequired, requireRole('admin'), async (req, res, next) => {
  try {
    const {
      amount_cents,
      currency = 'cad',
      priceId = '',
      notes = '',
    } = req.body || {};

    const amt = Number.isFinite(+amount_cents) ? Math.round(+amount_cents) : null;
    if (amt == null || amt < 0) {
      return res.status(400).json({ error: 'amount_cents must be a non-negative integer (cents)' });
    }

    const quote = {
      amount_cents: amt,
      currency: String(currency || 'cad').toLowerCase(),
      priceId: String(priceId || ''),
      notes: String(notes || ''),
      createdBy: req.user._id,
      createdAt: new Date(),
    };

    const updated = await Project.findByIdAndUpdate(
      req.params.id,
      { $set: { quote, status: 'quoted' } },
      { new: true }
    );
    if (!updated) return res.status(404).json({ error: 'Project not found' });

    res.json(updated);
  } catch (e) { next(e); }
});

/* ----------------------------- Admin: unquote ----------------------------- */
/** Remove quote and revert status to pending_quote */
router.delete('/:id([0-9a-fA-F]{24})/quote', authRequired, requireRole('admin'), async (req, res, next) => {
  try {
    const updated = await Project.findByIdAndUpdate(
      req.params.id,
      { $unset: { quote: 1 }, $set: { status: 'pending_quote' } },
      { new: true }
    );
    if (!updated) return res.status(404).json({ error: 'Project not found' });
    res.json(updated);
  } catch (e) { next(e); }
});

/* ------------------- Admin: create Stripe Price + attach ------------------ */
router.post('/:id([0-9a-fA-F]{24})/quote/stripe-price', authRequired, requireRole('admin'), async (req, res, next) => {
  const startedAt = Date.now();
  const projectId = req.params.id;

  try {
    // Validate inputs
    let { amount_cents, currency = 'cad', productId, nickname } = req.body || {};
    const amt = Number.isFinite(+amount_cents) ? Math.round(+amount_cents) : NaN;
    if (!Number.isFinite(amt) || amt <= 0) {
      return res.status(400).json({ error: 'amount_cents must be integer cents > 0' });
    }
    currency = String(currency || 'cad').toLowerCase().trim();
    nickname = nickname || `Project ${projectId} • ${new Date().toISOString().slice(0,10)}`;

    // Candidate product id from body or ENV; ignore placeholders
    let candidate = (productId || process.env.STRIPE_CUSTOM_PROJECT_PRODUCT_ID || '').trim();
    if (candidate === 'prod_XXXXXXXXXXXX') candidate = '';

    // Verify candidate exists in this mode; otherwise fallback to reusable product
    let effectiveProductId = null;
    if (candidate) {
      try {
        const p = await stripe.products.retrieve(candidate);
        effectiveProductId = p.id;
      } catch (err) {
        if (err?.code === 'resource_missing') {
          console.warn('[projects] stripe-price: provided productId not found; falling back to custom product.');
          effectiveProductId = await getOrCreateCustomProjectProduct();
        } else {
          throw err;
        }
      }
    } else {
      effectiveProductId = await getOrCreateCustomProjectProduct();
    }

    // Idempotency: avoid duplicate prices on retries
    const idemKey = `price:${projectId}:${amt}:${currency}:${effectiveProductId}`;

    console.log('[projects] stripe-price: creating price', {
      projectId, amount_cents: amt, currency, productId: effectiveProductId, idemKey
    });

    const price = await stripe.prices.create({
      unit_amount: amt,
      currency,
      product: effectiveProductId,
      nickname,
    }, { idempotencyKey: idemKey });

    // Save quote onto project
    const patch = {
      quote: {
        amount_cents: amt,
        currency,
        priceId: price.id,
        notes: `Auto-created price ${price.id}`,
        createdBy: req.user._id,
        createdAt: new Date(),
      },
      status: 'quoted',
    };

    const updated = await Project.findByIdAndUpdate(projectId, { $set: patch }, { new: true });
    if (!updated) return res.status(404).json({ error: 'Project not found' });

    console.log('[projects] stripe-price: success', { projectId, ms: Date.now() - startedAt });
    return res.json(updated);
  } catch (e) {
    console.error('[projects] stripe-price: error', e?.type || '', e?.message || e);
    if (e && (e.type === 'StripeConnectionError' || /request timed out/i.test(String(e.message)))) {
      return res.status(504).json({ error: 'Stripe timed out creating the price. Please retry.' });
    }
    if (e?.code === 'resource_missing') {
      return res.status(400).json({ error: 'Stripe resource not found (check product id and mode).' });
    }
    return next(e);
  }
});

/* ------------------------------ Get one (id) ------------------------------ */
/* Keep this AFTER '/admin' and use ObjectId regex so paths like 'admin' don't match */
router.get('/:id([0-9a-fA-F]{24})', authRequired, async (req, res, next) => {
  try {
    const p = await Project.findOne({ _id: req.params.id, user: req.user._id }).lean();
    if (!p) return res.status(404).json({ error: 'Not found' });
    res.json(p);
  } catch (e) { next(e); }
});

/* ------------------------------ Update basics ----------------------------- */
router.patch('/:id([0-9a-fA-F]{24})', authRequired, async (req, res, next) => {
  try {
    const allowed = ['name', 'description', 'status'];
    const patch = {};
    for (const k of allowed) {
      if (Object.prototype.hasOwnProperty.call(req.body, k)) {
        let v = req.body[k];
        if (k === 'status') {
          v = normalizeStatus(v);
          if (!v) continue; // ignore invalid statuses
        }
        if (typeof v === 'string') v = v.trim();
        patch[k] = v;
      }
    }
    const p = await Project.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id },
      { $set: patch },
      { new: true }
    );
    if (!p) return res.status(404).json({ error: 'Not found' });
    res.json(p);
  } catch (e) { next(e); }
});

export default router;



