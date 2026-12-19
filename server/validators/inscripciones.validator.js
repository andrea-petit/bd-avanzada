import { z } from 'zod';

export const crearInscripcionSchema = z
  .object({
    cedula: z.string().trim().min(1).max(50).optional(),
    nombre: z.string().trim().min(1).max(200).optional(),
    estudiante_id: z.coerce.number().int().positive().optional(),
  })
  .superRefine((data, ctx) => {
    const tieneId = data.estudiante_id !== undefined;
    const tieneCedula = data.cedula !== undefined;
    const tieneNombre = data.nombre !== undefined;

    if (tieneId && (tieneCedula || tieneNombre)) {
      ctx.addIssue({
        code: 'custom',
        path: ['estudiante_id'],
        message: 'Envía estudiante_id o cedula+nombre, no ambos',
      });
      return;
    }

    if (!tieneId && (!tieneCedula || !tieneNombre)) {
      ctx.addIssue({
        code: 'custom',
        path: [],
        message: 'Debes enviar estudiante_id o cedula y nombre',
      });
    }
  });
