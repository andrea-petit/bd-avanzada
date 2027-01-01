-- Convertir la ponderación de evaluaciones de % relativo dentro del corte
-- a % de la nota final (las evaluaciones de cada corte suman la ponderación del corte).
-- Ejecutar una sola vez sobre datos existentes.
BEGIN;

UPDATE public.evaluaciones_corte e
SET ponderacion = ROUND((e.ponderacion * c.ponderacion_corte / 100)::numeric, 2)
FROM public.cortes_programacion c
WHERE e.corte_id = c.id;

COMMIT;
