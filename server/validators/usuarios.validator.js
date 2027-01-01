import { z } from 'zod';

const rolEnum = z.enum(['admin', 'profesor', 'estudiante']);
const estadoEnum = z.enum(['pendiente', 'activo', 'inactivo']);

export const listarUsuariosQuerySchema = z.object({
  rol: rolEnum.optional(),
  estado: estadoEnum.optional(),
});

export const crearUsuarioSchema = z.object({
  cedula: z.string().trim().min(1, 'La cédula es obligatoria').max(50),
  nombre: z.string().trim().min(1, 'El nombre es obligatorio').max(200),
  correo: z.string().trim().email('Correo inválido').max(255),
  password: z
    .string()
    .min(6, 'La contraseña debe tener al menos 6 caracteres')
    .max(72, 'La contraseña es demasiado larga'),
  rol: z.enum(['admin', 'profesor']),
  estado: estadoEnum.default('activo'),
});

export const actualizarUsuarioSchema = z
  .object({
    cedula: z.string().trim().min(1).max(50),
    nombre: z.string().trim().min(1).max(200),
    correo: z.string().trim().email('Correo inválido').max(255),
    password: z
      .string()
      .min(6, 'La contraseña debe tener al menos 6 caracteres')
      .max(72, 'La contraseña es demasiado larga'),
    rol: rolEnum,
    estado: estadoEnum,
  })
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Debes enviar al menos un campo para actualizar',
  });
