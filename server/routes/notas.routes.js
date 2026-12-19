import { Router } from 'express';
import * as ctrl from '../controllers/notas.controller.js';
import { auth } from '../middlewares/auth.js';
import { requireRol } from '../middlewares/roles.js';
import { validate } from '../middlewares/validate.js';
import { corteParamsSchema, guardarNotasSchema } from '../validators/notas.validator.js';

const router = Router();

router.get(
  '/:id/cortes/:corteId/notas',
  auth,
  requireRol('admin', 'profesor'),
  validate({ params: corteParamsSchema }),
  ctrl.obtenerMatriz,
);

router.put(
  '/:id/cortes/:corteId/notas',
  auth,
  requireRol('admin', 'profesor'),
  validate({ params: corteParamsSchema, body: guardarNotasSchema }),
  ctrl.guardar,
);

export default router;
