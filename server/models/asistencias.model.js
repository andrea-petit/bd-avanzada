import db from '../config/db.js';

const COLUMNAS_ASISTENCIA =
  'id, inscripcion_id, corte_id, fecha::text AS fecha, estado, alerta_manual_asistencia';

const asistenciasModel = {
  async listarPorMateria(materiaId, { fecha, inscripcion_id, corte_id } = {}, client = db) {
    const condiciones = ['i.materia_id = $1'];
    const params = [materiaId];

    if (fecha) {
      params.push(fecha);
      condiciones.push(`a.fecha = $${params.length}`);
    }
    if (inscripcion_id) {
      params.push(inscripcion_id);
      condiciones.push(`a.inscripcion_id = $${params.length}`);
    }
    if (corte_id) {
      params.push(corte_id);
      condiciones.push(`a.corte_id = $${params.length}`);
    }

    const { rows } = await client.query(
      `SELECT
         a.id,
         a.inscripcion_id,
         a.corte_id,
         a.fecha::text AS fecha,
         a.estado,
         a.alerta_manual_asistencia,
         u.cedula,
         u.nombre,
         cp.numero_corte
       FROM asistencias a
       JOIN inscripciones i ON i.id = a.inscripcion_id
       JOIN usuarios u ON u.id = i.estudiante_id
       LEFT JOIN cortes_programacion cp ON cp.id = a.corte_id
       WHERE ${condiciones.join(' AND ')}
       ORDER BY a.fecha DESC, u.nombre ASC, a.id DESC`,
      params,
    );
    return rows;
  },

  async buscarCortePorMateria(materiaId, corteId, client = db) {
    const { rows } = await client.query(
      `SELECT id, materia_id, numero_corte, nombre_corte, ponderacion_corte::float8 AS ponderacion_corte
       FROM cortes_programacion
       WHERE id = $1 AND materia_id = $2
       LIMIT 1`,
      [corteId, materiaId],
    );
    return rows[0] ?? null;
  },

  async upsertAsistencia(
    { inscripcion_id, corte_id = null, fecha, estado, alerta_manual_asistencia = false },
    client = db,
  ) {
    const { rows } = await client.query(
      `INSERT INTO asistencias (inscripcion_id, corte_id, fecha, estado, alerta_manual_asistencia)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (inscripcion_id, fecha)
       DO UPDATE SET
         corte_id = EXCLUDED.corte_id,
         estado = EXCLUDED.estado,
         alerta_manual_asistencia = EXCLUDED.alerta_manual_asistencia
       RETURNING ${COLUMNAS_ASISTENCIA}`,
      [inscripcion_id, corte_id, fecha, estado, alerta_manual_asistencia],
    );
    return rows[0];
  },
};

export default asistenciasModel;
