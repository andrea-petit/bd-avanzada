import db from '../config/db.js';

const COLUMNAS_PUBLICAS = 'id, cedula, nombre, correo, rol, estado, created_at, updated_at';

const usuariosModel = {
  async buscarPorCedula(cedula, client = db) {
    const { rows } = await client.query(
      `SELECT ${COLUMNAS_PUBLICAS} FROM usuarios WHERE cedula = $1 LIMIT 1`,
      [cedula],
    );
    return rows[0] ?? null;
  },

  async buscarPorCedulaNormalizada(cedula, client = db) {
    const clave = String(cedula ?? '').replace(/\D/g, '');
    if (!clave) return null;
    const { rows } = await client.query(
      `SELECT ${COLUMNAS_PUBLICAS}
       FROM usuarios
       WHERE regexp_replace(cedula, '[^0-9]', '', 'g') = $1
       ORDER BY id ASC
       LIMIT 1`,
      [clave],
    );
    return rows[0] ?? null;
  },

  async buscarPorIdentificador(identificador, client = db) {
    const { rows } = await client.query(
      `SELECT ${COLUMNAS_PUBLICAS}, password_hash
       FROM usuarios
       WHERE cedula = $1 OR lower(correo) = lower($1)
       LIMIT 1`,
      [identificador],
    );
    return rows[0] ?? null;
  },

  async buscarPorId(id, client = db) {
    const { rows } = await client.query(
      `SELECT ${COLUMNAS_PUBLICAS} FROM usuarios WHERE id = $1 LIMIT 1`,
      [id],
    );
    return rows[0] ?? null;
  },

  async listar({ rol, estado } = {}, client = db) {
    const condiciones = [];
    const params = [];

    if (rol) {
      params.push(rol);
      condiciones.push(`rol = $${params.length}`);
    }
    if (estado) {
      params.push(estado);
      condiciones.push(`estado = $${params.length}`);
    }

    const where = condiciones.length > 0 ? `WHERE ${condiciones.join(' AND ')}` : '';
    const { rows } = await client.query(
      `SELECT ${COLUMNAS_PUBLICAS} FROM usuarios ${where} ORDER BY id ASC`,
      params,
    );
    return rows;
  },

  async crear(
    { cedula, nombre, correo = null, password_hash = null, rol, estado = 'pendiente' },
    client = db,
  ) {
    const { rows } = await client.query(
      `INSERT INTO usuarios (cedula, nombre, correo, password_hash, rol, estado)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING ${COLUMNAS_PUBLICAS}`,
      [cedula, nombre, correo, password_hash, rol, estado],
    );
    return rows[0];
  },

  async activarCuenta(id, { correo, password_hash }, client = db) {
    const { rows } = await client.query(
      `UPDATE usuarios
       SET correo = $2, password_hash = $3, estado = 'activo'
       WHERE id = $1
       RETURNING ${COLUMNAS_PUBLICAS}`,
      [id, correo, password_hash],
    );
    return rows[0] ?? null;
  },

  async actualizar(id, campos, client = db) {
    const columnasPermitidas = ['cedula', 'nombre', 'correo', 'password_hash', 'rol', 'estado'];
    const sets = [];
    const params = [];

    for (const columna of columnasPermitidas) {
      if (campos[columna] === undefined) continue;
      params.push(campos[columna]);
      sets.push(`${columna} = $${params.length}`);
    }

    if (sets.length === 0) {
      const { rows } = await client.query(
        `SELECT ${COLUMNAS_PUBLICAS} FROM usuarios WHERE id = $1 LIMIT 1`,
        [id],
      );
      return rows[0] ?? null;
    }

    params.push(id);
    const { rows } = await client.query(
      `UPDATE usuarios SET ${sets.join(', ')} WHERE id = $${params.length}
       RETURNING ${COLUMNAS_PUBLICAS}`,
      params,
    );
    return rows[0] ?? null;
  },
};

export default usuariosModel;
