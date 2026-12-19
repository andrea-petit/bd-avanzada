import { HttpError } from '../utils/httpError.js';

export function requireRol(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new HttpError(401, 'NO_AUTENTICADO', 'Autenticación requerida'));
    }
    if (!roles.includes(req.user.rol)) {
      return next(new HttpError(403, 'SIN_PERMISO', 'No tienes permisos para realizar esta acción'));
    }
    return next();
  };
}
