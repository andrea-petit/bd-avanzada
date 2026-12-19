import materiasService from '../services/materias.service.js';

export async function listar(req, res, next) {
  try {
    const materias = await materiasService.listar(req.user);
    res.json({ ok: true, data: materias });
  } catch (err) {
    next(err);
  }
}

export async function crear(req, res, next) {
  try {
    const materia = await materiasService.crear(req.body);
    res.status(201).json({ ok: true, data: materia });
  } catch (err) {
    next(err);
  }
}

export async function obtenerPorId(req, res, next) {
  try {
    const materia = await materiasService.obtenerPorId(Number(req.params.id), req.user);
    res.json({ ok: true, data: materia });
  } catch (err) {
    next(err);
  }
}

export async function actualizar(req, res, next) {
  try {
    const materia = await materiasService.actualizar(
      Number(req.params.id),
      req.body,
      req.user,
    );
    res.json({ ok: true, data: materia });
  } catch (err) {
    next(err);
  }
}

export async function eliminar(req, res, next) {
  try {
    const data = await materiasService.eliminar(Number(req.params.id));
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}
