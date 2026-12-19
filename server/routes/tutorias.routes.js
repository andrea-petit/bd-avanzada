import { Router } from 'express';
import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import * as ctrl from '../controllers/tutorias.controller.js';
import env from '../config/env.js';
import { auth } from '../middlewares/auth.js';
import { requireRol } from '../middlewares/roles.js';
import { validate } from '../middlewares/validate.js';
import { crearUpload } from '../middlewares/upload.js';
import { idParamSchema } from '../validators/common.validator.js';
import {
  aprobarTutoriaSchema,
  crearTutoriaSchema,
  enviarMensajeSchema,
  listarTutoriasQuerySchema,
  solicitudTutoriaSchema,
} from '../validators/tutorias.validator.js';

const router = Router();

const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => (req.user?.id ? String(req.user.id) : ipKeyGenerator(req.ip)),
  skip: () => env.NODE_ENV === 'test',
  handler: (req, res) => {
    res.status(429).json({
      ok: false,
      error: {
        code: 'DEMASIADAS_SOLICITUDES',
        message: 'Demasiados mensajes. Espera un momento antes de continuar.',
      },
    });
  },
});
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

router.post(
  '/solicitud',
  auth,
  requireRol('estudiante'),
  validate({ body: solicitudTutoriaSchema }),
  ctrl.solicitar,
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
  '/:id/mensajes',
  auth,
  requireRol('estudiante'),
  chatLimiter,
  validate({ params: idParamSchema, body: enviarMensajeSchema }),
  ctrl.enviarMensaje,
);

router.post(
  '/:id/cerrar',
  auth,
  validate({ params: idParamSchema }),
  ctrl.cerrar,
);

router.get(
  '/:id/reporte',
  auth,
  validate({ params: idParamSchema }),
  ctrl.obtenerReporte,
);

router.patch(
  '/:id/reporte/leido',
  auth,
  requireRol('profesor', 'admin'),
  validate({ params: idParamSchema }),
  ctrl.marcarReporteLeido,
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
