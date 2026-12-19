import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import usuariosModel from '../models/usuarios.model.js';
import { HttpError } from '../utils/httpError.js';

const BCRYPT_COST = 12;

function usuarioPublico(usuario) {
  if (!usuario) return null;
  const { password_hash, ...resto } = usuario;
  return resto;
}

const authService = {
  async activar({ cedula, correo, password }) {
    const usuario = await usuariosModel.buscarPorCedula(cedula);
    if (!usuario) {
      throw new HttpError(404, 'NO_EN_NOMINA', 'No apareces en la nómina');
    }
    if (usuario.estado === 'activo') {
      throw new HttpError(409, 'CUENTA_ACTIVA', 'La cuenta ya está activa');
    }

    const correoNormalizado = correo.trim().toLowerCase();
    if (usuario.correo && usuario.correo.trim().toLowerCase() !== correoNormalizado) {
      throw new HttpError(
        409,
        'CORREO_NO_COINCIDE',
        'El correo no coincide con el registrado para esta cédula',
      );
    }

    const password_hash = await bcrypt.hash(password, BCRYPT_COST);

    try {
      const actualizado = await usuariosModel.activarCuenta(usuario.id, {
        correo: correoNormalizado,
        password_hash,
      });
      return usuarioPublico(actualizado);
    } catch (err) {
      if (err?.code === '23505') {
        throw new HttpError(409, 'CORREO_EN_USO', 'El correo ya está registrado');
      }
      throw err;
    }
  },

  async login({ identificador, password }) {
    const usuario = await usuariosModel.buscarPorIdentificador(identificador);
    const credencialesInvalidas = () =>
      new HttpError(401, 'CREDENCIALES_INVALIDAS', 'Credenciales inválidas');

    if (!usuario || usuario.estado !== 'activo' || !usuario.password_hash) {
      throw credencialesInvalidas();
    }

    const passwordOk = await bcrypt.compare(password, usuario.password_hash);
    if (!passwordOk) {
      throw credencialesInvalidas();
    }

    const token = jwt.sign(
      { sub: usuario.id, rol: usuario.rol, cedula: usuario.cedula },
      env.JWT_SECRET,
      { algorithm: 'HS256', expiresIn: env.JWT_EXPIRES_IN },
    );

    return {
      token,
      usuario: {
        id: usuario.id,
        cedula: usuario.cedula,
        nombre: usuario.nombre,
        correo: usuario.correo,
        rol: usuario.rol,
      },
    };
  },

  async me(usuarioId) {
    const usuario = await usuariosModel.buscarPorId(usuarioId);
    if (!usuario || usuario.estado !== 'activo') {
      throw new HttpError(401, 'NO_AUTENTICADO', 'Usuario no válido o inactivo');
    }
    return usuarioPublico(usuario);
  },
};

export default authService;
