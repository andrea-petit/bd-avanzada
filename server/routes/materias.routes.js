import { Router } from 'express';
import * as ctrl from '../controllers/materias.controller.js';
import { auth } from '../middlewares/auth.js';
import { requireRol } from '../middlewares/roles.js';
import { validate } from '../middlewares/validate.js';
import { idParamSchema } from '../validators/common.validator.js';
import {
  actualizarMateriaSchema,
  crearMateriaSchema,
} from '../validators/materias.validator.js';

const router = Router();

router.use(auth);

router.get('/', ctrl.listar);
router.post('/', requireRol('admin'), validate({ body: crearMateriaSchema }), ctrl.crear);
router.get('/:id', validate({ params: idParamSchema }), ctrl.obtenerPorId);
router.patch(
  '/:id',
  requireRol('admin', 'profesor'),
  validate({ params: idParamSchema, body: actualizarMateriaSchema }),
  ctrl.actualizar,
);
router.delete(
  '/:id',
  requireRol('admin'),
  validate({ params: idParamSchema }),
  ctrl.eliminar,
);

export default router;
