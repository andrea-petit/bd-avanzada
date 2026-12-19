import programacionService from '../services/programacion.service.js';

export async function obtener(req, res, next) {
  try {
    const data = await programacionService.obtenerProgramacion(Number(req.params.id), req.user);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function guardar(req, res, next) {
  try {
    const data = await programacionService.guardarProgramacion(
      Number(req.params.id),
      req.body,
      req.user,
    );
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function descargarPlantilla(req, res, next) {
  try {
    const buffer = await programacionService.obtenerPlantilla(Number(req.params.id), req.user);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="plantilla-programacion.xlsx"',
    );
    res.send(buffer);
  } catch (err) {
    next(err);
  }
}

export async function importar(req, res, next) {
  try {
    const data = await programacionService.importarExcel(
      Number(req.params.id),
      req.file,
      req.user,
    );
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}
