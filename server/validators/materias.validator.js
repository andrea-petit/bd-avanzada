import { z } from 'zod';

const camposMateria = {
  codigo: z.string().trim().min(1, 'El código es obligatorio').max(50),
  nombre: z.string().trim().min(1, 'El nombre es obligatorio').max(200),
  periodo: z.string().trim().min(1, 'El periodo es obligatorio').max(50),
  profesor_id: z.coerce.number().int().positive('profesor_id inválido'),
  escala_maxima: z.coerce
    .number()
    .positive('escala_maxima debe ser mayor que 0')
    .max(1000),
  nota_aprobatoria: z.coerce
    .number()
    .positive('nota_aprobatoria debe ser mayor que 0')
    .max(1000),
  porcentaje_min_asistencia: z.coerce
    .number()
    .min(0, 'porcentaje_min_asistencia no puede ser negativo')
    .max(100, 'porcentaje_min_asistencia no puede superar 100'),
  max_ausencias: z.coerce
    .number()
    .int('max_ausencias debe ser entero')
    .positive('max_ausencias debe ser mayor que 0'),
};

export const crearMateriaSchema = z
  .object({
    ...camposMateria,
    escala_maxima: camposMateria.escala_maxima.default(20),
    nota_aprobatoria: camposMateria.nota_aprobatoria.default(10),
    porcentaje_min_asistencia: camposMateria.porcentaje_min_asistencia.default(75),
    max_ausencias: camposMateria.max_ausencias.default(4),
  })
  .superRefine((data, ctx) => {
    if (data.nota_aprobatoria > data.escala_maxima) {
      ctx.addIssue({
        code: 'custom',
        path: ['nota_aprobatoria'],
        message: 'nota_aprobatoria no puede ser mayor que escala_maxima',
      });
    }
  });

export const actualizarMateriaSchema = z
  .object(camposMateria)
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Debes enviar al menos un campo para actualizar',
  })
  .superRefine((data, ctx) => {
    if (
      data.nota_aprobatoria !== undefined &&
      data.escala_maxima !== undefined &&
      data.nota_aprobatoria > data.escala_maxima
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['nota_aprobatoria'],
        message: 'nota_aprobatoria no puede ser mayor que escala_maxima',
      });
    }
  });
