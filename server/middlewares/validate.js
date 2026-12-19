import { HttpError } from '../utils/httpError.js';

/**
 * Valida params, query y body con esquemas zod.
 * Uso: validate({ body: schema, query: schema, params: schema })
 */
export function validate(schemas = {}) {
  return (req, res, next) => {
    try {
      for (const key of ['params', 'query', 'body']) {
        const schema = schemas[key];
        if (!schema) continue;

        const result = schema.safeParse(req[key]);
        if (!result.success) {
          const details = result.error.issues.map((issue) => ({
            path: issue.path.join('.') || key,
            message: issue.message,
          }));
          throw new HttpError(400, 'VALIDACION', 'Datos de entrada inválidos', details);
        }

        // En Express 5 req.query es un getter: se redefine como propiedad propia.
        Object.defineProperty(req, key, {
          value: result.data,
          writable: true,
          configurable: true,
        });
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}
