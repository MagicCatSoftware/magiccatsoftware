import express from 'express';
import Stripe from 'stripe';
import User from '../models/User.js';
import Project from '../models/Project.js';
import LedgerEntry from '../models/LedgerEntry.js';

const router = express.Router();
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
  apiVersion: '2024-06-20',
  timeout: 15000,
});
const WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET;

/* ------------------------------ helpers ---------------------------------- */
function moneyCents(n) { const x = Math.round(Number(n ?? 0)); return Number.isFinite(x) ? x : 0; }

async function ledgerOnce(extId, row) {
  const exists = await LedgerEntry.exists({ descriptionExtId: extId });
  if (!exists) await LedgerEntry.create({ ...row, descriptionExtId: extId });
}

async function markProjectPaid({ projectId, amount_cents, currency, sessionId, paymentIntentId, priceId, customerId }) {
  if (!projectId) return null;
  const p = await Project.findById(projectId);
  if (!p) return null;

  // already finalized?
  if (p.status === 'active' || p.paidAt) return p;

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

/* IMPORTANT: mount with RAW BODY before express.json() in index.js */
router.post('/', express.raw({ type: 'application/json' }), async (req, res) => {
  const sig = req.headers['stripe-signature'];
  let event;

  try {
    if (!WEBHOOK_SECRET) throw new Error('STRIPE_WEBHOOK_SECRET not set');
    event = stripe.webhooks.constructEvent(req.body, sig, WEBHOOK_SECRET);
  } catch (err) {
    console.error('[Stripe] Webhook signature failure:', err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  try {
    switch (event.type) {
      /* ---------------- checkout.session.completed ---------------- */
      case 'checkout.session.completed': {
        const base = event.data.object;
        // Get full session w/ PI + line items
        const sess = await stripe.checkout.sessions.retrieve(base.id, {
          expand: ['payment_intent', 'line_items.data.price.product', 'customer'],
        });

        const email = sess.customer_details?.email || sess.customer_email || null;
        let user = null;
        if (sess.metadata?.userId) {
          user = await User.findById(sess.metadata.userId);
        } else if (email) {
          user = await User.findOne({ email: email.toLowerCase() });
        }
        if (user && sess.customer) {
          const cid = typeof sess.customer === 'object' ? sess.customer.id : sess.customer;
          if (user.stripeCustomerId !== cid) { user.stripeCustomerId = cid; await user.save(); }
        }

        const projectId = sess.metadata?.projectId || sess.client_reference_id || null;
        const price = sess.line_items?.data?.[0]?.price || null;
        const priceId = price?.id || sess.metadata?.priceId || null;
        const currency = (sess.currency || price?.currency || 'cad').toLowerCase();
        const amount_cents = moneyCents(sess.amount_total ?? price?.unit_amount ?? 0);
        const paymentIntentId = typeof sess.payment_intent === 'object' ? sess.payment_intent.id : sess.payment_intent;
        const customerId = typeof sess.customer === 'object' ? sess.customer.id : sess.customer;

        // Idempotent ledger
        await ledgerOnce(`cs_${sess.id}`, {
          user: user?._id || undefined,
          type: 'Income',
          description: `Payment: ${price?.product?.name || 'Project'} (Checkout)`,
          projectId: projectId || undefined,
          projectName: price?.product?.name || undefined,
          amount: amount_cents,
          currency,
          date: new Date(),
        });

        // Finalize project
        await markProjectPaid({
          projectId, amount_cents, currency,
          sessionId: sess.id, paymentIntentId, priceId, customerId,
        });

        break;
      }

      /* ---------------- payment_intent.succeeded (extra safety) -------------- */
      case 'payment_intent.succeeded': {
        const pi = event.data.object;

        // If this came from Checkout, metadata should include projectId/priceId
        const projectId =
          pi.metadata?.projectId ||
          null;

        // If no projectId in metadata, try to infer from the first charge's line items (best-effort)
        let priceId = pi.metadata?.priceId || null;
        if (!priceId && pi.latest_charge) {
          try {
            const ch = await stripe.charges.retrieve(pi.latest_charge);
            // priceId cannot be pulled directly from a charge; leave as null if unknown
          } catch { /* ignore */ }
        }

        const amount_cents = moneyCents(pi.amount_received ?? pi.amount ?? 0);
        const currency = (pi.currency || 'cad').toLowerCase();
        const customerId = pi.customer || null;

        // Ledger (idempotent)
        await ledgerOnce(`pi_${pi.id}`, {
          user: undefined, // not always known here; checkout.session handler will set one
          type: 'Income',
          description: `Payment Intent ${pi.id} succeeded`,
          projectId: projectId || undefined,
          amount: amount_cents,
          currency,
          date: new Date(),
        });

        // Finalize project if we know it
        if (projectId) {
          await markProjectPaid({
            projectId,
            amount_cents,
            currency,
            sessionId: null,
            paymentIntentId: pi.id,
            priceId,
            customerId,
          });
        }
        break;
      }

      /* ---------------- invoice.paid (subscriptions/invoices) ---------------- */
      case 'invoice.paid': {
        const inv = event.data.object;
        const customerId = inv.customer;
        let user = await User.findOne({ stripeCustomerId: customerId });
        if (!user && inv.customer_email) {
          user = await User.findOne({ email: inv.customer_email.toLowerCase() });
        }

        const amount_cents = moneyCents(inv.amount_paid ?? inv.amount_due ?? 0);
        const currency = (inv.currency || 'cad').toLowerCase();

        await ledgerOnce(`in_${inv.id}`, {
          user: user?._id || undefined,
          type: 'Income',
          description: `Invoice paid: ${inv.number || inv.id}`,
          amount: amount_cents,
          currency,
          date: new Date((inv.status_transitions?.paid_at || inv.created) * 1000),
        });

        // Attempt to map invoice -> project
        let projectId = inv.metadata?.projectId || null;
        if (!projectId && inv.lines?.data?.length) {
          const linePriceId = inv.lines.data[0]?.price?.id;
          if (linePriceId) {
            const candidate = await Project.findOne({ 'quote.priceId': linePriceId }).select('_id');
            if (candidate) projectId = String(candidate._id);
          }
        }
        if (projectId) {
          await markProjectPaid({
            projectId,
            amount_cents,
            currency,
            sessionId: null,
            paymentIntentId: inv.payment_intent || null,
            priceId: inv.lines?.data?.[0]?.price?.id || null,
            customerId,
          });
        }
        break;
      }

      /* ------------------------ refunds -> ledger ---------------------------- */
      case 'charge.refunded':
      case 'charge.refund.updated':
      case 'refund.updated':
      case 'refund.created': {
        const obj = event.data.object;
        let amount = 0, currency = 'cad', refundId = obj.id, chargeId = obj.charge;

        if (obj.object === 'refund') {
          amount = moneyCents(obj.amount ?? 0);
          currency = (obj.currency || 'cad').toLowerCase();
        } else if (obj.object === 'charge' && obj.refunded && obj.amount_refunded) {
          amount = moneyCents(obj.amount_refunded ?? 0);
          currency = (obj.currency || 'cad').toLowerCase();
          refundId = `charge:${obj.id}`;
          chargeId = obj.id;
        } else {
          break;
        }

        // We won't try to map to a project for refunds here; just ledger it
        await ledgerOnce(`rf_${refundId}`, {
          type: 'Expense',
          description: `Refund${chargeId ? ` for charge ${chargeId}` : ''}`,
          amount,
          currency,
          date: new Date(),
        });
        break;
      }

      default:
        // ignore others
        break;
    }

    res.json({ received: true });
  } catch (e) {
    console.error('[Stripe] webhook handler error:', e);
    res.status(500).json({ error: 'Webhook handler failed' });
  }
});

export default router;
