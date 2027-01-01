import { Router } from 'express';
import * as ctrl from '../controllers/notas.controller.js';
import { auth } from '../middlewares/auth.js';
import { requireRol } from '../middlewares/roles.js';
import { validate } from '../middlewares/validate.js';
import { crearUpload } from '../middlewares/upload.js';
import { idParamSchema } from '../validators/common.validator.js';
import { corteParamsSchema, guardarNotasSchema } from '../validators/notas.validator.js';

const router = Router();
const uploadXlsx = crearUpload({ extensiones: ['.xlsx'], maxSizeMB: 5 });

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

router.get(
  '/:id/cortes/:corteId/plantilla-notas',
  auth,
  requireRol('admin', 'profesor'),
  validate({ params: corteParamsSchema }),
  ctrl.descargarPlantillaNotas,
);

router.get(
  '/:id/cortes/:corteId/notas.pdf',
  auth,
  requireRol('admin', 'profesor'),
  validate({ params: corteParamsSchema }),
  ctrl.descargarPdfNotas,
);

router.post(
  '/:id/cortes/:corteId/importar/notas',
  auth,
  requireRol('admin', 'profesor'),
  validate({ params: corteParamsSchema }),
  uploadXlsx,
  ctrl.importarNotas,
);

router.post(
  '/:id/importar/notas-acta',
  auth,
  requireRol('admin', 'profesor'),
  validate({ params: idParamSchema }),
  uploadXlsx,
  ctrl.importarNotasActa,
);

export default router;
