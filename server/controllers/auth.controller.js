import authService from '../services/auth.service.js';

export async function activar(req, res, next) {
  try {
    const usuario = await authService.activar(req.body);
    res.json({ ok: true, data: usuario });
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const data = await authService.login(req.body);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function me(req, res, next) {
  try {
    const usuario = await authService.me(req.user.id);
    res.json({ ok: true, data: usuario });
  } catch (err) {
    next(err);
  }
}
