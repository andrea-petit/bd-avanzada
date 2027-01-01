import inscripcionesService from '../services/inscripciones.service.js';

export async function crear(req, res, next) {
  try {
    const data = await inscripcionesService.crear(
      Number(req.params.id),
      req.body,
      req.user,
    );
    res.status(201).json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function listarEstudiantes(req, res, next) {
  try {
    const estudiantes = await inscripcionesService.listarEstudiantes(
      Number(req.params.id),
      req.user,
    );
    res.json({ ok: true, data: estudiantes });
  } catch (err) {
    next(err);
  }
}

export async function importarInscripciones(req, res, next) {
  try {
    const data = await inscripcionesService.importarPdf(
      Number(req.params.id),
      req.file,
      req.user,
    );
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}
