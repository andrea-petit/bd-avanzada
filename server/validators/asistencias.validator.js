import { z } from 'zod';

function fechaValida(fecha) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return false;
  const [anio, mes, dia] = fecha.split('-').map(Number);
  const date = new Date(Date.UTC(anio, mes - 1, dia));
  return (
    date.getUTCFullYear() === anio &&
    date.getUTCMonth() === mes - 1 &&
    date.getUTCDate() === dia
  );
}

export const fechaSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'fecha debe tener formato YYYY-MM-DD')
  .refine(fechaValida, 'fecha inválida');

export const estadosAsistencia = ['presente', 'ausente', 'justificado'];

export const listarAsistenciasQuerySchema = z.object({
  fecha: fechaSchema.optional(),
  inscripcion_id: z.coerce.number().int().positive().optional(),
  corte_id: z.coerce.number().int().positive().optional(),
});

const itemAsistenciaSchema = z.object({
  inscripcion_id: z.coerce.number().int().positive('inscripcion_id inválido'),
  fecha: fechaSchema,
  estado: z.enum(estadosAsistencia, {
    message: 'estado debe ser presente, ausente o justificado',
  }),
  corte_id: z.coerce.number().int().positive().nullable().optional(),
  alerta_manual_asistencia: z.boolean().optional().default(false),
});

export const guardarAsistenciasSchema = z.object({
  items: z.array(itemAsistenciaSchema).min(1, 'Debes enviar al menos una asistencia'),
});
