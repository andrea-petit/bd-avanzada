BEGIN;

-- Los estudiantes pre-cargados desde la importación de asistencias quedaron con
-- la cédula en formato "V-12345678". Se limpian para dejar solo el número.

-- 1) Si existe un usuario con la cédula ya limpia (ej. "12345678") y otro con
--    prefijo (ej. "V-12345678"), se fusionan: las inscripciones y alertas del
--    duplicado pasan al usuario con cédula limpia y el duplicado se elimina.
WITH con_prefijo AS (
  SELECT id, regexp_replace(cedula, '[^0-9]', '', 'g') AS cedula_limpia
  FROM usuarios
  WHERE cedula ~ '[^0-9]'
),
pares AS (
  SELECT cp.id AS id_origen, u.id AS id_destino
  FROM con_prefijo cp
  JOIN usuarios u
    ON u.cedula = cp.cedula_limpia
   AND u.id <> cp.id
)
UPDATE inscripciones i
SET estudiante_id = p.id_destino
FROM pares p
WHERE i.estudiante_id = p.id_origen
  AND NOT EXISTS (
    SELECT 1
    FROM inscripciones existente
    WHERE existente.estudiante_id = p.id_destino
      AND existente.materia_id = i.materia_id
  );

-- Si el duplicado tenía inscripción en una materia donde el destino ya estaba
-- inscrito, se conserva solo la inscripción del destino.
DELETE FROM inscripciones i
USING (
  SELECT cp.id AS id_origen, u.id AS id_destino
  FROM (
    SELECT id, regexp_replace(cedula, '[^0-9]', '', 'g') AS cedula_limpia
    FROM usuarios
    WHERE cedula ~ '[^0-9]'
  ) cp
  JOIN usuarios u ON u.cedula = cp.cedula_limpia AND u.id <> cp.id
) p
WHERE i.estudiante_id = p.id_origen;

UPDATE alertas_docente a
SET estudiante_id = p.id_destino
FROM (
  SELECT cp.id AS id_origen, u.id AS id_destino
  FROM (
    SELECT id, regexp_replace(cedula, '[^0-9]', '', 'g') AS cedula_limpia
    FROM usuarios
    WHERE cedula ~ '[^0-9]'
  ) cp
  JOIN usuarios u ON u.cedula = cp.cedula_limpia AND u.id <> cp.id
) p
WHERE a.estudiante_id = p.id_origen;

DELETE FROM usuarios u
USING (
  SELECT cp.id AS id_origen
  FROM (
    SELECT id, regexp_replace(cedula, '[^0-9]', '', 'g') AS cedula_limpia
    FROM usuarios
    WHERE cedula ~ '[^0-9]'
  ) cp
  JOIN usuarios d ON d.cedula = cp.cedula_limpia AND d.id <> cp.id
) p
WHERE u.id = p.id_origen;

-- 2) Limpiar el prefijo (V-, E-, etc.), puntos y espacios en las cédulas
--    restantes de estudiantes, dejando solo dígitos.
UPDATE usuarios
SET cedula = regexp_replace(
      regexp_replace(upper(trim(cedula)), '[.\s]', '', 'g'),
      '^[A-Z]+[-_]?',
      ''
    )
WHERE rol = 'estudiante'
  AND cedula ~ '[^0-9]'
  AND regexp_replace(
        regexp_replace(upper(trim(cedula)), '[.\s]', '', 'g'),
        '^[A-Z]+[-_]?',
        ''
      ) ~ '^[0-9]+$';

COMMIT;
