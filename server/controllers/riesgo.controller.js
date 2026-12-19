import riesgoService from '../services/riesgo.service.js';

export async function evaluarMateria(req, res, next) {
  try {
    const data = await riesgoService.evaluarMateria(Number(req.params.id), req.user);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}
