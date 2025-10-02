// routes/contact.js
import { Router } from 'express';
import { z } from 'zod';
import { sendContactEmail } from '../utils/mailer.js';
import { safeParse } from '../utils/validate.js';
import rateLimit from 'express-rate-limit';


const router = Router();

// Schema for validating the contact form data
const ContactSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  message: z.string().min(10).max(2000),
});

// Rate limiter: Allow only 3 requests per minute per IP
const limiter = rateLimit({
  windowMs: 60 * 1000,  // 1 minute
  max: 3,               // Limit of 3 requests per minute
  standardHeaders: true,
  legacyHeaders: false,
});

// routes/contact.js
router.post('/', limiter, async (req, res) => {
  const parsed = ContactSchema.safeParse(req.body);
  if (!parsed.success) {
    const details = parsed.error.issues?.map(i => `${i.path.join('.')}: ${i.message}`) || ['Validation failed'];
    return res.status(400).json({ error: 'Invalid input', details });
  }

  try {
    await sendContactEmail(parsed.data);
    res.json({ ok: true });
  } catch (e) {
    const msg = e?.message || String(e);
    // log full nodemailer error
    console.error('[contact] sendContactEmail failed:', {
      message: msg,
      code: e?.code,
      command: e?.command,
      response: e?.response,
      responseCode: e?.responseCode,
    });
    // In dev, include message; in prod, keep generic
    if (process.env.NODE_ENV !== 'production') {
      return res.status(500).json({ error: 'Failed to send message', reason: msg, code: e?.code });
    }
    return res.status(500).json({ error: 'Failed to send message' });
  }
});

export default router;


