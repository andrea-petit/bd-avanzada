import { Router } from 'express';
import * as ctrl from '../controllers/programacion.controller.js';
import { auth } from '../middlewares/auth.js';
import { requireRol } from '../middlewares/roles.js';
import { validate } from '../middlewares/validate.js';
import { crearUpload } from '../middlewares/upload.js';
import { idParamSchema } from '../validators/common.validator.js';
import { guardarProgramacionSchema } from '../validators/programacion.validator.js';

const router = Router();
const uploadXlsx = crearUpload({ extensiones: ['.xlsx'], maxSizeMB: 5 });

router.get(
  '/:id/programacion',
  auth,
  validate({ params: idParamSchema }),
  ctrl.obtener,
);

router.put(
  '/:id/programacion',
  auth,
  requireRol('admin', 'profesor'),
  validate({ params: idParamSchema, body: guardarProgramacionSchema }),
  ctrl.guardar,
);

router.get(
  '/:id/plantillas/programacion',
  auth,
  requireRol('admin', 'profesor'),
  validate({ params: idParamSchema }),
  ctrl.descargarPlantilla,
);

router.post(
  '/:id/importar/programacion',
  auth,
  requireRol('admin', 'profesor'),
  validate({ params: idParamSchema }),
  uploadXlsx,
  ctrl.importar,
);

export default router;
