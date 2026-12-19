import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import * as ctrl from '../controllers/auth.controller.js';
import { auth } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { activarSchema, loginSchema } from '../validators/auth.validator.js';
import env from '../config/env.js';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.NODE_ENV === 'test',
  handler: (req, res) => {
    res.status(429).json({
      ok: false,
      error: {
        code: 'DEMASIADAS_SOLICITUDES',
        message: 'Demasiados intentos. Intenta nuevamente más tarde.',
      },
    });
  },
});

router.post('/activar', authLimiter, validate({ body: activarSchema }), ctrl.activar);
router.post('/login', authLimiter, validate({ body: loginSchema }), ctrl.login);
router.get('/me', auth, ctrl.me);

export default router;
