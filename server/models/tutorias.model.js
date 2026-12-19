import db from '../config/db.js';

const COLUMNAS_TUTORIA = `
  id,
  inscripcion_id,
  corte_id,
  evaluacion_id,
  origen,
  estado,
  motivo,
  material_url,
  material_texto_extraido,
  fecha_asignacion,
  fecha_limite,
  fecha_completada,
  created_at,
  updated_at
`;

const tutoriasModel = {
  async buscarSugeridaActiva(inscripcionId, corteId, client = db) {
    const { rows } = await client.query(
      `SELECT ${COLUMNAS_TUTORIA}
       FROM tutorias
       WHERE inscripcion_id = $1
         AND corte_id IS NOT DISTINCT FROM $2
         AND origen = 'automatica_sugerida'
         AND estado IN ('sugerida', 'asignada', 'en_progreso')
       ORDER BY id ASC
       LIMIT 1`,
      [inscripcionId, corteId],
    );
    return rows[0] ?? null;
  },

  async crearTutoria(
    {
      inscripcion_id,
      corte_id = null,
      evaluacion_id = null,
      origen = 'automatica_sugerida',
      estado = 'sugerida',
      motivo = null,
      material_url = null,
      material_texto_extraido = null,
      fecha_asignacion = null,
      fecha_limite = null,
      fecha_completada = null,
    },
    client = db,
  ) {
    const { rows } = await client.query(
      `INSERT INTO tutorias (
         inscripcion_id, corte_id, evaluacion_id, origen, estado, motivo,
         material_url, material_texto_extraido,
         fecha_asignacion, fecha_limite, fecha_completada
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING ${COLUMNAS_TUTORIA}`,
      [
        inscripcion_id,
        corte_id,
        evaluacion_id,
        origen,
        estado,
        motivo,
        material_url,
        material_texto_extraido,
        fecha_asignacion,
        fecha_limite,
        fecha_completada,
      ],
    );
    return rows[0];
  },

  async agregarTemas(tutoriaId, temaIds, client = db) {
    for (const temaId of temaIds) {
      await client.query(
        `INSERT INTO tutoria_temas (tutoria_id, tema_id)
         VALUES ($1, $2)
         ON CONFLICT (tutoria_id, tema_id) DO NOTHING`,
        [tutoriaId, temaId],
      );
    }
  },
};

export default tutoriasModel;
