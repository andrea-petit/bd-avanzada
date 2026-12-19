import { Router } from 'express';
import * as ctrl from '../controllers/tutorias.controller.js';
import { auth } from '../middlewares/auth.js';
import { requireRol } from '../middlewares/roles.js';
import { validate } from '../middlewares/validate.js';
import { crearUpload } from '../middlewares/upload.js';
import { idParamSchema } from '../validators/common.validator.js';
import {
  aprobarTutoriaSchema,
  crearTutoriaSchema,
  listarTutoriasQuerySchema,
} from '../validators/tutorias.validator.js';

const router = Router();
const uploadMaterial = crearUpload({
  extensiones: ['.pdf', '.txt', '.docx'],
  maxSizeMB: 5,
  campo: 'archivo',
});

router.get(
  '/',
  auth,
  validate({ query: listarTutoriasQuerySchema }),
  ctrl.listar,
);

router.post(
  '/',
  auth,
  requireRol('profesor', 'admin'),
  validate({ body: crearTutoriaSchema }),
  ctrl.crear,
);

router.get('/:id', auth, validate({ params: idParamSchema }), ctrl.obtenerDetalle);

router.patch(
  '/:id/aprobar',
  auth,
  requireRol('profesor', 'admin'),
  validate({ params: idParamSchema, body: aprobarTutoriaSchema }),
  ctrl.aprobar,
);

router.post(
  '/:id/material',
  auth,
  requireRol('profesor', 'admin'),
  validate({ params: idParamSchema }),
  uploadMaterial,
  ctrl.subirMaterial,
);

router.patch(
  '/:id/rechazar',
  auth,
  requireRol('profesor', 'admin'),
  validate({ params: idParamSchema }),
  ctrl.rechazar,
);

export default router;
