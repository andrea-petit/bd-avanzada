-- ============================================================================
-- 001_endurecer_esquema.sql
-- Propuesta de endurecimiento del esquema base (bd.txt).
-- NO ejecutar todavía sin revisar. Ejecutar en Supabase SQL Editor o:
--   psql "$DATABASE_URL" -f db/migrations/001_endurecer_esquema.sql
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. materias: límite de ausencias configurable (regla: 4 faltas => reprobado)
-- ----------------------------------------------------------------------------
ALTER TABLE public.materias
  ADD COLUMN IF NOT EXISTS max_ausencias integer NOT NULL DEFAULT 4;

ALTER TABLE public.materias DROP CONSTRAINT IF EXISTS materias_max_ausencias_check;
ALTER TABLE public.materias
  ADD CONSTRAINT materias_max_ausencias_check CHECK (max_ausencias > 0);

-- ----------------------------------------------------------------------------
-- 2. inscripciones: evitar estudiante duplicado en la misma materia
-- ----------------------------------------------------------------------------
ALTER TABLE public.inscripciones DROP CONSTRAINT IF EXISTS inscripciones_materia_estudiante_key;
ALTER TABLE public.inscripciones
  ADD CONSTRAINT inscripciones_materia_estudiante_key UNIQUE (materia_id, estudiante_id);

-- ----------------------------------------------------------------------------
-- 3. cortes_programacion
-- ----------------------------------------------------------------------------
ALTER TABLE public.cortes_programacion DROP CONSTRAINT IF EXISTS cortes_programacion_materia_numero_key;
ALTER TABLE public.cortes_programacion
  ADD CONSTRAINT cortes_programacion_materia_numero_key UNIQUE (materia_id, numero_corte);

ALTER TABLE public.cortes_programacion DROP CONSTRAINT IF EXISTS cortes_programacion_ponderacion_check;
ALTER TABLE public.cortes_programacion
  ADD CONSTRAINT cortes_programacion_ponderacion_check
  CHECK (ponderacion_corte > 0 AND ponderacion_corte <= 100);

-- ----------------------------------------------------------------------------
-- 4. temas_corte
-- ----------------------------------------------------------------------------
ALTER TABLE public.temas_corte DROP CONSTRAINT IF EXISTS temas_corte_corte_orden_key;
ALTER TABLE public.temas_corte
  ADD CONSTRAINT temas_corte_corte_orden_key UNIQUE (corte_id, orden);

-- ----------------------------------------------------------------------------
-- 5. evaluaciones_corte
-- ----------------------------------------------------------------------------
ALTER TABLE public.evaluaciones_corte DROP CONSTRAINT IF EXISTS evaluaciones_corte_ponderacion_check;
ALTER TABLE public.evaluaciones_corte
  ADD CONSTRAINT evaluaciones_corte_ponderacion_check
  CHECK (ponderacion > 0 AND ponderacion <= 100);

ALTER TABLE public.evaluaciones_corte DROP CONSTRAINT IF EXISTS evaluaciones_corte_nota_maxima_check;
ALTER TABLE public.evaluaciones_corte
  ADD CONSTRAINT evaluaciones_corte_nota_maxima_check CHECK (nota_maxima > 0);

-- ----------------------------------------------------------------------------
-- 6. calificaciones_evaluacion
-- ----------------------------------------------------------------------------
ALTER TABLE public.calificaciones_evaluacion DROP CONSTRAINT IF EXISTS calificaciones_inscripcion_evaluacion_key;
ALTER TABLE public.calificaciones_evaluacion
  ADD CONSTRAINT calificaciones_inscripcion_evaluacion_key UNIQUE (inscripcion_id, evaluacion_id);

ALTER TABLE public.calificaciones_evaluacion DROP CONSTRAINT IF EXISTS calificaciones_obtenida_check;
ALTER TABLE public.calificaciones_evaluacion
  ADD CONSTRAINT calificaciones_obtenida_check CHECK (calificacion_obtenida >= 0);

-- ----------------------------------------------------------------------------
-- 7. asistencias: una fila por inscripción y fecha
-- ----------------------------------------------------------------------------
ALTER TABLE public.asistencias DROP CONSTRAINT IF EXISTS asistencias_inscripcion_fecha_key;
ALTER TABLE public.asistencias
  ADD CONSTRAINT asistencias_inscripcion_fecha_key UNIQUE (inscripcion_id, fecha);

