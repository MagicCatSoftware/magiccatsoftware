// server/routes/billing.js
import { Router } from 'express';
import Stripe from 'stripe';
import { authRequired } from '../middleware/auth.js';
import User from '../models/User.js';
import Project from '../models/Project.js';
import LedgerEntry from '../models/LedgerEntry.js';

const router = Router();
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
  apiVersion: '2024-06-20',
  timeout: 15000, // fail fast instead of hanging
});

// Trim trailing slash for safe URL joins
const CLIENT_URL = (process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/+$/, '');

/* --------------------------------- Helpers -------------------------------- */
function priceDisplay(cents, currency) {
  if (cents == null) return '—';
  const cur = String(currency || 'usd').toUpperCase();
  return `${(cents / 100).toFixed(2)} ${cur}`;
}
function safeLines(v) {
  return String(v || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
}
function joinUrl(base, path) {
  const p = path?.startsWith('/') ? path : `/${path || ''}`;
  return `${base}${p}`;
}
function moneyCents(n) {
  const x = Math.round(Number(n ?? 0));
  return Number.isFinite(x) ? x : 0;
}
async function ensureUserStripeCustomer(user) {
  if (user.stripeCustomerId) return user.stripeCustomerId;
  const customer = await stripe.customers.create({
    email: user.email,
    name: user.name,
    metadata: { userId: String(user._id) },
  });
  user.stripeCustomerId = customer.id;
  await user.save();
  return customer.id;
}

/** Mark a project paid/active (idempotent). Safe to call repeatedly. */
async function markProjectPaid({ projectId, amount_cents, currency, sessionId, paymentIntentId, priceId, customerId }) {
  if (!projectId) return null;
  const p = await Project.findById(projectId);
  if (!p) return null;

  // Already finalized?
  if (p.status === 'active' || p.paidAt) return p;

  // Merge quote info if missing
  if (!p.quote) p.quote = {};
  if (priceId && !p.quote.priceId) p.quote.priceId = priceId;
  if (amount_cents && !p.quote.amount_cents) p.quote.amount_cents = amount_cents;
  if (currency && !p.quote.currency) p.quote.currency = currency;

  p.status = 'active';
  p.paidAt = new Date();
  p.stripe = {
    ...(p.stripe || {}),
    checkoutSessionId: sessionId || p.stripe?.checkoutSessionId,
    paymentIntentId: paymentIntentId || p.stripe?.paymentIntentId,
    customerId: customerId || p.stripe?.customerId,
    priceId: priceId || p.stripe?.priceId,
    amount_cents: amount_cents ?? p.stripe?.amount_cents,
    currency: currency || p.stripe?.currency,
  };
  await p.save();
  return p;
}

async function ledgerOnce(extId, row) {
  const exists = await LedgerEntry.exists({ descriptionExtId: extId });
  if (!exists) await LedgerEntry.create({ ...row, descriptionExtId: extId });
}

/* -------------------------- List purchasable items ------------------------- */
router.get('/products', authRequired, async (_req, res) => {
  try {
    const prices = await stripe.prices.list({
      active: true,
      expand: ['data.product'],
      limit: 100,
    });

    const mapped = prices.data.map((p) => {
      const prod = p.product;
      const recurring = !!p.recurring;
      return {
        id: prod.id,
        name: prod.name,
        subtitle: prod.metadata?.subtitle || '',
        long_description: prod.description || '',
        default_price_id: p.id,
        price_cents: p.unit_amount ?? null,
        currency: p.currency || 'usd',
        price_display: priceDisplay(p.unit_amount, p.currency),
        recurring: recurring
          ? {
              interval: p.recurring.interval,
              interval_count: p.recurring.interval_count,
            }
          : null,
        features: safeLines(prod.metadata?.features),
      };
    });

    res.json(mapped);
  } catch (e) {
    console.error('[billing] GET /products error:', e);
    res.status(500).json({ error: 'Failed to load products' });
  }
});

/* ------------------------------ Single product ----------------------------- */
router.get('/products/:id', authRequired, async (req, res) => {
  try {
    const id = String(req.params.id || '');
    if (!id.startsWith('prod_')) {
      return res.status(400).json({ error: 'Expected a Stripe product id (prod_*)' });
    }
    const pro = await stripe.products.retrieve(id);
    const price = (await stripe.prices.list({ product: pro.id, active: true, limit: 1 })).data[0] || null;
    res.json({
      id: pro.id,
      name: pro.name,
      long_description: pro.description || '',
      default_price_id: price?.id || null,
      price_display: price ? `${(price.unit_amount/100).toFixed(2)} ${String(price.currency).toUpperCase()}` : '—',
      currency: price?.currency || 'usd',
      price_cents: price?.unit_amount ?? null,
    });
  } catch (e) {
    console.error('[billing] GET /products/:id error:', e);
    res.status(e?.statusCode || 500).json({ error: 'Failed to load product' });
  }
});

/* ------------------------ Create Stripe Checkout Session ------------------- */
/**
 * Body:
 * - priceId (string, required)
 * - projectTemplateId (string, optional)  // internal label
 * - projectId (string, optional)          // DB project id to mark paid later
 * - mode ('payment' | 'subscription') default: 'payment'
 * - quantity (number) default: 1
 * - successPath (string) default: '/checkout/success'
 * - cancelPath (string)  default: '/checkout/cancel'
 */
router.post('/create-checkout-session', authRequired, async (req, res) => {
  try {
    const {
      priceId,
      projectTemplateId = '',
      projectId = '',
      mode = 'payment',
      quantity = 1,
      successPath = '/checkout/success',
      cancelPath = '/checkout/cancel',
    } = req.body || {};

    if (!priceId) return res.status(400).json({ error: 'priceId is required' });

    const user = await User.findById(req.user._id);
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    // Ensure Stripe customer (and use ONLY 'customer', not customer_email)
    const customerId = await ensureUserStripeCustomer(user);

    // Validate price id (better error than 500)
    try { await stripe.prices.retrieve(priceId); }
    catch { return res.status(400).json({ error: 'Invalid priceId' }); }

    const okProjectId = String(projectId || '').trim() || undefined;

    // Build success/cancel URLs (include project id for client convenience)
    const successUrl = `${joinUrl(CLIENT_URL, successPath)}?session_id={CHECKOUT_SESSION_ID}${okProjectId ? `&project=${okProjectId}` : ''}`;
    const cancelUrl  = okProjectId ? joinUrl(CLIENT_URL, `/projects/${okProjectId}`) : joinUrl(CLIENT_URL, cancelPath);

    const session = await stripe.checkout.sessions.create({
      mode,
      customer: customerId,
      line_items: [{ price: priceId, quantity: Number(quantity) || 1 }],
      success_url: successUrl,
      cancel_url: cancelUrl,
      allow_promotion_codes: true,

      // Carry metadata for both the session and the underlying payment intent
      metadata: {
        userId: String(user._id),
        projectTemplateId: String(projectTemplateId || ''),
        projectId: okProjectId || '',
        priceId: priceId,
      },
      payment_intent_data: {
        metadata: {
          userId: String(user._id),
          projectTemplateId: String(projectTemplateId || ''),
          projectId: okProjectId || '',
          priceId: priceId,
        },
      },

      client_reference_id: okProjectId,
      // DO NOT set customer_email when 'customer' is provided — Stripe forbids both
      // customer_email: user.email,
    });

    res.json({ url: session.url });
  } catch (e) {
    console.error('[billing] POST /create-checkout-session error:', e);
    res.status(500).json({ error: 'Failed to create checkout session' });
  }
});

/* ---------------------------- Customer Portal ----------------------------- */
router.post('/portal', authRequired, async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    const customerId = await ensureUserStripeCustomer(user);

    // Prefer explicit configuration via env, else try to find one
    let configurationId = (process.env.STRIPE_PORTAL_CONFIGURATION_ID || '').trim();
    if (!configurationId) {
      const confs = await stripe.billingPortal.configurations.list({ limit: 100 });
      const def = confs.data.find(c => c.is_default) || confs.data.find(c => c.active);
      configurationId = def?.id || '';
    }

    const args = {
      customer: customerId,
      return_url: `${CLIENT_URL}/billing`,
    };
    if (configurationId) args.configuration = configurationId;

    const portal = await stripe.billingPortal.sessions.create(args);
    res.json({ url: portal.url });
  } catch (e) {
    const msg = String(e?.message || '');
    if (msg.includes('No configuration provided') || msg.includes('default configuration')) {
      return res.status(400).json({
        error: 'No Customer Portal configuration found in this Stripe mode.',
        fix: 'Create a default Customer Portal configuration in the Stripe Dashboard (ensure you are in TEST mode for test keys), or set STRIPE_PORTAL_CONFIGURATION_ID.',
        dashboard_hint: 'Stripe → Test mode → Settings → Billing → Customer portal → Enable + Save',
      });
    }
    console.error('[billing] POST /portal error:', e);
    res.status(500).json({ error: 'Failed to create portal session' });
  }
});

