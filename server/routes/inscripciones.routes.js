import { Router } from 'express';
import * as ctrl from '../controllers/inscripciones.controller.js';
import { auth } from '../middlewares/auth.js';
import { requireRol } from '../middlewares/roles.js';
import { validate } from '../middlewares/validate.js';
import { idParamSchema } from '../validators/common.validator.js';
import { crearInscripcionSchema } from '../validators/inscripciones.validator.js';

const router = Router();

router.post(
  '/:id/inscripciones',
  auth,
  requireRol('admin', 'profesor'),
  validate({ params: idParamSchema, body: crearInscripcionSchema }),
  ctrl.crear,
);
router.get(
  '/:id/estudiantes',
  auth,
  requireRol('admin', 'profesor'),
  validate({ params: idParamSchema }),
  ctrl.listarEstudiantes,
);

export default router;
