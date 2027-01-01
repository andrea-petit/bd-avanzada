import usuariosService from '../services/usuarios.service.js';

export async function listar(req, res, next) {
  try {
    const usuarios = await usuariosService.listar(req.query);
    res.json({ ok: true, data: usuarios });
  } catch (err) {
    next(err);
  }
}

export async function crear(req, res, next) {
  try {
    const usuario = await usuariosService.crear(req.body);
    res.status(201).json({ ok: true, data: usuario });
  } catch (err) {
    next(err);
  }
}

export async function actualizar(req, res, next) {
  try {
    const usuario = await usuariosService.actualizar(
      Number(req.params.id),
      req.body,
      req.user,
    );
    res.json({ ok: true, data: usuario });
  } catch (err) {
    next(err);
  }
}

export async function eliminar(req, res, next) {
  try {
    const usuario = await usuariosService.eliminar(Number(req.params.id), req.user);
    res.json({ ok: true, data: usuario });
  } catch (err) {
    next(err);
  }
}
