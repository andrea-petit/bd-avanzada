import db from '../config/db.js';

function columnasMateria(prefijo = '') {
  const p = prefijo ? `${prefijo}.` : '';
  return `
    ${p}id,
    ${p}codigo,
    ${p}nombre,
    ${p}periodo,
    ${p}profesor_id,
    ${p}escala_maxima::float8 AS escala_maxima,
    ${p}nota_aprobatoria::float8 AS nota_aprobatoria,
    ${p}porcentaje_min_asistencia::float8 AS porcentaje_min_asistencia,
    ${p}max_ausencias,
    ${p}created_at,
    ${p}updated_at
  `;
}

const COLUMNAS_MATERIA = columnasMateria();

const materiasModel = {
  async listarParaAdmin(client = db) {
    const { rows } = await client.query(
      `SELECT ${COLUMNAS_MATERIA} FROM materias ORDER BY id ASC`,
    );
    return rows;
  },

  async listarPorProfesor(profesorId, client = db) {
    const { rows } = await client.query(
      `SELECT ${COLUMNAS_MATERIA} FROM materias WHERE profesor_id = $1 ORDER BY id ASC`,
      [profesorId],
    );
    return rows;
  },

  async listarPorEstudiante(estudianteId, client = db) {
    const { rows } = await client.query(
      `SELECT DISTINCT ${columnasMateria('materias')}
       FROM materias
       JOIN inscripciones ON inscripciones.materia_id = materias.id
       WHERE inscripciones.estudiante_id = $1
       ORDER BY materias.id ASC`,
      [estudianteId],
    );
    return rows;
  },

  async buscarPorId(id, client = db) {
    const { rows } = await client.query(
      `SELECT ${COLUMNAS_MATERIA} FROM materias WHERE id = $1 LIMIT 1`,
      [id],
    );
    return rows[0] ?? null;
  },

  async crear(
    {
      codigo,
      nombre,
      periodo,
      profesor_id,
      escala_maxima,
      nota_aprobatoria,
      porcentaje_min_asistencia,
      max_ausencias,
    },
    client = db,
  ) {
    const { rows } = await client.query(
      `INSERT INTO materias (
         codigo, nombre, periodo, profesor_id,
         escala_maxima, nota_aprobatoria, porcentaje_min_asistencia, max_ausencias
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING ${COLUMNAS_MATERIA}`,
      [
        codigo,
        nombre,
        periodo,
        profesor_id,
        escala_maxima,
        nota_aprobatoria,
        porcentaje_min_asistencia,
        max_ausencias,
      ],
    );
    return rows[0];
  },

  async actualizar(id, campos, client = db) {
    const columnasPermitidas = [
      'codigo',
      'nombre',
      'periodo',
      'profesor_id',
      'escala_maxima',
      'nota_aprobatoria',
      'porcentaje_min_asistencia',
      'max_ausencias',
    ];
    const sets = [];
    const params = [];

    for (const columna of columnasPermitidas) {
      if (campos[columna] === undefined) continue;
      params.push(campos[columna]);
      sets.push(`${columna} = $${params.length}`);
    }

    if (sets.length === 0) {
      return this.buscarPorId(id, client);
    }

    params.push(id);
    const { rows } = await client.query(
      `UPDATE materias SET ${sets.join(', ')} WHERE id = $${params.length}
       RETURNING ${COLUMNAS_MATERIA}`,
      params,
    );
    return rows[0] ?? null;
  },

  async eliminar(id, client = db) {
    const { rows } = await client.query(
      'DELETE FROM materias WHERE id = $1 RETURNING id',
      [id],
    );
    return rows[0] ?? null;
  },
};

export default materiasModel;
