import './helpers/testEnv.js';
import { describe, it, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import ExcelJS from 'exceljs';
import { generarToken } from './helpers/authToken.js';

const { default: app } = await import('../app.js');
const { default: db } = await import('../config/db.js');
const { default: materiasModel } = await import('../models/materias.model.js');
const { default: notasModel } = await import('../models/notas.model.js');
const { default: usuariosModel } = await import('../models/usuarios.model.js');
const { default: inscripcionesModel } = await import('../models/inscripciones.model.js');
const { default: riesgoService } = await import('../services/riesgo.service.js');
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

const corteBase = {
  id: 11,
  materia_id: 1,
  numero_corte: 1,
  nombre_corte: 'Corte 1',
  ponderacion_corte: 25,
};

const evaluacionesBase = [
  { id: 201, corte_id: 11, titulo: 'Parcial', ponderacion: 15, nota_maxima: 20 },
  { id: 202, corte_id: 11, titulo: 'Taller', ponderacion: 10, nota_maxima: 10 },
];

async function crearWorkbookNotas({ filas = [], evaluaciones = evaluacionesBase } = {}) {
  const base = await excelService.generarPlantillaNotas({
    evaluaciones,
    estudiantes: filas.map((fila, indice) => ({
      inscripcion_id: fila.inscripcion_id ?? 100 + indice,
      cedula: fila.cedula,
      nombre: fila.nombre,
    })),
    calificaciones: [],
  });
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(base);
  const sheet = workbook.getWorksheet('Notas');
  filas.forEach((fila, indice) => {
    const row = sheet.getRow(indice + 5);
    evaluaciones.forEach((_, evalIndice) => {
      const valor = fila.notas?.[evalIndice];
      if (valor !== undefined && valor !== null) {
        row.getCell(3 + evalIndice).value = valor;
      }
    });
  });
  return Buffer.from(await workbook.xlsx.writeBuffer());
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

function mockBaseNotas() {
  mock.method(materiasModel, 'buscarPorId', async () => materiaBase);
  mock.method(notasModel, 'buscarCortePorMateria', async () => corteBase);
  mock.method(notasModel, 'buscarEvaluacionesPorCorte', async () => evaluacionesBase);
}

describe('Excel de notas por corte', () => {
  afterEach(() => {
    mock.restoreAll();
  });

  it('genera plantilla con una columna por evaluación y hoja Mapa oculta', async () => {
    const buffer = await excelService.generarPlantillaNotas({
      evaluaciones: evaluacionesBase,
      estudiantes: [
        { inscripcion_id: 20, cedula: '111', nombre: 'Ana' },
        { inscripcion_id: 21, cedula: '222', nombre: 'Beto' },
      ],
      calificaciones: [{ inscripcion_id: 20, evaluacion_id: 201, calificacion_obtenida: 14 }],
      materia: materiaBase,
      corte: corteBase,
    });

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer);
    const sheetNotas = workbook.getWorksheet('Notas');
    const sheetMapa = workbook.getWorksheet('Mapa');

    assert.ok(sheetNotas);
    assert.ok(sheetMapa);
    assert.equal(sheetMapa.state, 'hidden');
    assert.match(String(sheetNotas.getRow(1).getCell(1).value), /ACTA DE NOTAS/);
    assert.match(String(sheetNotas.getRow(2).getCell(1).value), /Corte 1/);
    assert.equal(sheetNotas.getRow(4).getCell(1).value, 'cedula');
    assert.equal(sheetNotas.getRow(4).getCell(2).value, 'nombre');
    assert.equal(sheetNotas.getRow(4).getCell(3).value, 'Parcial');
    assert.equal(sheetNotas.getRow(4).getCell(4).value, 'Taller');
    assert.equal(sheetNotas.getRow(4).getCell(5).value, 'Nota del corte');
    assert.equal(sheetNotas.getRow(4).getCell(1).font.bold, true);
    assert.equal(sheetNotas.getRow(4).getCell(1).fill?.type, 'pattern');
    assert.ok(sheetNotas.getColumn(2).width >= 30);
    assert.equal(sheetNotas.getRow(5).getCell(1).value, '111');
    assert.equal(sheetNotas.getRow(5).getCell(3).value, 14);
    assert.equal(sheetNotas.getRow(5).getCell(5).value, 14);
    assert.equal(sheetMapa.getRow(2).getCell(1).value, 'C');
    assert.equal(sheetMapa.getRow(2).getCell(2).value, 201);
    assert.equal(sheetMapa.getRow(3).getCell(1).value, 'D');
    assert.equal(sheetMapa.getRow(3).getCell(2).value, 202);
    const { filas, errores } = await excelService.parsearNotasExcel(buffer);
    assert.deepEqual(errores, []);
    assert.equal(filas[0].cedula, '111');
    assert.equal(filas[0].notas[0].calificacion_obtenida, 14);
  });

  it('descarga la plantilla por HTTP', async () => {
    mockBaseNotas();
    mock.method(notasModel, 'listarInscripcionesPorMateria', async () => [
      { inscripcion_id: 20, estudiante_id: 10, cedula: '111', nombre: 'Ana', estado: 'activo' },
    ]);
    mock.method(notasModel, 'listarCalificacionesPorCorte', async () => []);

    const res = await request(app)
      .get('/api/materias/1/cortes/11/plantilla-notas')
      .set('Authorization', `Bearer ${profesorToken}`)
      .buffer(true)
      .parse((response, callback) => {
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => callback(null, Buffer.concat(chunks)));
      });

    assert.equal(res.status, 200);
    assert.match(res.headers['content-type'], /spreadsheetml/);
    assert.match(res.headers['content-disposition'], /plantilla-notas-corte-11\.xlsx/);

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(res.body);
    assert.equal(workbook.getWorksheet('Notas').getRow(4).getCell(3).value, 'Parcial');
    assert.equal(workbook.getWorksheet('Mapa').state, 'hidden');
  });

  it('importa notas válidas en transacción y llama al hook de riesgo', async () => {
    mockBaseNotas();
    const tx = mockTransaccion();
    mock.method(usuariosModel, 'buscarPorCedula', async () => ({
      id: 10,
      cedula: '111',
      nombre: 'Ana',
      rol: 'estudiante',
      estado: 'activo',
    }));
    mock.method(inscripcionesModel, 'buscarPorMateriaYEstudiante', async () => ({
      id: 20,
      materia_id: 1,
      estudiante_id: 10,
    }));
    const upsertMock = mock.method(notasModel, 'upsertCalificacion', async (datos) => ({
      id: 1,
      ...datos,
    }));
    const riesgoMock = mock.method(riesgoService, 'evaluarInscripciones', async () => ({
      tutoriasCreadas: 0,
      alertasCreadas: 0,
    }));

    const buffer = await crearWorkbookNotas({
      filas: [{ cedula: '111', nombre: 'Ana', notas: [15, 8] }],
    });

    const res = await request(app)
      .post('/api/materias/1/cortes/11/importar/notas')
      .set('Authorization', `Bearer ${profesorToken}`)
      .attach('archivo', buffer, 'notas.xlsx');

    assert.equal(res.status, 200);
    assert.equal(res.body.data.notasActualizadas, 2);
    assert.equal(res.body.data.preCargados, 0);
    assert.equal(upsertMock.mock.callCount(), 2);
    assert.deepEqual(upsertMock.mock.calls[0].arguments[0], {
      inscripcion_id: 20,
      evaluacion_id: 201,
      calificacion_obtenida: 15,
    });
    assert.deepEqual(upsertMock.mock.calls[1].arguments[0], {
      inscripcion_id: 20,
      evaluacion_id: 202,
      calificacion_obtenida: 8,
    });
    assert.deepEqual(tx.queries, ['BEGIN', 'COMMIT']);
    assert.equal(tx.isReleased(), true);
    assert.deepEqual(riesgoMock.mock.calls[0].arguments, [1, [20]]);
  });

  it('pre-carga estudiante pendiente si la cédula no existe y viene con nombre', async () => {
    mockBaseNotas();
    mockTransaccion();
    mock.method(usuariosModel, 'buscarPorCedula', async () => null);
    const crearUsuario = mock.method(usuariosModel, 'crear', async (datos) => ({
      id: 30,
      ...datos,
    }));
    mock.method(inscripcionesModel, 'buscarPorMateriaYEstudiante', async () => null);
    mock.method(inscripcionesModel, 'crear', async (datos) => ({ id: 40, ...datos }));
    const upsertMock = mock.method(notasModel, 'upsertCalificacion', async (datos) => ({
      id: 1,
      ...datos,
    }));
    mock.method(riesgoService, 'evaluarInscripciones', async () => ({
      tutoriasCreadas: 0,
      alertasCreadas: 0,
    }));

    const buffer = await crearWorkbookNotas({
      filas: [{ cedula: '999', nombre: 'Nuevo Estudiante', notas: [12] }],
    });

    const res = await request(app)
      .post('/api/materias/1/cortes/11/importar/notas')
      .set('Authorization', `Bearer ${profesorToken}`)
      .attach('archivo', buffer, 'notas.xlsx');

    assert.equal(res.status, 200);
    assert.equal(res.body.data.preCargados, 1);
    assert.equal(crearUsuario.mock.callCount(), 1);
    assert.equal(crearUsuario.mock.calls[0].arguments[0].rol, 'estudiante');
    assert.equal(crearUsuario.mock.calls[0].arguments[0].estado, 'pendiente');
    assert.equal(upsertMock.mock.calls[0].arguments[0].inscripcion_id, 40);
  });

  it('rechaza notas fuera de rango por fila y no guarda nada', async () => {
    mockBaseNotas();
    const connectMock = mock.method(db, 'connect', async () => {
      throw new Error('no debería abrir transacción');
    });

    const buffer = await crearWorkbookNotas({
      filas: [
        { cedula: '111', nombre: 'Ana', notas: [15, 12] },
        { cedula: '222', nombre: 'Beto', notas: [25, 5] },
      ],
    });

    const res = await request(app)
      .post('/api/materias/1/cortes/11/importar/notas')
      .set('Authorization', `Bearer ${profesorToken}`)
      .attach('archivo', buffer, 'notas.xlsx');

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'IMPORTACION_INVALIDA');
    assert.ok(Array.isArray(res.body.error.details));
    assert.ok(
      res.body.error.details.some(
        (detalle) =>
          detalle.hoja === 'Notas' &&
          detalle.fila === 5 &&
          detalle.columna === 'Taller' &&
          detalle.mensaje.includes('entre 0 y 10'),
      ),
    );
    assert.equal(connectMock.mock.callCount(), 0);
  });

  it('ignora celdas vacías sin borrar notas existentes', async () => {
    mockBaseNotas();
    mockTransaccion();
    mock.method(usuariosModel, 'buscarPorCedula', async () => ({
      id: 10,
      cedula: '111',
      nombre: 'Ana',
      rol: 'estudiante',
      estado: 'activo',
    }));
    mock.method(inscripcionesModel, 'buscarPorMateriaYEstudiante', async () => ({
      id: 20,
      materia_id: 1,
      estudiante_id: 10,
    }));
    const upsertMock = mock.method(notasModel, 'upsertCalificacion', async (datos) => ({
      id: 1,
      ...datos,
    }));
    mock.method(riesgoService, 'evaluarInscripciones', async () => ({
      tutoriasCreadas: 0,
      alertasCreadas: 0,
    }));

    const buffer = await crearWorkbookNotas({
      filas: [{ cedula: '111', nombre: 'Ana', notas: [null, 9] }],
    });

    const res = await request(app)
      .post('/api/materias/1/cortes/11/importar/notas')
      .set('Authorization', `Bearer ${profesorToken}`)
      .attach('archivo', buffer, 'notas.xlsx');

    assert.equal(res.status, 200);
    assert.equal(res.body.data.notasActualizadas, 1);
    assert.equal(upsertMock.mock.callCount(), 1);
    assert.equal(upsertMock.mock.calls[0].arguments[0].evaluacion_id, 202);
  });

  it('descarga las notas del corte en PDF con cabecera y contenido', async () => {
    mockBaseNotas();
    mock.method(notasModel, 'listarInscripcionesPorMateria', async () => [
      { inscripcion_id: 20, estudiante_id: 10, cedula: '111', nombre: 'Ana Pérez', estado: 'activo' },
      { inscripcion_id: 21, estudiante_id: 11, cedula: '222', nombre: 'Beto Ruiz', estado: 'activo' },
    ]);
    mock.method(notasModel, 'listarCalificacionesPorCorte', async () => [
      { inscripcion_id: 20, evaluacion_id: 201, calificacion_obtenida: 15 },
      { inscripcion_id: 20, evaluacion_id: 202, calificacion_obtenida: 8 },
    ]);

    const res = await request(app)
      .get('/api/materias/1/cortes/11/notas.pdf')
      .set('Authorization', `Bearer ${profesorToken}`)
      .buffer(true)
      .parse((response, callback) => {
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => callback(null, Buffer.concat(chunks)));
      });

    assert.equal(res.status, 200);
    assert.match(res.headers['content-type'], /application\/pdf/);
    assert.match(res.headers['content-disposition'], /notas-MAT101-corte-1\.pdf/);
    assert.equal(res.body.subarray(0, 5).toString('latin1'), '%PDF-');
    const texto = res.body.toString('latin1');
    assert.match(texto, /ACTA DE NOTAS/);
    assert.match(texto, /Ana P/);
  });

  it('rechaza archivo no .xlsx', async () => {
    const res = await request(app)
      .post('/api/materias/1/cortes/11/importar/notas')
      .set('Authorization', `Bearer ${profesorToken}`)
      .attach('archivo', Buffer.from('hola'), 'notas.txt');

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'ARCHIVO_INVALIDO');
  });
});
