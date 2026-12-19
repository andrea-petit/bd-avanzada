import { z } from 'zod';

export const estadosTutoria = [
  'sugerida',
  'asignada',
  'en_progreso',
  'completada',
  'vencida',
  'rechazada',
];

export const listarTutoriasQuerySchema = z.object({
  estado: z.enum(estadosTutoria, { message: 'estado inválido' }).optional(),
  materia_id: z.coerce.number().int().positive('materia_id inválido').optional(),
});

const temaIdsSchema = z
  .array(z.coerce.number().int().positive('tema_id inválido'))
  .max(50, 'Demasiados temas');

export const crearTutoriaSchema = z.object({
  inscripcion_id: z.coerce.number().int().positive('inscripcion_id inválido'),
  corte_id: z.coerce.number().int().positive('corte_id inválido').nullable().optional(),
  tema_ids: temaIdsSchema.optional().default([]),
  motivo: z.string().trim().max(1000, 'El motivo es demasiado largo').optional(),
});

export const aprobarTutoriaSchema = z.object({
  tema_ids: temaIdsSchema.optional(),
  material_url: z.string().trim().max(2048, 'material_url demasiado largo').optional(),
});

export const solicitudTutoriaSchema = z.object({
  materia_id: z.coerce.number().int().positive('materia_id inválido'),
  tema_ids: z
    .array(z.coerce.number().int().positive('tema_id inválido'))
    .min(1, 'Debes seleccionar al menos un tema')
    .max(50, 'Demasiados temas'),
  motivo: z.string().trim().max(1000, 'El motivo es demasiado largo').optional(),
});

export const enviarMensajeSchema = z.object({
  contenido: z
    .string({ message: 'El contenido es obligatorio' })
    .trim()
    .min(1, 'El contenido no puede estar vacío')
    .max(2000, 'El contenido no puede superar 2000 caracteres'),
});
