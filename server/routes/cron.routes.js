import crypto from 'node:crypto';
import { Router } from 'express';
import tutoriaService from '../services/tutoria.service.js';
import { HttpError } from '../utils/httpError.js';

const router = Router();

function secretoValido(authorization) {
  const secreto = process.env.CRON_SECRET;
  if (!secreto || typeof authorization !== 'string' || !authorization.startsWith('Bearer ')) {
    return false;
  }
  const token = authorization.slice('Bearer '.length).trim();
  const a = Buffer.from(token);
  const b = Buffer.from(secreto);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

router.get('/vencimientos', async (req, res, next) => {
  try {
    if (!secretoValido(req.headers.authorization)) {
      throw new HttpError(401, 'NO_AUTORIZADO', 'Secreto de cron inválido');
    }
    const data = await tutoriaService.marcarVencidas(new Date());
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
});

export default router;
