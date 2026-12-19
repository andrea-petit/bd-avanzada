import tutoriaService from '../services/tutoria.service.js';

export async function listar(req, res, next) {
  try {
    const data = await tutoriaService.listar(req.user, req.query);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function obtenerDetalle(req, res, next) {
  try {
    const data = await tutoriaService.obtenerDetalle(Number(req.params.id), req.user);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function crear(req, res, next) {
  try {
    const data = await tutoriaService.crearManual(req.body, req.user);
    res.status(201).json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function solicitar(req, res, next) {
  try {
    const data = await tutoriaService.solicitar(req.body, req.user);
    res.status(201).json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function aprobar(req, res, next) {
  try {
    const data = await tutoriaService.aprobar(Number(req.params.id), req.body, req.user);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function enviarMensaje(req, res, next) {
  try {
    const data = await tutoriaService.enviarMensaje(
      Number(req.params.id),
      req.body.contenido,
      req.user,
    );
    res.status(201).json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function cerrar(req, res, next) {
  try {
    const data = await tutoriaService.cerrar(Number(req.params.id), req.user);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function obtenerReporte(req, res, next) {
  try {
    const data = await tutoriaService.obtenerReporte(Number(req.params.id), req.user);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function marcarReporteLeido(req, res, next) {
  try {
    const data = await tutoriaService.marcarReporteLeido(Number(req.params.id), req.user);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function subirMaterial(req, res, next) {
  try {
    const data = await tutoriaService.subirMaterial(Number(req.params.id), req.file, req.user);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function rechazar(req, res, next) {
  try {
    const data = await tutoriaService.rechazar(Number(req.params.id), req.user);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}
