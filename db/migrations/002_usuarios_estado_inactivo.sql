-- Permitir el estado 'inactivo' en usuarios (inactivación lógica sin borrar historial).
BEGIN;

ALTER TABLE public.usuarios DROP CONSTRAINT IF EXISTS usuarios_estado_check;
ALTER TABLE public.usuarios
  ADD CONSTRAINT usuarios_estado_check
  CHECK (estado IN ('pendiente', 'activo', 'inactivo'));

COMMIT;
