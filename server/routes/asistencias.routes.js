import { Router } from 'express';
import * as ctrl from '../controllers/asistencias.controller.js';
import { auth } from '../middlewares/auth.js';
import { requireRol } from '../middlewares/roles.js';
import { validate } from '../middlewares/validate.js';
import { crearUpload } from '../middlewares/upload.js';
import { idParamSchema } from '../validators/common.validator.js';
import {
  guardarAsistenciasSchema,
  listarAsistenciasQuerySchema,
} from '../validators/asistencias.validator.js';

const router = Router();
const uploadXlsx = crearUpload({ extensiones: ['.xlsx'], maxSizeMB: 5 });

router.get(
  '/:id/asistencias',
  auth,
  requireRol('admin', 'profesor'),
  validate({ params: idParamSchema, query: listarAsistenciasQuerySchema }),
  ctrl.listar,
);

router.put(
  '/:id/asistencias',
  auth,
  requireRol('admin', 'profesor'),
  validate({ params: idParamSchema, body: guardarAsistenciasSchema }),
  ctrl.guardar,
);

router.get(
  '/:id/plantilla-asistencia',
  auth,
  requireRol('admin', 'profesor'),
  validate({ params: idParamSchema }),
  ctrl.descargarPlantilla,
);

router.post(
  '/:id/importar/asistencia',
  auth,
  requireRol('admin', 'profesor'),
  validate({ params: idParamSchema }),
  uploadXlsx,
  ctrl.importar,
);

export default router;