-- ----------------------------------------------------------------------------
-- 8. tutorias: ciclo de vida (asignación, vencimiento a 7 días) y motivo
-- ----------------------------------------------------------------------------
ALTER TABLE public.tutorias
  ADD COLUMN IF NOT EXISTS motivo text,
  ADD COLUMN IF NOT EXISTS fecha_asignacion timestamptz,
  ADD COLUMN IF NOT EXISTS fecha_limite timestamptz,
  ADD COLUMN IF NOT EXISTS fecha_completada timestamptz;

ALTER TABLE public.tutorias DROP CONSTRAINT IF EXISTS tutorias_estado_check;
ALTER TABLE public.tutorias
  ADD CONSTRAINT tutorias_estado_check
  CHECK (estado IN ('sugerida', 'asignada', 'en_progreso', 'completada', 'vencida', 'rechazada'));

-- ----------------------------------------------------------------------------
-- 9. reportes_tutoria
-- ----------------------------------------------------------------------------
ALTER TABLE public.reportes_tutoria
  ADD COLUMN IF NOT EXISTS recomendaciones text,
  ADD COLUMN IF NOT EXISTS leido_por_profesor boolean NOT NULL DEFAULT false;

ALTER TABLE public.reportes_tutoria DROP CONSTRAINT IF EXISTS reportes_nivel_comprension_check;
ALTER TABLE public.reportes_tutoria
  ADD CONSTRAINT reportes_nivel_comprension_check
  CHECK (nivel_comprension IS NULL OR nivel_comprension IN ('bajo', 'medio', 'alto'));

-- puntos_debiles pasa de text a jsonb (array de {tema, detalle})
ALTER TABLE public.reportes_tutoria
  ALTER COLUMN puntos_debiles TYPE jsonb
  USING CASE
    WHEN puntos_debiles IS NULL OR puntos_debiles = '' THEN NULL
    ELSE to_jsonb(puntos_debiles)
  END;

