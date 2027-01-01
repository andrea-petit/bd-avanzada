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
const { default: programacionModel } = await import('../models/programacion.model.js');
const { default: asistenciasModel } = await import('../models/asistencias.model.js');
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

const cortesBase = [
  {
    id: 11,
    materia_id: 1,
    numero_corte: 1,
    nombre_corte: 'Corte 1',
    ponderacion_corte: 25,
  },
  {
    id: 12,
    materia_id: 1,
    numero_corte: 2,
    nombre_corte: 'Corte 2',
    ponderacion_corte: 25,
  },
];

async function crearWorkbookAsistencia(filas) {
  const base = await excelService.generarPlantillaAsistencia();
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(base);
  const sheet = workbook.getWorksheet('Asistencia');
  filas.forEach((fila, indice) => {
    const row = sheet.getRow(indice + 2);
    row.getCell(1).value = fila.cedula;
    row.getCell(2).value = fila.nombre ?? '';
    row.getCell(3).value = fila.fecha;
    row.getCell(4).value = fila.estado;
    row.getCell(5).value = fila.numero_corte ?? '';
    row.getCell(6).value = fila.alerta_manual_asistencia ?? '';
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

function mockBase() {
  mock.method(materiasModel, 'buscarPorId', async () => materiaBase);
  mock.method(notasModel, 'listarInscripcionesPorMateria', async () => [
    { inscripcion_id: 20, estudiante_id: 10, cedula: '111', nombre: 'Ana', estado: 'activo' },
  ]);
  mock.method(programacionModel, 'buscarCortesPorMateria', async () => cortesBase);
}

describe('Asistencia', () => {
  afterEach(() => {
    mock.restoreAll();
  });

  it('hace upsert por (inscripcion_id, fecha) y conserva una sola asistencia por día', async () => {
    mockBase();
    const tx = mockTransaccion();
    const guardadas = new Map();
    const upsertMock = mock.method(asistenciasModel, 'upsertAsistencia', async (datos) => {
      const clave = `${datos.inscripcion_id}:${datos.fecha}`;
      guardadas.set(clave, datos);
      return { id: 1, ...datos };
    });
    const riesgoMock = mock.method(riesgoService, 'evaluarInscripciones', async () => ({
      tutoriasCreadas: 0,
      alertasCreadas: 0,
    }));

    const primera = await request(app)
      .put('/api/materias/1/asistencias')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send({
        items: [
          { inscripcion_id: 20, fecha: '2026-03-10', estado: 'presente', corte_id: 11 },
        ],
      });
    assert.equal(primera.status, 200);

    const segunda = await request(app)
      .put('/api/materias/1/asistencias')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send({
        items: [
          {
            inscripcion_id: 20,
            fecha: '2026-03-10',
            estado: 'ausente',
            corte_id: 11,
            alerta_manual_asistencia: true,
          },
        ],
      });

    assert.equal(segunda.status, 200);
    assert.equal(upsertMock.mock.callCount(), 2);
    assert.equal(guardadas.size, 1);
    const final = guardadas.get('20:2026-03-10');
    assert.equal(final.estado, 'ausente');
    assert.equal(final.alerta_manual_asistencia, true);
    assert.equal(final.corte_id, 11);
    assert.deepEqual(tx.queries, ['BEGIN', 'COMMIT', 'BEGIN', 'COMMIT']);
    assert.equal(tx.isReleased(), true);
    assert.equal(riesgoMock.mock.callCount(), 1);
    assert.deepEqual(riesgoMock.mock.calls[0].arguments, [1, [20]]);
  });

  it('solo recalcula riesgo de quienes tienen falta: el resto queda presente por defecto', async () => {
    mock.method(materiasModel, 'buscarPorId', async () => materiaBase);
    mock.method(notasModel, 'listarInscripcionesPorMateria', async () => [
      { inscripcion_id: 20, estudiante_id: 10, cedula: '111', nombre: 'Ana', estado: 'activo' },
      { inscripcion_id: 21, estudiante_id: 11, cedula: '222', nombre: 'Luis', estado: 'activo' },
    ]);
    mock.method(programacionModel, 'buscarCortesPorMateria', async () => cortesBase);
    mockTransaccion();
    const upsertMock = mock.method(asistenciasModel, 'upsertAsistencia', async (datos) => ({
      id: datos.inscripcion_id,
      ...datos,
    }));
    const riesgoMock = mock.method(riesgoService, 'evaluarInscripciones', async () => ({
      tutoriasCreadas: 1,
      alertasCreadas: 1,
    }));

    const res = await request(app)
      .put('/api/materias/1/asistencias')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send({
        items: [
          {
            inscripcion_id: 20,
            fecha: '2026-03-10',
            estado: 'ausente',
            corte_id: 11,
            alerta_manual_asistencia: false,
          },
          {
            inscripcion_id: 21,
            fecha: '2026-03-10',
            estado: 'presente',
            corte_id: 11,
            alerta_manual_asistencia: false,
          },
        ],
      });

    assert.equal(res.status, 200);
    assert.equal(upsertMock.mock.callCount(), 2);
    assert.deepEqual(riesgoMock.mock.calls[0].arguments, [1, [20]]);
    assert.equal(res.body.data.riesgo.alertasCreadas, 1);
  });

  it('si todos quedan presentes no recalcula riesgo ni genera alertas', async () => {
    mockBase();
    mockTransaccion();
    mock.method(asistenciasModel, 'upsertAsistencia', async (datos) => ({
      id: 1,
      ...datos,
    }));
    const riesgoMock = mock.method(riesgoService, 'evaluarInscripciones', async () => {
      throw new Error('no debería evaluar riesgo si todos están presentes');
    });

    const res = await request(app)
      .put('/api/materias/1/asistencias')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send({
        items: [
          {
            inscripcion_id: 20,
            fecha: '2026-03-10',
            estado: 'presente',
            corte_id: 11,
            alerta_manual_asistencia: false,
          },
        ],
      });

    assert.equal(res.status, 200);
    assert.equal(riesgoMock.mock.callCount(), 0);
    assert.deepEqual(res.body.data.riesgo, { tutoriasCreadas: 0, alertasCreadas: 0 });
  });

  it('rechaza estado inválido con 400 y detalle', async () => {
    const res = await request(app)
      .put('/api/materias/1/asistencias')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send({
        items: [{ inscripcion_id: 20, fecha: '2026-03-10', estado: 'tarde' }],
      });

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDACION');
    assert.ok(res.body.error.details.some((d) => d.path === 'items.0.estado'));
  });

  it('rechaza fecha con formato inválido o inexistente', async () => {
    const formato = await request(app)
      .put('/api/materias/1/asistencias')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send({
        items: [{ inscripcion_id: 20, fecha: '10/03/2026', estado: 'presente' }],
      });
    assert.equal(formato.status, 400);

    const inexistente = await request(app)
      .put('/api/materias/1/asistencias')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send({
        items: [{ inscripcion_id: 20, fecha: '2026-02-30', estado: 'presente' }],
      });
    assert.equal(inexistente.status, 400);
    assert.equal(inexistente.body.error.code, 'VALIDACION');
  });

  it('rechaza corte que no pertenece a la materia', async () => {
    mockBase();
    mockTransaccion();

    const res = await request(app)
      .put('/api/materias/1/asistencias')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send({
        items: [{ inscripcion_id: 20, fecha: '2026-03-10', estado: 'presente', corte_id: 99 }],
      });

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDACION');
    assert.ok(res.body.error.details.some((d) => d.path === 'items[0].corte_id'));
  });

  it('rechaza inscripción que no pertenece a la materia', async () => {
    mockBase();
    mockTransaccion();

    const res = await request(app)
      .put('/api/materias/1/asistencias')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send({
        items: [{ inscripcion_id: 999, fecha: '2026-03-10', estado: 'presente' }],
      });

    assert.equal(res.status, 400);
    assert.ok(res.body.error.details.some((d) => d.path === 'items[0].inscripcion_id'));
  });

  it('un profesor ajeno recibe 403', async () => {
    mock.method(materiasModel, 'buscarPorId', async () => ({
      ...materiaBase,
      profesor_id: 99,
    }));

    const resGet = await request(app)
      .get('/api/materias/1/asistencias')
      .set('Authorization', `Bearer ${profesorToken}`);
    const resPut = await request(app)
      .put('/api/materias/1/asistencias')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send({
        items: [{ inscripcion_id: 20, fecha: '2026-03-10', estado: 'presente' }],
      });

    assert.equal(resGet.status, 403);
    assert.equal(resPut.status, 403);
  });

  it('lista asistencias filtrando por fecha, inscripción y corte', async () => {
    mockBase();
    const listarMock = mock.method(asistenciasModel, 'listarPorMateria', async () => [
      {
        id: 1,
        inscripcion_id: 20,
        corte_id: 11,
        fecha: '2026-03-10',
        estado: 'ausente',
        alerta_manual_asistencia: false,
        cedula: '111',
        nombre: 'Ana',
        numero_corte: 1,
      },
    ]);

    const res = await request(app)
      .get('/api/materias/1/asistencias?fecha=2026-03-10&inscripcion_id=20&corte_id=11')
      .set('Authorization', `Bearer ${profesorToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.length, 1);
    assert.equal(res.body.data[0].estado, 'ausente');
    assert.equal(listarMock.mock.callCount(), 1);
    assert.equal(listarMock.mock.calls[0].arguments[0], 1);
    assert.deepEqual(listarMock.mock.calls[0].arguments[1], {
      fecha: '2026-03-10',
      inscripcion_id: 20,
      corte_id: 11,
    });
  });

  it('descarga la plantilla de asistencia en xlsx', async () => {
    mock.method(materiasModel, 'buscarPorId', async () => materiaBase);

    const res = await request(app)
      .get('/api/materias/1/plantilla-asistencia')
      .set('Authorization', `Bearer ${profesorToken}`)
      .buffer(true)
      .parse((response, callback) => {
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => callback(null, Buffer.concat(chunks)));
      });

    assert.equal(res.status, 200);
    assert.match(res.headers['content-type'], /spreadsheetml/);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(res.body);
    const sheet = workbook.getWorksheet('Asistencia');
    assert.ok(sheet);
    assert.equal(sheet.getRow(1).getCell(1).value, 'cedula');
    assert.equal(sheet.getRow(1).getCell(3).value, 'fecha');
    assert.equal(sheet.getRow(1).getCell(4).value, 'estado');
    assert.equal(sheet.getRow(1).getCell(5).value, 'numero_corte');
    assert.equal(sheet.getRow(1).getCell(6).value, 'alerta_manual_asistencia');
  });

  it('importa asistencias con numero_corte y alerta manual en transacción', async () => {
    mockBase();
    const tx = mockTransaccion();
    mock.method(usuariosModel, 'buscarPorCedulaNormalizada', async () => ({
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
    const upsertMock = mock.method(asistenciasModel, 'upsertAsistencia', async (datos) => ({
      id: 1,
      ...datos,
    }));
    const riesgoMock = mock.method(riesgoService, 'evaluarInscripciones', async () => ({
      tutoriasCreadas: 0,
      alertasCreadas: 0,
    }));

    const buffer = await crearWorkbookAsistencia([
      {
        cedula: '111',
        nombre: 'Ana',
        fecha: '2026-03-10',
        estado: 'ausente',
        numero_corte: 2,
        alerta_manual_asistencia: 'SI',
      },
    ]);

    const res = await request(app)
      .post('/api/materias/1/importar/asistencia')
      .set('Authorization', `Bearer ${profesorToken}`)
      .attach('archivo', buffer, 'asistencia.xlsx');

    assert.equal(res.status, 200);
    assert.equal(res.body.data.asistenciasActualizadas, 1);
    assert.equal(res.body.data.preCargados, 0);
    assert.equal(upsertMock.mock.callCount(), 1);
    assert.deepEqual(upsertMock.mock.calls[0].arguments[0], {
      inscripcion_id: 20,
      corte_id: 12,
      fecha: '2026-03-10',
      estado: 'ausente',
      alerta_manual_asistencia: true,
    });
    assert.deepEqual(tx.queries, ['BEGIN', 'COMMIT']);
    assert.equal(tx.isReleased(), true);
    assert.deepEqual(riesgoMock.mock.calls[0].arguments, [1, [20]]);
  });

  it('pre-carga estudiante pendiente si la cédula no existe en Excel', async () => {
    mockBase();
    mockTransaccion();
    mock.method(usuariosModel, 'buscarPorCedulaNormalizada', async () => null);
    const crearUsuario = mock.method(usuariosModel, 'crear', async (datos) => ({
      id: 30,
      ...datos,
    }));
    mock.method(inscripcionesModel, 'buscarPorMateriaYEstudiante', async () => null);
    mock.method(inscripcionesModel, 'crear', async (datos) => ({ id: 40, ...datos }));
    const upsertMock = mock.method(asistenciasModel, 'upsertAsistencia', async (datos) => ({
      id: 1,
      ...datos,
    }));
    mock.method(riesgoService, 'evaluarInscripciones', async () => ({
      tutoriasCreadas: 0,
      alertasCreadas: 0,
    }));

    const buffer = await crearWorkbookAsistencia([
      {
        cedula: '999',
        nombre: 'Nuevo Estudiante',
        fecha: '2026-03-11',
        estado: 'presente',
        numero_corte: 1,
        alerta_manual_asistencia: 'NO',
      },
    ]);

    const res = await request(app)
      .post('/api/materias/1/importar/asistencia')
      .set('Authorization', `Bearer ${profesorToken}`)
      .attach('archivo', buffer, 'asistencia.xlsx');

    assert.equal(res.status, 200);
    assert.equal(res.body.data.preCargados, 1);
    assert.equal(crearUsuario.mock.callCount(), 1);
    assert.equal(crearUsuario.mock.calls[0].arguments[0].rol, 'estudiante');
    assert.equal(crearUsuario.mock.calls[0].arguments[0].estado, 'pendiente');
    assert.equal(upsertMock.mock.calls[0].arguments[0].inscripcion_id, 40);
    assert.equal(upsertMock.mock.calls[0].arguments[0].alerta_manual_asistencia, false);
  });

  it('limpia el prefijo V- de la cédula al importar asistencias', async () => {
    mockBase();
    mockTransaccion();
    const buscarNormalizada = mock.method(
      usuariosModel,
      'buscarPorCedulaNormalizada',
      async () => ({
        id: 10,
        cedula: 'V-27096063',
        nombre: 'Ana',
        rol: 'estudiante',
        estado: 'activo',
      }),
    );
    mock.method(inscripcionesModel, 'buscarPorMateriaYEstudiante', async () => ({
      id: 20,
      materia_id: 1,
      estudiante_id: 10,
    }));
    mock.method(asistenciasModel, 'upsertAsistencia', async (datos) => ({ id: 1, ...datos }));
    mock.method(riesgoService, 'evaluarInscripciones', async () => ({
      tutoriasCreadas: 0,
      alertasCreadas: 0,
    }));

    const buffer = await crearWorkbookAsistencia([
      {
        cedula: 'V-27.096.063',
        nombre: 'Ana',
        fecha: '2026-03-10',
        estado: 'presente',
        numero_corte: 1,
        alerta_manual_asistencia: 'NO',
      },
    ]);

    const res = await request(app)
      .post('/api/materias/1/importar/asistencia')
      .set('Authorization', `Bearer ${profesorToken}`)
      .attach('archivo', buffer, 'asistencia.xlsx');

    assert.equal(res.status, 200);
    assert.equal(res.body.data.preCargados, 0);
    assert.deepEqual(buscarNormalizada.mock.calls[0].arguments.slice(0, 1), ['27096063']);
  });

  it('guarda la cédula sin prefijo V- al pre-cargar un estudiante nuevo', async () => {
    mockBase();
    mockTransaccion();
    mock.method(usuariosModel, 'buscarPorCedulaNormalizada', async () => null);
    const crearUsuario = mock.method(usuariosModel, 'crear', async (datos) => ({
      id: 30,
      ...datos,
    }));
    mock.method(inscripcionesModel, 'buscarPorMateriaYEstudiante', async () => null);
    mock.method(inscripcionesModel, 'crear', async (datos) => ({ id: 40, ...datos }));
    mock.method(asistenciasModel, 'upsertAsistencia', async (datos) => ({ id: 1, ...datos }));
    mock.method(riesgoService, 'evaluarInscripciones', async () => ({
      tutoriasCreadas: 0,
      alertasCreadas: 0,
    }));

    const buffer = await crearWorkbookAsistencia([
      {
        cedula: 'V-30111222',
        nombre: 'Nuevo Estudiante',
        fecha: '2026-03-11',
        estado: 'presente',
        numero_corte: 1,
        alerta_manual_asistencia: 'NO',
      },
    ]);

    const res = await request(app)
      .post('/api/materias/1/importar/asistencia')
      .set('Authorization', `Bearer ${profesorToken}`)
      .attach('archivo', buffer, 'asistencia.xlsx');

    assert.equal(res.status, 200);
    assert.equal(crearUsuario.mock.callCount(), 1);
    assert.equal(crearUsuario.mock.calls[0].arguments[0].cedula, '30111222');
  });

  it('rechaza estado o fecha inválidos en Excel por fila y no guarda nada', async () => {
    mockBase();
    const connectMock = mock.method(db, 'connect', async () => {
      throw new Error('no debería abrir transacción');
    });

    const buffer = await crearWorkbookAsistencia([
      { cedula: '111', nombre: 'Ana', fecha: '2026-03-10', estado: 'tarde' },
      { cedula: '111', nombre: 'Ana', fecha: '2026-13-40', estado: 'presente' },
    ]);

    const res = await request(app)
      .post('/api/materias/1/importar/asistencia')
      .set('Authorization', `Bearer ${profesorToken}`)
      .attach('archivo', buffer, 'asistencia.xlsx');

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'IMPORTACION_INVALIDA');
    assert.ok(
      res.body.error.details.some(
        (d) => d.hoja === 'Asistencia' && d.fila === 2 && d.columna === 'estado',
      ),
    );
    assert.ok(
      res.body.error.details.some(
        (d) => d.hoja === 'Asistencia' && d.fila === 3 && d.columna === 'fecha',
      ),
    );
    assert.equal(connectMock.mock.callCount(), 0);
  });

  it('rechaza numero_corte inexistente en la materia', async () => {
    mockBase();
    const connectMock = mock.method(db, 'connect', async () => {
      throw new Error('no debería abrir transacción');
    });

    const buffer = await crearWorkbookAsistencia([
      {
        cedula: '111',
        nombre: 'Ana',
        fecha: '2026-03-10',
        estado: 'presente',
        numero_corte: 3,
      },
    ]);

    const res = await request(app)
      .post('/api/materias/1/importar/asistencia')
      .set('Authorization', `Bearer ${profesorToken}`)
      .attach('archivo', buffer, 'asistencia.xlsx');

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'IMPORTACION_INVALIDA');
    assert.ok(
      res.body.error.details.some(
        (d) => d.hoja === 'Asistencia' && d.columna === 'numero_corte',
      ),
    );
    assert.equal(connectMock.mock.callCount(), 0);
  });

  it('rechaza archivo con extensión distinta de .xlsx', async () => {
    const res = await request(app)
      .post('/api/materias/1/importar/asistencia')
      .set('Authorization', `Bearer ${profesorToken}`)
      .attach('archivo', Buffer.from('hola'), 'asistencia.csv');

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'ARCHIVO_INVALIDO');
  });
});
