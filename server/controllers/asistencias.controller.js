import asistenciasService from '../services/asistencias.service.js';

export async function listar(req, res, next) {
  try {
    const data = await asistenciasService.listar(
      Number(req.params.id),
      req.query,
      req.user,
    );
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function guardar(req, res, next) {
  try {
    const data = await asistenciasService.guardar(
      Number(req.params.id),
      req.body.items,
      req.user,
    );
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function descargarPlantilla(req, res, next) {
  try {
    const buffer = await asistenciasService.obtenerPlantilla(
      Number(req.params.id),
      req.user,
    );
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="plantilla-asistencia.xlsx"',
    );
    res.send(buffer);
  } catch (err) {
    next(err);
  }
}

export async function importar(req, res, next) {
  try {
    const data = await asistenciasService.importarExcel(
      Number(req.params.id),
      req.file,
      req.user,
    );
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}
