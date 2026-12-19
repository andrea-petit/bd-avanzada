import bcrypt from 'bcrypt';
import usuariosModel from '../models/usuarios.model.js';
import { HttpError } from '../utils/httpError.js';

const BCRYPT_COST = 12;

const usuariosService = {
  async listar(filtros = {}) {
    return usuariosModel.listar(filtros);
  },

  async crear(datos) {
    const existente = await usuariosModel.buscarPorCedula(datos.cedula);
    if (existente) {
      throw new HttpError(409, 'CEDULA_DUPLICADA', 'Ya existe un usuario con esa cédula');
    }

    const password_hash = await bcrypt.hash(datos.password, BCRYPT_COST);

    try {
      return await usuariosModel.crear({
        cedula: datos.cedula,
        nombre: datos.nombre,
        correo: datos.correo.trim().toLowerCase(),
        password_hash,
        rol: datos.rol,
        estado: datos.estado ?? 'activo',
      });
    } catch (err) {
      if (err?.code === '23505') {
        throw new HttpError(409, 'CONFLICTO', 'La cédula o el correo ya están registrados');
      }
      throw err;
    }
  },

  async actualizar(id, cambios) {
    const actual = await usuariosModel.buscarPorId(id);
    if (!actual) {
      throw new HttpError(404, 'USUARIO_NO_ENCONTRADO', 'Usuario no encontrado');
    }

    if (cambios.cedula && cambios.cedula !== actual.cedula) {
      const existente = await usuariosModel.buscarPorCedula(cambios.cedula);
      if (existente && existente.id !== id) {
        throw new HttpError(409, 'CEDULA_DUPLICADA', 'Ya existe un usuario con esa cédula');
      }
    }

    const campos = {};
    for (const clave of ['cedula', 'nombre', 'rol', 'estado']) {
      if (cambios[clave] !== undefined) campos[clave] = cambios[clave];
    }
    if (cambios.correo !== undefined) {
      campos.correo = cambios.correo.trim().toLowerCase();
    }
    if (cambios.password !== undefined) {
      campos.password_hash = await bcrypt.hash(cambios.password, BCRYPT_COST);
    }

    try {
      const actualizado = await usuariosModel.actualizar(id, campos);
      if (!actualizado) {
        throw new HttpError(404, 'USUARIO_NO_ENCONTRADO', 'Usuario no encontrado');
      }
      return actualizado;
    } catch (err) {
      if (err?.code === '23505') {
        throw new HttpError(409, 'CONFLICTO', 'La cédula o el correo ya están registrados');
      }
      throw err;
    }
  },
};

export default usuariosService;
