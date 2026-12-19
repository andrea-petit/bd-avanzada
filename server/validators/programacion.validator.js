import { z } from 'zod';

const idOpcional = z.coerce.number().int().positive().nullable().optional();

const temaSchema = z.object({
  id: idOpcional,
  titulo: z.string().trim().min(1, 'El título del tema es obligatorio').max(200),
  descripcion: z.string().nullable().optional(),
  orden: z.coerce.number().int('orden debe ser entero').positive('orden debe ser mayor que 0'),
});

const evaluacionSchema = z.object({
  id: idOpcional,
  titulo: z.string().trim().min(1, 'El título de la evaluación es obligatorio').max(200),
  ponderacion: z.coerce
    .number()
    .positive('ponderacion debe ser mayor que 0')
    .max(100, 'ponderacion no puede superar 100'),
  nota_maxima: z.coerce
    .number()
    .positive('nota_maxima debe ser mayor que 0')
    .max(1000)
    .default(20),
  tema_ids: z.array(z.coerce.number().int().positive()).optional().default([]),
  tema_titulos: z.array(z.string().trim().min(1)).optional().default([]),
});

const corteSchema = z.object({
  id: idOpcional,
  numero_corte: z.coerce
    .number()
    .int('numero_corte debe ser entero')
    .min(1, 'numero_corte debe estar entre 1 y 4')
    .max(4, 'numero_corte debe estar entre 1 y 4'),
  nombre_corte: z.string().trim().min(1, 'El nombre del corte es obligatorio').max(100),
  ponderacion_corte: z.coerce
    .number()
    .positive('ponderacion_corte debe ser mayor que 0')
    .max(100, 'ponderacion_corte no puede superar 100'),
  temas: z.array(temaSchema).optional().default([]),
  evaluaciones: z.array(evaluacionSchema).optional().default([]),
});

export const guardarProgramacionSchema = z.object({
  cortes: z.array(corteSchema).length(4, 'Deben existir exactamente 4 cortes'),
});
