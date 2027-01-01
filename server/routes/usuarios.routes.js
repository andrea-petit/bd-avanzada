import { Router } from 'express';
import * as ctrl from '../controllers/usuarios.controller.js';
import { auth } from '../middlewares/auth.js';
import { requireRol } from '../middlewares/roles.js';
import { validate } from '../middlewares/validate.js';
import { idParamSchema } from '../validators/common.validator.js';
import {
  actualizarUsuarioSchema,
  crearUsuarioSchema,
  listarUsuariosQuerySchema,
} from '../validators/usuarios.validator.js';

const router = Router();

router.use(auth);
router.use(requireRol('admin'));

router.get('/', validate({ query: listarUsuariosQuerySchema }), ctrl.listar);
router.post('/', validate({ body: crearUsuarioSchema }), ctrl.crear);
router.patch(
  '/:id',
  validate({ params: idParamSchema, body: actualizarUsuarioSchema }),
  ctrl.actualizar,
);
router.delete('/:id', validate({ params: idParamSchema }), ctrl.eliminar);

export default router;