-- ----------------------------------------------------------------------------
-- 10. alertas_docente: contexto de materia/corte, leída con fecha, tipo válido
-- ----------------------------------------------------------------------------
ALTER TABLE public.alertas_docente
  ADD COLUMN IF NOT EXISTS materia_id integer REFERENCES public.materias(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS corte_id integer REFERENCES public.cortes_programacion(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS leida_en timestamptz;

ALTER TABLE public.alertas_docente DROP CONSTRAINT IF EXISTS alertas_docente_tipo_check;
ALTER TABLE public.alertas_docente
  ADD CONSTRAINT alertas_docente_tipo_check
  CHECK (tipo IN ('bajo_rendimiento', 'inasistencia', 'tutoria_vencida',
                  'bloqueo_critico', 'solicitud_tutoria', 'otro'));

-- ----------------------------------------------------------------------------
-- 11. Política ON DELETE
-- ----------------------------------------------------------------------------
ALTER TABLE public.materias DROP CONSTRAINT IF EXISTS materias_profesor_id_fkey;
ALTER TABLE public.materias
  ADD CONSTRAINT materias_profesor_id_fkey
  FOREIGN KEY (profesor_id) REFERENCES public.usuarios(id) ON DELETE RESTRICT;

ALTER TABLE public.inscripciones DROP CONSTRAINT IF EXISTS inscripciones_materia_id_fkey;
ALTER TABLE public.inscripciones
  ADD CONSTRAINT inscripciones_materia_id_fkey
  FOREIGN KEY (materia_id) REFERENCES public.materias(id) ON DELETE CASCADE;

ALTER TABLE public.inscripciones DROP CONSTRAINT IF EXISTS inscripciones_estudiante_id_fkey;
ALTER TABLE public.inscripciones
  ADD CONSTRAINT inscripciones_estudiante_id_fkey
  FOREIGN KEY (estudiante_id) REFERENCES public.usuarios(id) ON DELETE RESTRICT;

ALTER TABLE public.cortes_programacion DROP CONSTRAINT IF EXISTS cortes_programacion_materia_id_fkey;
ALTER TABLE public.cortes_programacion
  ADD CONSTRAINT cortes_programacion_materia_id_fkey
  FOREIGN KEY (materia_id) REFERENCES public.materias(id) ON DELETE CASCADE;

ALTER TABLE public.temas_corte DROP CONSTRAINT IF EXISTS temas_corte_corte_id_fkey;
ALTER TABLE public.temas_corte
  ADD CONSTRAINT temas_corte_corte_id_fkey
  FOREIGN KEY (corte_id) REFERENCES public.cortes_programacion(id) ON DELETE CASCADE;

ALTER TABLE public.evaluaciones_corte DROP CONSTRAINT IF EXISTS evaluaciones_corte_corte_id_fkey;
ALTER TABLE public.evaluaciones_corte
  ADD CONSTRAINT evaluaciones_corte_corte_id_fkey
  FOREIGN KEY (corte_id) REFERENCES public.cortes_programacion(id) ON DELETE CASCADE;

ALTER TABLE public.evaluacion_temas DROP CONSTRAINT IF EXISTS evaluacion_temas_evaluacion_id_fkey;
ALTER TABLE public.evaluacion_temas
  ADD CONSTRAINT evaluacion_temas_evaluacion_id_fkey
  FOREIGN KEY (evaluacion_id) REFERENCES public.evaluaciones_corte(id) ON DELETE CASCADE;

ALTER TABLE public.evaluacion_temas DROP CONSTRAINT IF EXISTS evaluacion_temas_tema_id_fkey;
ALTER TABLE public.evaluacion_temas
  ADD CONSTRAINT evaluacion_temas_tema_id_fkey
  FOREIGN KEY (tema_id) REFERENCES public.temas_corte(id) ON DELETE CASCADE;

ALTER TABLE public.calificaciones_evaluacion DROP CONSTRAINT IF EXISTS calificaciones_evaluacion_inscripcion_id_fkey;
ALTER TABLE public.calificaciones_evaluacion
  ADD CONSTRAINT calificaciones_evaluacion_inscripcion_id_fkey
  FOREIGN KEY (inscripcion_id) REFERENCES public.inscripciones(id) ON DELETE CASCADE;

ALTER TABLE public.calificaciones_evaluacion DROP CONSTRAINT IF EXISTS calificaciones_evaluacion_evaluacion_id_fkey;
ALTER TABLE public.calificaciones_evaluacion
  ADD CONSTRAINT calificaciones_evaluacion_evaluacion_id_fkey
  FOREIGN KEY (evaluacion_id) REFERENCES public.evaluaciones_corte(id) ON DELETE CASCADE;

ALTER TABLE public.asistencias DROP CONSTRAINT IF EXISTS asistencias_inscripcion_id_fkey;
ALTER TABLE public.asistencias
  ADD CONSTRAINT asistencias_inscripcion_id_fkey
  FOREIGN KEY (inscripcion_id) REFERENCES public.inscripciones(id) ON DELETE CASCADE;

ALTER TABLE public.asistencias DROP CONSTRAINT IF EXISTS asistencias_corte_id_fkey;
ALTER TABLE public.asistencias
  ADD CONSTRAINT asistencias_corte_id_fkey
  FOREIGN KEY (corte_id) REFERENCES public.cortes_programacion(id) ON DELETE SET NULL;

ALTER TABLE public.tutorias DROP CONSTRAINT IF EXISTS tutorias_inscripcion_id_fkey;
ALTER TABLE public.tutorias
  ADD CONSTRAINT tutorias_inscripcion_id_fkey
  FOREIGN KEY (inscripcion_id) REFERENCES public.inscripciones(id) ON DELETE CASCADE;

ALTER TABLE public.tutorias DROP CONSTRAINT IF EXISTS tutorias_corte_id_fkey;
ALTER TABLE public.tutorias
  ADD CONSTRAINT tutorias_corte_id_fkey
  FOREIGN KEY (corte_id) REFERENCES public.cortes_programacion(id) ON DELETE SET NULL;

ALTER TABLE public.tutorias DROP CONSTRAINT IF EXISTS tutorias_evaluacion_id_fkey;
ALTER TABLE public.tutorias
  ADD CONSTRAINT tutorias_evaluacion_id_fkey
  FOREIGN KEY (evaluacion_id) REFERENCES public.evaluaciones_corte(id) ON DELETE SET NULL;

ALTER TABLE public.tutoria_temas DROP CONSTRAINT IF EXISTS tutoria_temas_tutoria_id_fkey;
ALTER TABLE public.tutoria_temas
  ADD CONSTRAINT tutoria_temas_tutoria_id_fkey
  FOREIGN KEY (tutoria_id) REFERENCES public.tutorias(id) ON DELETE CASCADE;

ALTER TABLE public.tutoria_temas DROP CONSTRAINT IF EXISTS tutoria_temas_tema_id_fkey;
ALTER TABLE public.tutoria_temas
  ADD CONSTRAINT tutoria_temas_tema_id_fkey
  FOREIGN KEY (tema_id) REFERENCES public.temas_corte(id) ON DELETE CASCADE;

ALTER TABLE public.mensajes_tutoria DROP CONSTRAINT IF EXISTS mensajes_tutoria_tutoria_id_fkey;
ALTER TABLE public.mensajes_tutoria
  ADD CONSTRAINT mensajes_tutoria_tutoria_id_fkey
  FOREIGN KEY (tutoria_id) REFERENCES public.tutorias(id) ON DELETE CASCADE;

ALTER TABLE public.reportes_tutoria DROP CONSTRAINT IF EXISTS reportes_tutoria_tutoria_id_fkey;
ALTER TABLE public.reportes_tutoria
  ADD CONSTRAINT reportes_tutoria_tutoria_id_fkey
  FOREIGN KEY (tutoria_id) REFERENCES public.tutorias(id) ON DELETE CASCADE;

ALTER TABLE public.alertas_docente DROP CONSTRAINT IF EXISTS alertas_docente_tutoria_id_fkey;
ALTER TABLE public.alertas_docente
  ADD CONSTRAINT alertas_docente_tutoria_id_fkey
  FOREIGN KEY (tutoria_id) REFERENCES public.tutorias(id) ON DELETE SET NULL;

-- ----------------------------------------------------------------------------
-- 12. Índices
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_inscripciones_estudiante ON public.inscripciones (estudiante_id);
CREATE INDEX IF NOT EXISTS idx_materias_profesor ON public.materias (profesor_id);
CREATE INDEX IF NOT EXISTS idx_cortes_materia ON public.cortes_programacion (materia_id);
CREATE INDEX IF NOT EXISTS idx_temas_corte ON public.temas_corte (corte_id);
CREATE INDEX IF NOT EXISTS idx_evaluaciones_corte ON public.evaluaciones_corte (corte_id);
CREATE INDEX IF NOT EXISTS idx_eval_temas_tema ON public.evaluacion_temas (tema_id);
CREATE INDEX IF NOT EXISTS idx_calificaciones_evaluacion ON public.calificaciones_evaluacion (evaluacion_id);
CREATE INDEX IF NOT EXISTS idx_asistencias_inscripcion ON public.asistencias (inscripcion_id);
CREATE INDEX IF NOT EXISTS idx_asistencias_corte ON public.asistencias (corte_id);
CREATE INDEX IF NOT EXISTS idx_tutorias_inscripcion ON public.tutorias (inscripcion_id);
CREATE INDEX IF NOT EXISTS idx_tutorias_estado_limite ON public.tutorias (estado, fecha_limite);
CREATE INDEX IF NOT EXISTS idx_tutoria_temas_tema ON public.tutoria_temas (tema_id);
CREATE INDEX IF NOT EXISTS idx_mensajes_tutoria ON public.mensajes_tutoria (tutoria_id, created_at);
CREATE INDEX IF NOT EXISTS idx_reportes_tutoria ON public.reportes_tutoria (tutoria_id);
CREATE INDEX IF NOT EXISTS idx_alertas_profesor_leida ON public.alertas_docente (profesor_id, leida);
CREATE INDEX IF NOT EXISTS idx_alertas_estudiante ON public.alertas_docente (estudiante_id);
CREATE UNIQUE INDEX IF NOT EXISTS usuarios_correo_lower_key
  ON public.usuarios (lower(correo)) WHERE correo IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 13. Trigger updated_at
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_usuarios_updated_at ON public.usuarios;
CREATE TRIGGER trg_usuarios_updated_at
  BEFORE UPDATE ON public.usuarios
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_materias_updated_at ON public.materias;
CREATE TRIGGER trg_materias_updated_at
  BEFORE UPDATE ON public.materias
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_calificaciones_updated_at ON public.calificaciones_evaluacion;
CREATE TRIGGER trg_calificaciones_updated_at
  BEFORE UPDATE ON public.calificaciones_evaluacion
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_tutorias_updated_at ON public.tutorias;
CREATE TRIGGER trg_tutorias_updated_at
  BEFORE UPDATE ON public.tutorias
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 14. RLS: bloquear acceso directo con anon/authenticated de Supabase.
-- El backend accede por conexión directa (postgres/service_role), que ignora RLS.
-- ----------------------------------------------------------------------------
ALTER TABLE public.usuarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.materias ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inscripciones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cortes_programacion ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.temas_corte ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evaluaciones_corte ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evaluacion_temas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calificaciones_evaluacion ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.asistencias ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tutorias ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tutoria_temas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mensajes_tutoria ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reportes_tutoria ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alertas_docente ENABLE ROW LEVEL SECURITY;

COMMIT;
