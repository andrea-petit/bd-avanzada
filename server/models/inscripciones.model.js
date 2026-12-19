import db from '../config/db.js';

const COLUMNAS_INSCRIPCION = 'id, materia_id, estudiante_id, created_at';

const inscripcionesModel = {
  async buscarPorId(id, client = db) {
    const { rows } = await client.query(
      `SELECT ${COLUMNAS_INSCRIPCION} FROM inscripciones WHERE id = $1 LIMIT 1`,
      [id],
    );
    return rows[0] ?? null;
  },

  async buscarPorMateriaYEstudiante(materiaId, estudianteId, client = db) {
    const { rows } = await client.query(
      `SELECT ${COLUMNAS_INSCRIPCION}
       FROM inscripciones
       WHERE materia_id = $1 AND estudiante_id = $2
       LIMIT 1`,
      [materiaId, estudianteId],
    );
    return rows[0] ?? null;
  },

  async crear({ materia_id, estudiante_id }, client = db) {
    const { rows } = await client.query(
      `INSERT INTO inscripciones (materia_id, estudiante_id)
       VALUES ($1, $2)
       RETURNING ${COLUMNAS_INSCRIPCION}`,
      [materia_id, estudiante_id],
    );
    return rows[0];
  },

  async listarNomina(materiaId, client = db) {
    const { rows } = await client.query(
      `SELECT
         i.id AS inscripcion_id,
         u.id AS estudiante_id,
         u.cedula,
         u.nombre,
         u.correo,
         u.estado,
         CASE
           WHEN c.total_calificaciones > 0 THEN ROUND(c.promedio, 2)::float8
           ELSE NULL
         END AS promedio,
         CASE
           WHEN a.total_consideradas > 0 THEN ROUND(a.porcentaje, 2)::float8
           ELSE NULL
         END AS porcentaje_asistencia
       FROM inscripciones i
       JOIN usuarios u ON u.id = i.estudiante_id
       LEFT JOIN LATERAL (
         SELECT
           COUNT(*)::int AS total_calificaciones,
           AVG(ce.calificacion_obtenida / ev.nota_maxima * m.escala_maxima) AS promedio
         FROM calificaciones_evaluacion ce
         JOIN evaluaciones_corte ev ON ev.id = ce.evaluacion_id
         JOIN cortes_programacion cp ON cp.id = ev.corte_id
         JOIN materias m ON m.id = cp.materia_id
         WHERE ce.inscripcion_id = i.id
       ) c ON true
       LEFT JOIN LATERAL (
         SELECT
           (COUNT(*) FILTER (WHERE asi.estado IN ('presente', 'ausente')))::int AS total_consideradas,
           CASE
             WHEN COUNT(*) FILTER (WHERE asi.estado IN ('presente', 'ausente')) > 0
             THEN (
               (COUNT(*) FILTER (WHERE asi.estado = 'presente'))::numeric
               / (COUNT(*) FILTER (WHERE asi.estado IN ('presente', 'ausente')))::numeric
             ) * 100
             ELSE NULL
           END AS porcentaje
         FROM asistencias asi
         WHERE asi.inscripcion_id = i.id
       ) a ON true
       WHERE i.materia_id = $1
       ORDER BY u.nombre ASC, u.id ASC`,
      [materiaId],
    );
    return rows;
  },
};

export default inscripcionesModel;
