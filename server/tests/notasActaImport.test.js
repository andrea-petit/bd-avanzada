import './helpers/testEnv.js';
import { describe, it, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { generarToken } from './helpers/authToken.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixturePath = path.join(__dirname, 'fixtures', 'acta-notas-provisional-prueba.xlsx');

const { default: app } = await import('../app.js');
const { default: db } = await import('../config/db.js');
const { default: materiasModel } = await import('../models/materias.model.js');
const { default: programacionModel } = await import('../models/programacion.model.js');
const { default: notasModel } = await import('../models/notas.model.js');
const { default: usuariosModel } = await import('../models/usuarios.model.js');
const { default: inscripcionesModel } = await import('../models/inscripciones.model.js');
const { default: riesgoService } = await import('../services/riesgo.service.js');

const profesorToken = generarToken({ id: 2, rol: 'profesor', cedula: '2000' });
const estudianteToken = generarToken({ id: 3, rol: 'estudiante', cedula: '3000' });

const materiaBase = {
  id: 1,
  codigo: 'MAT101',
  nombre: 'DISENO DE SISTEMAS',
  periodo: '2-2025',
  profesor_id: 2,
  escala_maxima: 20,
  nota_aprobatoria: 10,
  porcentaje_min_asistencia: 75,
  max_ausencias: 4,
};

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

function mockUsuariosEInscripciones() {
  mock.method(usuariosModel, 'buscarPorCedulaNormalizada', async () => null);
  let usuarioId = 100;
  const crearUsuario = mock.method(usuariosModel, 'crear', async (datos) => ({
    id: usuarioId++,
    ...datos,
  }));
  let inscripcionId = 200;
  mock.method(inscripcionesModel, 'buscarPorMateriaYEstudiante', async () => null);
  const crearInscripcion = mock.method(inscripcionesModel, 'crear', async (datos) => ({
    id: inscripcionId++,
    ...datos,
  }));
  return { crearUsuario, crearInscripcion };
}

function mockRiesgo() {
  return mock.method(riesgoService, 'evaluarInscripciones', async () => ({
    tutoriasCreadas: 1,
    alertasCreadas: 1,
  }));
}

function mockUpsert() {
  return mock.method(notasModel, 'upsertCalificacion', async (datos) => ({
    id: 1,
    ...datos,
  }));
}

describe('Importación de notas desde acta provisional (4 cortes)', () => {
  afterEach(() => {
    mock.restoreAll();
  });

  it('crea cortes y evaluaciones si la materia no tiene programación e importa los 4 cortes', async () => {
    mock.method(materiasModel, 'buscarPorId', async () => materiaBase);
    const tx = mockTransaccion();
    mock.method(programacionModel, 'buscarCortesPorMateria', async () => []);
    mock.method(programacionModel, 'buscarEvaluacionesPorMateria', async () => []);
    let corteId = 11;
    const crearCorte = mock.method(programacionModel, 'crearCorte', async (datos) => ({
      id: corteId++,
      ...datos,
    }));
    let evaluacionId = 500;
    const crearEvaluacion = mock.method(programacionModel, 'crearEvaluacion', async (datos) => ({
      id: evaluacionId++,
      ...datos,
    }));
    const { crearUsuario, crearInscripcion } = mockUsuariosEInscripciones();
    const upsert = mockUpsert();
    const riesgo = mockRiesgo();

    const res = await request(app)
      .post('/api/materias/1/importar/notas-acta')
      .set('Authorization', `Bearer ${profesorToken}`)
      .attach('archivo', fs.readFileSync(fixturePath), 'acta.xlsx');

    assert.equal(res.status, 200);
    assert.equal(res.body.data.notasImportadas, 24);
    assert.equal(res.body.data.estudiantesNuevos, 3);
    assert.equal(res.body.data.inscripcionesCreadas, 3);
    assert.deepEqual(res.body.data.errores, []);
    assert.equal(crearCorte.mock.callCount(), 4);
    assert.equal(crearEvaluacion.mock.callCount(), 9);
    assert.equal(crearUsuario.mock.callCount(), 3);
    assert.equal(crearInscripcion.mock.callCount(), 3);
    assert.equal(upsert.mock.callCount(), 24);
    assert.deepEqual(
      res.body.data.porCorte.map((corte) => corte.notasImportadas),
      [8, 5, 5, 6],
    );
    assert.deepEqual(tx.queries, ['BEGIN', 'COMMIT']);
    assert.equal(tx.isReleased(), true);
    assert.deepEqual(riesgo.mock.calls[0].arguments, [1, [200, 201, 202]]);
  });

  it('reutiliza cortes y evaluaciones existentes si coinciden título y ponderación', async () => {
    mock.method(materiasModel, 'buscarPorId', async () => materiaBase);
    mockTransaccion();
    mock.method(programacionModel, 'buscarCortesPorMateria', async () => [
      { id: 11, numero_corte: 1, ponderacion_corte: 25 },
      { id: 12, numero_corte: 2, ponderacion_corte: 25 },
      { id: 13, numero_corte: 3, ponderacion_corte: 25 },
      { id: 14, numero_corte: 4, ponderacion_corte: 25 },
    ]);
    mock.method(programacionModel, 'buscarEvaluacionesPorMateria', async () => [
      { id: 501, corte_id: 11, titulo: 'ICD', ponderacion: 20, nota_maxima: 20 },
      { id: 502, corte_id: 11, titulo: 'T', ponderacion: 20, nota_maxima: 20 },
      { id: 503, corte_id: 11, titulo: 'EE', ponderacion: 60, nota_maxima: 20 },
      { id: 504, corte_id: 12, titulo: 'EP', ponderacion: 60, nota_maxima: 20 },
      { id: 505, corte_id: 12, titulo: 'INF', ponderacion: 40, nota_maxima: 20 },
      { id: 506, corte_id: 13, titulo: 'EE', ponderacion: 60, nota_maxima: 20 },
      { id: 507, corte_id: 13, titulo: 'INF', ponderacion: 40, nota_maxima: 20 },
      { id: 508, corte_id: 14, titulo: 'PTO', ponderacion: 60, nota_maxima: 20 },
      { id: 509, corte_id: 14, titulo: 'DFSA', ponderacion: 40, nota_maxima: 20 },
    ]);
    const crearCorte = mock.method(programacionModel, 'crearCorte', async () => {
      throw new Error('no debería crear cortes');
    });
    const crearEvaluacion = mock.method(programacionModel, 'crearEvaluacion', async () => {
      throw new Error('no debería crear evaluaciones');
    });
    mockUsuariosEInscripciones();
    const upsert = mockUpsert();
    mockRiesgo();

    const res = await request(app)
      .post('/api/materias/1/importar/notas-acta')
      .set('Authorization', `Bearer ${profesorToken}`)
      .attach('archivo', fs.readFileSync(fixturePath), 'acta.xlsx');

    assert.equal(res.status, 200);
    assert.equal(res.body.data.notasImportadas, 24);
    assert.equal(crearCorte.mock.callCount(), 0);
    assert.equal(crearEvaluacion.mock.callCount(), 0);
    assert.equal(upsert.mock.callCount(), 24);
    assert.equal(upsert.mock.calls[0].arguments[0].evaluacion_id, 501);
  });

  it('rechaza sin sobrescribir si una evaluación existente no coincide con el acta', async () => {
    mock.method(materiasModel, 'buscarPorId', async () => materiaBase);
    const tx = mockTransaccion();
    mock.method(programacionModel, 'buscarCortesPorMateria', async () => [
      { id: 11, numero_corte: 1, ponderacion_corte: 25 },
      { id: 12, numero_corte: 2, ponderacion_corte: 25 },
      { id: 13, numero_corte: 3, ponderacion_corte: 25 },
      { id: 14, numero_corte: 4, ponderacion_corte: 25 },
    ]);
    mock.method(programacionModel, 'buscarEvaluacionesPorMateria', async () => [
      { id: 501, corte_id: 11, titulo: 'ICD', ponderacion: 30, nota_maxima: 20 },
      { id: 502, corte_id: 11, titulo: 'T', ponderacion: 30, nota_maxima: 20 },
      { id: 503, corte_id: 11, titulo: 'EE', ponderacion: 40, nota_maxima: 20 },
      { id: 504, corte_id: 12, titulo: 'EP', ponderacion: 60, nota_maxima: 20 },
      { id: 505, corte_id: 12, titulo: 'INF', ponderacion: 40, nota_maxima: 20 },
      { id: 506, corte_id: 13, titulo: 'EE', ponderacion: 60, nota_maxima: 20 },
      { id: 507, corte_id: 13, titulo: 'INF', ponderacion: 40, nota_maxima: 20 },
      { id: 508, corte_id: 14, titulo: 'PTO', ponderacion: 60, nota_maxima: 20 },
      { id: 509, corte_id: 14, titulo: 'DFSA', ponderacion: 40, nota_maxima: 20 },
    ]);
    const upsert = mock.method(notasModel, 'upsertCalificacion', async () => {
      throw new Error('no debería guardar notas');
    });

    const res = await request(app)
      .post('/api/materias/1/importar/notas-acta')
      .set('Authorization', `Bearer ${profesorToken}`)
      .attach('archivo', fs.readFileSync(fixturePath), 'acta.xlsx');

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'IMPORTACION_INVALIDA');
    assert.ok(
      res.body.error.details.some((detalle) => /no coincide|ponderación/i.test(detalle.mensaje)),
    );
    assert.equal(upsert.mock.callCount(), 0);
    assert.deepEqual(tx.queries, ['BEGIN', 'ROLLBACK']);
    assert.equal(tx.isReleased(), true);
  });

  it('hace rollback si un usuario existente con la cédula no es estudiante', async () => {
    mock.method(materiasModel, 'buscarPorId', async () => materiaBase);
    const tx = mockTransaccion();
    mock.method(programacionModel, 'buscarCortesPorMateria', async () => []);
    mock.method(programacionModel, 'buscarEvaluacionesPorMateria', async () => []);
    let corteId = 11;
    mock.method(programacionModel, 'crearCorte', async (datos) => ({ id: corteId++, ...datos }));
    let evaluacionId = 500;
    mock.method(programacionModel, 'crearEvaluacion', async (datos) => ({
      id: evaluacionId++,
      ...datos,
    }));
    mock.method(usuariosModel, 'buscarPorCedulaNormalizada', async (cedula) =>
      String(cedula).includes('30000001')
        ? { id: 1, cedula: 'V-30000001', nombre: 'Docente', rol: 'profesor', estado: 'activo' }
        : null,
    );
    const crearUsuario = mock.method(usuariosModel, 'crear', async () => {
      throw new Error('no debería crear usuarios');
    });
    const upsert = mock.method(notasModel, 'upsertCalificacion', async () => {
      throw new Error('no debería guardar notas');
    });

    const res = await request(app)
      .post('/api/materias/1/importar/notas-acta')
      .set('Authorization', `Bearer ${profesorToken}`)
      .attach('archivo', fs.readFileSync(fixturePath), 'acta.xlsx');

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'IMPORTACION_INVALIDA');
    assert.equal(crearUsuario.mock.callCount(), 0);
    assert.equal(upsert.mock.callCount(), 0);
    assert.deepEqual(tx.queries, ['BEGIN', 'ROLLBACK']);
  });

  it('valida archivo, permisos y extensión', async () => {
    mock.method(materiasModel, 'buscarPorId', async () => materiaBase);

    const resInvalido = await request(app)
      .post('/api/materias/1/importar/notas-acta')
      .set('Authorization', `Bearer ${profesorToken}`)
      .attach('archivo', Buffer.from('no es xlsx'), 'acta.xlsx');
    assert.equal(resInvalido.status, 400);
    assert.equal(resInvalido.body.error.code, 'ARCHIVO_INVALIDO');

    const resExtension = await request(app)
      .post('/api/materias/1/importar/notas-acta')
      .set('Authorization', `Bearer ${profesorToken}`)
      .attach('archivo', fs.readFileSync(fixturePath), 'acta.pdf');
    assert.equal(resExtension.status, 400);
    assert.equal(resExtension.body.error.code, 'ARCHIVO_INVALIDO');

    const resEstudiante = await request(app)
      .post('/api/materias/1/importar/notas-acta')
      .set('Authorization', `Bearer ${estudianteToken}`)
      .attach('archivo', fs.readFileSync(fixturePath), 'acta.xlsx');
    assert.equal(resEstudiante.status, 403);

    mock.method(materiasModel, 'buscarPorId', async () => ({
      ...materiaBase,
      profesor_id: 99,
    }));
    const resAjeno = await request(app)
      .post('/api/materias/1/importar/notas-acta')
      .set('Authorization', `Bearer ${profesorToken}`)
      .attach('archivo', fs.readFileSync(fixturePath), 'acta.xlsx');
    assert.equal(resAjeno.status, 403);
  });
});
