import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import { HttpError } from '../utils/httpError.js';

export function auth(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return next(new HttpError(401, 'NO_AUTENTICADO', 'Token de autenticación requerido'));
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    return next(new HttpError(401, 'NO_AUTENTICADO', 'Token de autenticación requerido'));
  }

  try {
    const payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
    const id = Number(payload.sub);

    if (!Number.isInteger(id) || id <= 0 || !payload.rol || !payload.cedula) {
      return next(new HttpError(401, 'TOKEN_INVALIDO', 'Token inválido o expirado'));
    }

    req.user = { id, rol: payload.rol, cedula: payload.cedula };
    return next();
  } catch {
    return next(new HttpError(401, 'TOKEN_INVALIDO', 'Token inválido o expirado'));
  }
}
