import { z } from 'zod';

export const listarAlertasQuerySchema = z.object({
  leida: z
    .enum(['true', 'false'], {
      message: 'leida debe ser true o false',
    })
    .transform((valor) => valor === 'true')
    .optional(),
});
