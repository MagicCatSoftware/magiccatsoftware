// server/routes/portfolio.js
import { Router } from 'express';
import PortfolioProject from '../models/PortfolioProject.js';
import { authRequired, requireRole } from '../middleware/auth.js';
const router = Router();

router.get('/', async (_req, res) => {
  const items = await PortfolioProject.find({ published: true }).sort('-createdAt');
  res.json(items);
});
router.get('/all', authRequired, requireRole('admin'), async (_req, res) => {
  res.json(await PortfolioProject.find().sort('-createdAt'));
});
router.post('/', authRequired, requireRole('admin'), async (req, res) => {
  res.json(await PortfolioProject.create(req.body));
});
router.patch('/:id', authRequired, requireRole('admin'), async (req, res) => {
  res.json(await PortfolioProject.findByIdAndUpdate(req.params.id, req.body, { new: true }));
});
router.delete('/:id', authRequired, requireRole('admin'), async (req, res) => {
  await PortfolioProject.findByIdAndDelete(req.params.id);
  res.json({ ok: true });
});
export default router;
