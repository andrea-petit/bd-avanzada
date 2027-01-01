import db from '../config/db.js';

const COLUMNAS_ALERTA = `
  id,
  profesor_id,
  estudiante_id,
  materia_id,
  corte_id,
  tutoria_id,
  tipo,
  severidad,
  mensaje,
  leida,
  leida_en,
  created_at
`;

const alertasModel = {
  async buscarNoLeidaSimilar(
    { profesor_id, estudiante_id, materia_id = null, corte_id = null, tipo },
    client = db,
  ) {
    const { rows } = await client.query(
      `SELECT ${COLUMNAS_ALERTA}
       FROM alertas_docente
       WHERE profesor_id = $1
         AND estudiante_id = $2
         AND materia_id IS NOT DISTINCT FROM $3
         AND corte_id IS NOT DISTINCT FROM $4
         AND tipo = $5
         AND leida = false
       ORDER BY id ASC
       LIMIT 1`,
      [profesor_id, estudiante_id, materia_id, corte_id, tipo],
    );
    return rows[0] ?? null;
  },

  async crearAlerta(
    {
      profesor_id,
      estudiante_id,
      materia_id = null,
      corte_id = null,
      tutoria_id = null,
      tipo,
      severidad = 'media',
      mensaje,
    },
    client = db,
  ) {
    const { rows } = await client.query(
      `INSERT INTO alertas_docente (
         profesor_id, estudiante_id, materia_id, corte_id, tutoria_id, tipo, severidad, mensaje
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING ${COLUMNAS_ALERTA}`,
      [
        profesor_id,
        estudiante_id,
        materia_id,
        corte_id,
        tutoria_id,
        tipo,
        severidad,
        mensaje,
      ],
    );
    return rows[0];
  },

  async actualizarAlerta(id, { severidad, mensaje = null, tutoria_id = null }, client = db) {
    const { rows } = await client.query(
      `UPDATE alertas_docente
       SET severidad = $2,
           mensaje = COALESCE($3, mensaje),
           tutoria_id = COALESCE($4, tutoria_id)
       WHERE id = $1
       RETURNING ${COLUMNAS_ALERTA}`,
      [id, severidad, mensaje, tutoria_id],
    );
    return rows[0] ?? null;
  },

  async listar({ profesor_id = null, leida = null } = {}, client = db) {
    const condiciones = [];
    const params = [];

    if (profesor_id !== null && profesor_id !== undefined) {
      params.push(profesor_id);
      condiciones.push(`profesor_id = $${params.length}`);
    }
    if (leida !== null && leida !== undefined) {
      params.push(leida);
      condiciones.push(`leida = $${params.length}`);
    }

    const where = condiciones.length > 0 ? `WHERE ${condiciones.join(' AND ')}` : '';
    const { rows } = await client.query(
      `SELECT ${COLUMNAS_ALERTA}
       FROM alertas_docente
       ${where}
       ORDER BY created_at DESC, id DESC`,
      params,
    );
    return rows;
  },

  async buscarPorId(id, client = db) {
    const { rows } = await client.query(
      `SELECT ${COLUMNAS_ALERTA} FROM alertas_docente WHERE id = $1 LIMIT 1`,
      [id],
    );
    return rows[0] ?? null;
  },

  async marcarLeida(id, client = db) {
    const { rows } = await client.query(
      `UPDATE alertas_docente
       SET leida = true, leida_en = now()
       WHERE id = $1
       RETURNING ${COLUMNAS_ALERTA}`,
      [id],
    );
    return rows[0] ?? null;
  },

  async marcarTodasLeidas(profesorId = null, client = db) {
    const condiciones = ['leida = false'];
    const params = [];
    if (profesorId !== null && profesorId !== undefined) {
      params.push(profesorId);
      condiciones.push(`profesor_id = $${params.length}`);
    }
    const { rows } = await client.query(
      `UPDATE alertas_docente
       SET leida = true, leida_en = now()
       WHERE ${condiciones.join(' AND ')}
       RETURNING id`,
      params,
    );
    return rows.length;
  },
};

export default alertasModel;
