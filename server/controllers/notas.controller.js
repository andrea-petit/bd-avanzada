import notasService from '../services/notas.service.js';

export async function obtenerMatriz(req, res, next) {
  try {
    const data = await notasService.obtenerMatrizNotas(
      Number(req.params.id),
      Number(req.params.corteId),
      req.user,
    );
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function guardar(req, res, next) {
  try {
    const data = await notasService.guardarNotas(
      Number(req.params.id),
      Number(req.params.corteId),
      req.body.items,
      req.user,
    );
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function obtenerMisNotas(req, res, next) {
  try {
    const data = await notasService.obtenerNotasEstudiante(Number(req.params.id), req.user);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}
