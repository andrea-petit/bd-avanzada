import { Router } from 'express';
import * as ctrl from '../controllers/notas.controller.js';
import { auth } from '../middlewares/auth.js';
import { requireRol } from '../middlewares/roles.js';
import { validate } from '../middlewares/validate.js';
import { idParamSchema } from '../validators/common.validator.js';

const router = Router();

router.get(
  '/materias/:id/notas',
  auth,
  requireRol('estudiante'),
  validate({ params: idParamSchema }),
  ctrl.obtenerMisNotas,
);

export default router;
