import bcrypt from 'bcrypt';
import usuariosModel from '../models/usuarios.model.js';
import materiasModel from '../models/materias.model.js';
import { HttpError } from '../utils/httpError.js';

const BCRYPT_COST = 12;

async function asegurarNoEsUltimoAdmin(usuario) {
  if (usuario.rol !== 'admin' || usuario.estado !== 'activo') return;
  const admins = await usuariosModel.listar({ rol: 'admin', estado: 'activo' });
  const otros = (admins ?? []).filter((admin) => Number(admin.id) !== Number(usuario.id));
  if (otros.length === 0) {
    throw new HttpError(
      409,
      'ULTIMO_ADMIN',
      'No puedes inactivar ni cambiar de rol al último administrador activo',
    );
  }
}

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

  async actualizar(id, cambios, actor = null) {
    const actual = await usuariosModel.buscarPorId(id);
    if (!actual) {
      throw new HttpError(404, 'USUARIO_NO_ENCONTRADO', 'Usuario no encontrado');
    }

    if (actor && Number(actor.id) === Number(id) && cambios.rol !== undefined && cambios.rol !== actual.rol) {
      throw new HttpError(403, 'CAMPO_NO_PERMITIDO', 'No puedes cambiar tu propio rol');
    }

    if (cambios.estado === 'inactivo') {
      if (actor && Number(actor.id) === Number(id)) {
        throw new HttpError(400, 'NO_PUEDE_INACTIVARSE', 'No puedes inactivar tu propia cuenta');
      }
      await asegurarNoEsUltimoAdmin(actual);
    }

    if (cambios.rol !== undefined && cambios.rol !== actual.rol) {
      if (actual.rol === 'profesor' && cambios.rol !== 'profesor') {
        const materias = await materiasModel.listarPorProfesor(id);
        if (Array.isArray(materias) && materias.length > 0) {
          throw new HttpError(
            409,
            'PROFESOR_CON_MATERIAS',
            'Reasigna sus materias antes de cambiar el rol a estudiante',
          );
        }
      }
      if (actual.rol === 'admin' && actual.estado === 'activo' && cambios.rol !== 'admin') {
        await asegurarNoEsUltimoAdmin(actual);
      }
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

  async eliminar(id, actor) {
    const actual = await usuariosModel.buscarPorId(id);
    if (!actual) {
      throw new HttpError(404, 'USUARIO_NO_ENCONTRADO', 'Usuario no encontrado');
    }
    if (actor && Number(actor.id) === Number(id)) {
      throw new HttpError(400, 'NO_PUEDE_INACTIVARSE', 'No puedes inactivar tu propia cuenta');
    }
    if (actual.estado === 'inactivo') return actual;
    await asegurarNoEsUltimoAdmin(actual);
    const actualizado = await usuariosModel.actualizar(id, { estado: 'inactivo' });
    if (!actualizado) {
      throw new HttpError(404, 'USUARIO_NO_ENCONTRADO', 'Usuario no encontrado');
    }
    return actualizado;
  },
};

export default usuariosService;
