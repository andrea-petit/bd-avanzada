import './helpers/testEnv.js';
import { describe, it, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import ExcelJS from 'exceljs';
import { generarToken } from './helpers/authToken.js';

const { default: app } = await import('../app.js');
const { default: db } = await import('../config/db.js');
const { default: materiasModel } = await import('../models/materias.model.js');
const { default: programacionModel } = await import('../models/programacion.model.js');
const { default: excelService } = await import('../services/excel.service.js');

const profesorToken = generarToken({ id: 2, rol: 'profesor', cedula: '2000' });

const materiaBase = {
  id: 1,
  codigo: 'MAT101',
  nombre: 'Matemáticas',
  periodo: '2026-1',
  profesor_id: 2,
  escala_maxima: 20,
  nota_aprobatoria: 10,
  porcentaje_min_asistencia: 75,
  max_ausencias: 4,
};

async function crearWorkbookProgramacion({ ponderacionesCortes = [25, 25, 25, 25] } = {}) {
  const workbook = new ExcelJS.Workbook();

  const cortes = workbook.addWorksheet('Cortes');
  cortes.addRow(['numero_corte', 'nombre_corte', 'ponderacion_corte']);
  ponderacionesCortes.forEach((ponderacion, indice) => {
    cortes.addRow([indice + 1, `Corte ${indice + 1}`, ponderacion]);
  });

  const temas = workbook.addWorksheet('Temas');
  temas.addRow(['numero_corte', 'titulo', 'descripcion', 'orden']);
  temas.addRow([1, 'Tema 1', 'Descripción', 1]);
  temas.addRow([1, 'Tema 2', '', 2]);

  const evaluaciones = workbook.addWorksheet('Evaluaciones');
  evaluaciones.addRow(['numero_corte', 'titulo', 'ponderacion', 'nota_maxima', 'temas']);
  evaluaciones.addRow([1, 'Parcial', 60, 20, 'Tema 1; Tema 2']);
  evaluaciones.addRow([1, 'Taller', 40, 10, 'Tema 1']);
  for (let numero = 2; numero <= 4; numero += 1) {
    evaluaciones.addRow([numero, `Evaluación ${numero}`, 100, 20, '']);
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

function mockTransaccion() {
  const queries = [];
  let released = false;
  const fakeClient = {
    query: async (sql) => {
      queries.push(sql);
      return { rows: [] };
    },
    release: () => {
      released = true;
    },
  };
  mock.method(db, 'connect', async () => fakeClient);
  return { queries, isReleased: () => released };
}

function mockGuardarNuevo() {
  mock.method(materiasModel, 'buscarPorId', async () => materiaBase);
  const tx = mockTransaccion();
  let corteId = 10;
  let temaId = 100;
  let evaluacionId = 200;
  mock.method(programacionModel, 'buscarCortesPorMateria', async () => []);
  mock.method(programacionModel, 'buscarTemasPorMateria', async () => []);
  mock.method(programacionModel, 'buscarEvaluacionesPorMateria', async () => []);
  mock.method(programacionModel, 'crearCorte', async (datos) => {
    corteId += 1;
    return { id: corteId, ...datos };
  });
  mock.method(programacionModel, 'crearTema', async (datos) => {
    temaId += 1;
    return { id: temaId, ...datos };
  });
  mock.method(programacionModel, 'crearEvaluacion', async (datos) => {
    evaluacionId += 1;
    return { id: evaluacionId, ...datos };
  });
  mock.method(programacionModel, 'reemplazarTemasEvaluacion', async () => {});
  return tx;
}

describe('Excel de programación', () => {
  afterEach(() => {
    mock.restoreAll();
  });

  it('genera una plantilla válida con hojas Cortes, Temas y Evaluaciones', async () => {
    const buffer = await excelService.generarPlantillaProgramacion();
    const { programacion, errores } = await excelService.parsearProgramacionExcel(buffer);

    assert.equal(errores.length, 0);
    assert.equal(programacion.cortes.length, 4);
    for (const corte of programacion.cortes) {
      const suma = corte.evaluaciones.reduce((acc, ev) => acc + ev.ponderacion, 0);
      assert.equal(suma, 100);
    }
  });

  it('descarga la plantilla por HTTP con tipo xlsx', async () => {
    mock.method(materiasModel, 'buscarPorId', async () => materiaBase);

    const res = await request(app)
      .get('/api/materias/1/plantillas/programacion')
      .set('Authorization', `Bearer ${profesorToken}`)
      .buffer(true)
      .parse((response, callback) => {
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => callback(null, Buffer.concat(chunks)));
      });

    assert.equal(res.status, 200);
    assert.match(res.headers['content-type'], /spreadsheetml/);
    const { errores } = await excelService.parsearProgramacionExcel(res.body);
    assert.equal(errores.length, 0);
  });

  it('detecta ponderaciones inválidas por fila y no guarda nada', async () => {
    mock.method(materiasModel, 'buscarPorId', async () => materiaBase);
    const connectMock = mock.method(db, 'connect', async () => {
      throw new Error('no debería abrir transacción');
    });
    const buffer = await crearWorkbookProgramacion({ ponderacionesCortes: [20, 25, 25, 25] });

    const res = await request(app)
      .post('/api/materias/1/importar/programacion')
      .set('Authorization', `Bearer ${profesorToken}`)
      .attach('archivo', buffer, 'programacion.xlsx');

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'IMPORTACION_INVALIDA');
    assert.ok(Array.isArray(res.body.error.details));
    assert.ok(
      res.body.error.details.some(
        (detalle) =>
          detalle.hoja === 'Cortes' &&
          detalle.fila === 2 &&
          detalle.columna === 'ponderacion_corte',
      ),
    );
    assert.equal(connectMock.mock.callCount(), 0);
  });

  it('rechaza archivos con extensión distinta de .xlsx', async () => {
    const res = await request(app)
      .post('/api/materias/1/importar/programacion')
      .set('Authorization', `Bearer ${profesorToken}`)
      .attach('archivo', Buffer.from('numero_corte,nombre_corte\n1,Corte 1'), 'programacion.csv');

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'ARCHIVO_INVALIDO');
  });

  it('importa una plantilla válida y vincula temas por título dentro del corte', async () => {
    const tx = mockGuardarNuevo();
    const buffer = await crearWorkbookProgramacion();

    const res = await request(app)
      .post('/api/materias/1/importar/programacion')
      .set('Authorization', `Bearer ${profesorToken}`)
      .attach('archivo', buffer, 'programacion.xlsx');

    assert.equal(res.status, 200);
    assert.equal(res.body.data.cortes.length, 4);
    const corte1 = res.body.data.cortes[0];
    assert.equal(corte1.temas.length, 2);
    assert.deepEqual(corte1.evaluaciones[0].tema_ids, [corte1.temas[0].id, corte1.temas[1].id]);
    assert.deepEqual(corte1.evaluaciones[1].tema_ids, [corte1.temas[0].id]);
    assert.deepEqual(tx.queries, ['BEGIN', 'COMMIT']);
  });

  it('devuelve errores por fila si un tema referenciado no existe en el corte', async () => {
    const workbook = new ExcelJS.Workbook();
    const cortes = workbook.addWorksheet('Cortes');
    cortes.addRow(['numero_corte', 'nombre_corte', 'ponderacion_corte']);
    for (let i = 1; i <= 4; i += 1) cortes.addRow([i, `Corte ${i}`, 25]);
    const temas = workbook.addWorksheet('Temas');
    temas.addRow(['numero_corte', 'titulo', 'descripcion', 'orden']);
    temas.addRow([1, 'Tema 1', '', 1]);
    const evaluaciones = workbook.addWorksheet('Evaluaciones');
    evaluaciones.addRow(['numero_corte', 'titulo', 'ponderacion', 'nota_maxima', 'temas']);
    evaluaciones.addRow([1, 'Parcial', 100, 20, 'Tema inexistente']);
    for (let i = 2; i <= 4; i += 1) evaluaciones.addRow([i, `Ev ${i}`, 100, 20, '']);
    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());

    const { errores } = await excelService.parsearProgramacionExcel(buffer);

    assert.ok(
      errores.some(
        (error) =>
          error.hoja === 'Evaluaciones' &&
          error.fila === 2 &&
          error.columna === 'temas' &&
          error.mensaje.includes('Tema inexistente'),
      ),
    );
  });
});
