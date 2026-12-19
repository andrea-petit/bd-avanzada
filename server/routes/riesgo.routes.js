import { Router } from 'express';
import * as ctrl from '../controllers/riesgo.controller.js';
import { auth } from '../middlewares/auth.js';
import { requireRol } from '../middlewares/roles.js';
import { validate } from '../middlewares/validate.js';
import { idParamSchema } from '../validators/common.validator.js';

const router = Router();

router.post(
  '/:id/evaluar-riesgo',
  auth,
  requireRol('admin', 'profesor'),
  validate({ params: idParamSchema }),
  ctrl.evaluarMateria,
);

export default router;
