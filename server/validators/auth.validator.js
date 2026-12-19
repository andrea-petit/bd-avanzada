import { z } from 'zod';

export const activarSchema = z.object({
  cedula: z.string().trim().min(1, 'La cédula es obligatoria').max(50),
  correo: z.string().trim().email('Correo inválido').max(255),
  password: z
    .string()
    .min(6, 'La contraseña debe tener al menos 6 caracteres')
    .max(72, 'La contraseña es demasiado larga'),
});

export const loginSchema = z.object({
  identificador: z.string().trim().min(1, 'El identificador es obligatorio').max(255),
  password: z.string().min(1, 'La contraseña es obligatoria').max(72),
});
