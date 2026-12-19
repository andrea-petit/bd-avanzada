import { ZodError } from 'zod';
import env from '../config/env.js';
import { HttpError } from '../utils/httpError.js';

export function notFound(req, res, next) {
  next(new HttpError(404, 'RUTA_NO_ENCONTRADA', `Ruta no encontrada: ${req.method} ${req.originalUrl}`));
}

export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  let status = 500;
  let code = 'ERROR_INTERNO';
  let message = 'Error interno del servidor';
  let details;

  if (err instanceof HttpError) {
    status = err.status;
    code = err.code;
    message = err.message;
    details = err.details;
  } else if (err instanceof ZodError) {
    status = 400;
    code = 'VALIDACION';
    message = 'Datos de entrada inválidos';
    details = err.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }));
  } else if (err?.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400)) {
    status = 400;
    code = 'JSON_INVALIDO';
    message = 'El cuerpo de la petición no es un JSON válido';
  } else if (err?.name === 'MulterError') {
    status = 400;
    code = 'ARCHIVO_INVALIDO';
    message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'El archivo supera el tamaño máximo permitido'
        : `Error al recibir el archivo: ${err.message}`;
  } else if (err?.code === '23505') {
    status = 409;
    code = 'CONFLICTO';
    message = 'El registro ya existe';
  } else if (err?.code === '23503') {
    status = 409;
    code = 'REFERENCIA_INVALIDA';
    message = 'El registro está referenciado o no existe';
  } else if (err?.code === '22P02') {
    status = 400;
    code = 'VALIDACION';
    message = 'Formato de dato inválido';
  }

  if (status >= 500 && env.NODE_ENV !== 'test') {
    console.error(err);
  }

  const body = { ok: false, error: { code, message } };
  if (details !== undefined) body.error.details = details;

  return res.status(status).json(body);
}