/* ------------------------------- Invoices --------------------------------- */
router.get('/invoices', authRequired, async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user?.stripeCustomerId) return res.json([]);

    const { data } = await stripe.invoices.list({
      customer: user.stripeCustomerId,
      limit: 24,
    });

    const shaped = data.map((inv) => ({
      id: inv.id,
      number: inv.number,
      status: inv.status,
      created: inv.created, // epoch seconds
      hosted_invoice_url: inv.hosted_invoice_url,
      currency: inv.currency,
      amount_due: inv.amount_due,
      amount_paid: inv.amount_paid,
      amount_remaining: inv.amount_remaining,
      price_display: priceDisplay(inv.amount_due, inv.currency),
      description: inv.description || '',
    }));

    res.json(shaped);
  } catch (e) {
    console.error('[billing] GET /invoices error:', e);
    res.status(500).json({ error: 'Failed to load invoices' });
  }
});

/* -------- Fallback verifier: finalize project if webhook is delayed ------- */
router.get('/sessions/:sessionId', authRequired, async (req, res) => {
  try {
    const sess = await stripe.checkout.sessions.retrieve(req.params.sessionId, {
      expand: ['payment_intent', 'line_items.data.price.product', 'customer'],
    });

    if (sess.payment_status === 'paid') {
      const price = sess.line_items?.data?.[0]?.price || null;
      const priceId = price?.id || sess.metadata?.priceId || null;
      const currency = (sess.currency || price?.currency || 'cad').toLowerCase();
      const amount_cents = moneyCents(sess.amount_total ?? price?.unit_amount ?? 0);
      const projectId = sess.metadata?.projectId || sess.client_reference_id || null;

      await markProjectPaid({
        projectId,
        amount_cents,
        currency,
        sessionId: sess.id,
        paymentIntentId: typeof sess.payment_intent === 'object' ? sess.payment_intent.id : sess.payment_intent,
        priceId,
        customerId: typeof sess.customer === 'object' ? sess.customer.id : sess.customer,
      });

      await ledgerOnce(`cs_${sess.id}`, {
        user: req.user._id,
        type: 'Income',
        description: `Payment: ${price?.product?.name || 'Project'} (Checkout)`,
        projectId: projectId || undefined,
        projectName: price?.product?.name || undefined,
        amount: amount_cents,
        currency,
        date: new Date(),
      });
    }

    res.json({ ok: true, session: { id: sess.id, payment_status: sess.payment_status } });
  } catch (e) {
    console.error('[billing] GET /sessions/:sessionId error:', e);
    res.status(500).json({ error: 'Failed to verify session' });
  }
});

export default router;


