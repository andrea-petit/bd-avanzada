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

export async function descargarPlantillaNotas(req, res, next) {
  try {
    const buffer = await notasService.obtenerPlantillaNotas(
      Number(req.params.id),
      Number(req.params.corteId),
      req.user,
    );
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="plantilla-notas-corte-${Number(req.params.corteId)}.xlsx"`,
    );
    res.send(buffer);
  } catch (err) {
    next(err);
  }
}

export async function descargarPdfNotas(req, res, next) {
  try {
    const { buffer, filename } = await notasService.obtenerPdfNotas(
      Number(req.params.id),
      Number(req.params.corteId),
      req.user,
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  } catch (err) {
    next(err);
  }
}

export async function importarNotas(req, res, next) {
  try {
    const data = await notasService.importarNotasExcel(
      Number(req.params.id),
      Number(req.params.corteId),
      req.file,
      req.user,
    );
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function importarNotasActa(req, res, next) {
  try {
    const data = await notasService.importarNotasActa(
      Number(req.params.id),
      req.file,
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
