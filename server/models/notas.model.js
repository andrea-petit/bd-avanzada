import db from '../config/db.js';

const COLUMNAS_CORTE =
  'id, materia_id, numero_corte, nombre_corte, ponderacion_corte::float8 AS ponderacion_corte';
const COLUMNAS_EVALUACION =
  'id, corte_id, titulo, ponderacion::float8 AS ponderacion, nota_maxima::float8 AS nota_maxima';
const COLUMNAS_CALIFICACION =
  'id, inscripcion_id, evaluacion_id, calificacion_obtenida::float8 AS calificacion_obtenida, updated_at';

const notasModel = {
  async buscarCortePorMateria(materiaId, corteId, client = db) {
    const { rows } = await client.query(
      `SELECT ${COLUMNAS_CORTE}
       FROM cortes_programacion
       WHERE id = $1 AND materia_id = $2
       LIMIT 1`,
      [corteId, materiaId],
    );
    return rows[0] ?? null;
  },

  async buscarEvaluacionesPorCorte(corteId, client = db) {
    const { rows } = await client.query(
      `SELECT ${COLUMNAS_EVALUACION}
       FROM evaluaciones_corte
       WHERE corte_id = $1
       ORDER BY id ASC`,
      [corteId],
    );
    return rows;
  },

  async listarInscripcionesPorMateria(materiaId, client = db) {
    const { rows } = await client.query(
      `SELECT
         i.id AS inscripcion_id,
         i.estudiante_id,
         u.cedula,
         u.nombre,
         u.estado
       FROM inscripciones i
       JOIN usuarios u ON u.id = i.estudiante_id
       WHERE i.materia_id = $1
       ORDER BY u.nombre ASC, u.id ASC`,
      [materiaId],
    );
    return rows;
  },

  async listarCalificacionesPorCorte(materiaId, corteId, client = db) {
    const { rows } = await client.query(
      `SELECT
         ce.id,
         ce.inscripcion_id,
         ce.evaluacion_id,
         ce.calificacion_obtenida::float8 AS calificacion_obtenida
       FROM calificaciones_evaluacion ce
       JOIN evaluaciones_corte e ON e.id = ce.evaluacion_id
       JOIN cortes_programacion c ON c.id = e.corte_id
       WHERE c.materia_id = $1 AND c.id = $2`,
      [materiaId, corteId],
    );
    return rows;
  },

  async listarCalificacionesPorMateria(materiaId, client = db) {
    const { rows } = await client.query(
      `SELECT
         ce.id,
         ce.inscripcion_id,
         ce.evaluacion_id,
         ce.calificacion_obtenida::float8 AS calificacion_obtenida
       FROM calificaciones_evaluacion ce
       JOIN evaluaciones_corte e ON e.id = ce.evaluacion_id
       JOIN cortes_programacion c ON c.id = e.corte_id
       WHERE c.materia_id = $1`,
      [materiaId],
    );
    return rows;
  },

  async listarCalificacionesPorInscripcion(inscripcionId, client = db) {
    const { rows } = await client.query(
      `SELECT
         ce.id,
         ce.inscripcion_id,
         ce.evaluacion_id,
         ce.calificacion_obtenida::float8 AS calificacion_obtenida
       FROM calificaciones_evaluacion ce
       WHERE ce.inscripcion_id = $1`,
      [inscripcionId],
    );
    return rows;
  },

  async upsertCalificacion(
    { inscripcion_id, evaluacion_id, calificacion_obtenida },
    client = db,
  ) {
    const { rows } = await client.query(
      `INSERT INTO calificaciones_evaluacion (inscripcion_id, evaluacion_id, calificacion_obtenida)
       VALUES ($1, $2, $3)
       ON CONFLICT (inscripcion_id, evaluacion_id)
       DO UPDATE SET
         calificacion_obtenida = EXCLUDED.calificacion_obtenida,
         updated_at = now()
       RETURNING ${COLUMNAS_CALIFICACION}`,
      [inscripcion_id, evaluacion_id, calificacion_obtenida],
    );
    return rows[0];
  },

  async eliminarCalificacion({ inscripcion_id, evaluacion_id }, client = db) {
    const { rowCount } = await client.query(
      `DELETE FROM calificaciones_evaluacion
       WHERE inscripcion_id = $1 AND evaluacion_id = $2`,
      [inscripcion_id, evaluacion_id],
    );
    return rowCount ?? 0;
  },
};

export default notasModel;
