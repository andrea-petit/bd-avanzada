import db from '../config/db.js';

const COLUMNAS_CORTE =
  'id, materia_id, numero_corte, nombre_corte, ponderacion_corte::float8 AS ponderacion_corte';
const COLUMNAS_TEMA = 'id, corte_id, titulo, descripcion, orden';
const COLUMNAS_EVALUACION =
  'id, corte_id, titulo, ponderacion::float8 AS ponderacion, nota_maxima::float8 AS nota_maxima';

const programacionModel = {
  async buscarCortesPorMateria(materiaId, client = db) {
    const { rows } = await client.query(
      `SELECT ${COLUMNAS_CORTE} FROM cortes_programacion WHERE materia_id = $1 ORDER BY numero_corte ASC`,
      [materiaId],
    );
    return rows;
  },

  async buscarTemasPorMateria(materiaId, client = db) {
    const { rows } = await client.query(
      `SELECT t.id, t.corte_id, t.titulo, t.descripcion, t.orden
       FROM temas_corte t
       JOIN cortes_programacion c ON c.id = t.corte_id
       WHERE c.materia_id = $1
       ORDER BY t.corte_id ASC, t.orden ASC`,
      [materiaId],
    );
    return rows;
  },

  async buscarEvaluacionesPorMateria(materiaId, client = db) {
    const { rows } = await client.query(
      `SELECT e.id, e.corte_id, e.titulo,
              e.ponderacion::float8 AS ponderacion,
              e.nota_maxima::float8 AS nota_maxima
       FROM evaluaciones_corte e
       JOIN cortes_programacion c ON c.id = e.corte_id
       WHERE c.materia_id = $1
       ORDER BY e.corte_id ASC, e.id ASC`,
      [materiaId],
    );
    return rows;
  },

  async buscarEvaluacionTemasPorMateria(materiaId, client = db) {
    const { rows } = await client.query(
      `SELECT et.evaluacion_id, et.tema_id
       FROM evaluacion_temas et
       JOIN evaluaciones_corte e ON e.id = et.evaluacion_id
       JOIN cortes_programacion c ON c.id = e.corte_id
       WHERE c.materia_id = $1
       ORDER BY et.evaluacion_id ASC, et.tema_id ASC`,
      [materiaId],
    );
    return rows;
  },

  async crearCorte({ materia_id, numero_corte, nombre_corte, ponderacion_corte }, client = db) {
    const { rows } = await client.query(
      `INSERT INTO cortes_programacion (materia_id, numero_corte, nombre_corte, ponderacion_corte)
       VALUES ($1, $2, $3, $4)
       RETURNING ${COLUMNAS_CORTE}`,
      [materia_id, numero_corte, nombre_corte, ponderacion_corte],
    );
    return rows[0];
  },

  async actualizarCorte(id, { numero_corte, nombre_corte, ponderacion_corte }, client = db) {
    const { rows } = await client.query(
      `UPDATE cortes_programacion
       SET numero_corte = $2, nombre_corte = $3, ponderacion_corte = $4
       WHERE id = $1
       RETURNING ${COLUMNAS_CORTE}`,
      [id, numero_corte, nombre_corte, ponderacion_corte],
    );
    return rows[0] ?? null;
  },

  async eliminarCorte(id, client = db) {
    const { rows } = await client.query(
      'DELETE FROM cortes_programacion WHERE id = $1 RETURNING id',
      [id],
    );
    return rows[0] ?? null;
  },

  async desplazarOrdenesTemas(corteId, offset, client = db) {
    await client.query(
      'UPDATE temas_corte SET orden = orden + $2 WHERE corte_id = $1',
      [corteId, offset],
    );
  },

  async crearTema({ corte_id, titulo, descripcion, orden }, client = db) {
    const { rows } = await client.query(
      `INSERT INTO temas_corte (corte_id, titulo, descripcion, orden)
       VALUES ($1, $2, $3, $4)
       RETURNING ${COLUMNAS_TEMA}`,
      [corte_id, titulo, descripcion, orden],
    );
    return rows[0];
  },

  async actualizarTema(id, { titulo, descripcion, orden }, client = db) {
    const { rows } = await client.query(
      `UPDATE temas_corte
       SET titulo = $2, descripcion = $3, orden = $4
       WHERE id = $1
       RETURNING ${COLUMNAS_TEMA}`,
      [id, titulo, descripcion, orden],
    );
    return rows[0] ?? null;
  },

  async eliminarTema(id, client = db) {
    const { rows } = await client.query(
      'DELETE FROM temas_corte WHERE id = $1 RETURNING id',
      [id],
    );
    return rows[0] ?? null;
  },

  async crearEvaluacion({ corte_id, titulo, ponderacion, nota_maxima }, client = db) {
    const { rows } = await client.query(
      `INSERT INTO evaluaciones_corte (corte_id, titulo, ponderacion, nota_maxima)
       VALUES ($1, $2, $3, $4)
       RETURNING ${COLUMNAS_EVALUACION}`,
      [corte_id, titulo, ponderacion, nota_maxima],
    );
    return rows[0];
  },

  async actualizarEvaluacion(id, { titulo, ponderacion, nota_maxima }, client = db) {
    const { rows } = await client.query(
      `UPDATE evaluaciones_corte
       SET titulo = $2, ponderacion = $3, nota_maxima = $4
       WHERE id = $1
       RETURNING ${COLUMNAS_EVALUACION}`,
      [id, titulo, ponderacion, nota_maxima],
    );
    return rows[0] ?? null;
  },

  async eliminarEvaluacion(id, client = db) {
    const { rows } = await client.query(
      'DELETE FROM evaluaciones_corte WHERE id = $1 RETURNING id',
      [id],
    );
    return rows[0] ?? null;
  },

  async reemplazarTemasEvaluacion(evaluacionId, temaIds, client = db) {
    await client.query('DELETE FROM evaluacion_temas WHERE evaluacion_id = $1', [evaluacionId]);
    for (const temaId of temaIds) {
      await client.query(
        `INSERT INTO evaluacion_temas (evaluacion_id, tema_id)
         VALUES ($1, $2)
         ON CONFLICT (evaluacion_id, tema_id) DO NOTHING`,
        [evaluacionId, temaId],
      );
    }
  },

  async contarCalificacionesEvaluacion(evaluacionId, client = db) {
    const { rows } = await client.query(
      'SELECT COUNT(*)::int AS total FROM calificaciones_evaluacion WHERE evaluacion_id = $1',
      [evaluacionId],
    );
    return rows[0]?.total ?? 0;
  },

  async contarDependenciasCorte(corteId, client = db) {
    const { rows } = await client.query(
      `SELECT
         (SELECT COUNT(*)::int
          FROM calificaciones_evaluacion ce
          JOIN evaluaciones_corte e ON e.id = ce.evaluacion_id
          WHERE e.corte_id = $1) AS calificaciones,
         (SELECT COUNT(*)::int FROM asistencias WHERE corte_id = $1) AS asistencias`,
      [corteId],
    );
    return {
      calificaciones: rows[0]?.calificaciones ?? 0,
      asistencias: rows[0]?.asistencias ?? 0,
    };
  },
};

export default programacionModel;
