import { Router } from 'express';

const router = Router();

router.get('/health', (req, res) => {
  res.json({ ok: true, data: { status: 'ok' } });
});

export default router;
