import { Router } from 'express';
import * as ctrl from '../controllers/alertas.controller.js';
import { auth } from '../middlewares/auth.js';
import { requireRol } from '../middlewares/roles.js';
import { validate } from '../middlewares/validate.js';
import { idParamSchema } from '../validators/common.validator.js';
import { listarAlertasQuerySchema } from '../validators/alertas.validator.js';

const router = Router();

router.get(
  '/',
  auth,
  requireRol('profesor', 'admin'),
  validate({ query: listarAlertasQuerySchema }),
  ctrl.listar,
);

router.patch(
  '/leer-todas',
  auth,
  requireRol('profesor', 'admin'),
  ctrl.marcarTodasLeidas,
);

router.patch(
  '/:id/leida',
  auth,
  requireRol('profesor', 'admin'),
  validate({ params: idParamSchema }),
  ctrl.marcarLeida,
);

export default router;
