import { z } from 'zod';

export const corteParamsSchema = z.object({
  id: z.coerce.number().int().positive('El id debe ser un entero positivo'),
  corteId: z.coerce.number().int().positive('El corteId debe ser un entero positivo'),
});

const calificacionObtenidaSchema = z.preprocess(
  (valor) => {
    if (valor === null) return null;
    if (typeof valor === 'string' && valor.trim() !== '') {
      return Number(valor.trim().replace(',', '.'));
    }
    return valor;
  },
  z.union([
    z.null(),
    z.number().min(0, 'La calificación no puede ser negativa'),
  ]),
);

const itemNotaSchema = z.object({
  inscripcion_id: z.coerce.number().int().positive('inscripcion_id inválido'),
  evaluacion_id: z.coerce.number().int().positive('evaluacion_id inválido'),
  calificacion_obtenida: calificacionObtenidaSchema,
});

export const guardarNotasSchema = z.object({
  items: z.array(itemNotaSchema).min(1, 'Debes enviar al menos una calificación'),
});
