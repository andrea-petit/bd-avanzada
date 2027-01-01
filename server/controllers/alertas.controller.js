import alertasService from '../services/alertas.service.js';

export async function listar(req, res, next) {
  try {
    const data = await alertasService.listar(req.user, req.query);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function marcarLeida(req, res, next) {
  try {
    const data = await alertasService.marcarLeida(Number(req.params.id), req.user);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function marcarTodasLeidas(req, res, next) {
  try {
    const data = await alertasService.marcarTodasLeidas(req.user);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}
