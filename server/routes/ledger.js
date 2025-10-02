import { Router } from 'express';
import mongoose from 'mongoose';
import { authRequired, requireRole } from '../middleware/auth.js';
import LedgerEntry from '../models/LedgerEntry.js';

const router = Router();

// Admin-only
router.use(authRequired, requireRole('admin'));

/**
 * GET /api/ledger
 * Query:
 *  - type: 'Income' | 'Expense' | 'all' (default 'all')
 *  - q: text search in description/projectName
 *  - user: ObjectId (filter by user)
 *  - from: ISO date (inclusive)
 *  - to:   ISO date (inclusive)
 *  - page: number (default 1)            // ignored when all=1
 *  - limit: number | '0' | 'all' | 'max' // 0/all/max means "no limit"
 *  - all: '1'                            // force "no limit"
 */
router.get('/', async (req, res, next) => {
  try {
    const {
      type = 'all',
      q = '',
      user = '',
      from = '',
      to = '',
      page = 1,
      limit = 50,
      all = ''
    } = req.query || {};

    const query = {};

    // Type filter
    const t = String(type).trim();
    if (t === 'Income' || t === 'Expense') {
      query.type = t;
    }

    // Text search
    const text = String(q || '').trim();
    if (text) {
      const rx = new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      query.$or = [{ description: rx }, { projectName: rx }];
    }

    // User filter
    if (user && mongoose.isValidObjectId(user)) {
      query.user = new mongoose.Types.ObjectId(user);
    }

    // Date range
    const fromOk = from && !Number.isNaN(Date.parse(from));
    const toOk   = to   && !Number.isNaN(Date.parse(to));
    if (fromOk || toOk) {
      query.date = {};
      if (fromOk) query.date.$gte = new Date(from);
      if (toOk)   query.date.$lte = new Date(to);
    }

    // All vs paginated
    const limRaw = String(limit).toLowerCase();
    const wantAll =
      String(all) === '1' ||
      limRaw === '0' || limRaw === 'all' || limRaw === 'max';

    const pg = wantAll ? 1 : Math.max(1, parseInt(page, 10) || 1);
    const lim = wantAll ? 0 : Math.min(200, Math.max(1, parseInt(limit, 10) || 50));
    const skip = wantAll ? 0 : (pg - 1) * lim;

    // Query rows
    let find = LedgerEntry.find(query).sort({ date: -1, _id: -1 });
    if (!wantAll) find = find.skip(skip).limit(lim);
    find = find.populate('user', 'email name').lean();

    const [rows, total, sums] = await Promise.all([
      find,
      LedgerEntry.countDocuments(query),
      LedgerEntry.aggregate([
        { $match: query },
        { $group: { _id: '$type', amount: { $sum: '$amount' } } }, // cents
      ]),
    ]);

    const totals = { income_cents: 0, expense_cents: 0, net_cents: 0 };
    for (const s of sums) {
      if (s._id === 'Income') totals.income_cents = s.amount;
      if (s._id === 'Expense') totals.expense_cents = s.amount;
    }
    totals.net_cents = totals.income_cents - totals.expense_cents;

    res.json({
      rows,
      total,
      page: pg,
      limit: wantAll ? 0 : lim, // 0 indicates "no limit"
      totals
    });
  } catch (e) {
    next(e);
  }
});

export default router;

