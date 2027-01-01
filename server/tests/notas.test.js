import './helpers/testEnv.js';
import { describe, it, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { generarToken } from './helpers/authToken.js';

const { default: app } = await import('../app.js');
const { default: db } = await import('../config/db.js');
const { default: materiasModel } = await import('../models/materias.model.js');
const { default: notasModel } = await import('../models/notas.model.js');
const { default: programacionModel } = await import('../models/programacion.model.js');
const { default: inscripcionesModel } = await import('../models/inscripciones.model.js');
const { default: riesgoService } = await import('../services/riesgo.service.js');

const profesorToken = generarToken({ id: 2, rol: 'profesor', cedula: '2000' });
const estudianteToken = generarToken({ id: 3, rol: 'estudiante', cedula: '3000' });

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

function mockGuardarNotas() {
  mock.method(materiasModel, 'buscarPorId', async () => materiaBase);
  const tx = mockTransaccion();
  mock.method(notasModel, 'buscarCortePorMateria', async () => corteBase);
  mock.method(notasModel, 'buscarEvaluacionesPorCorte', async () => [
    { id: 201, corte_id: 11, titulo: 'Parcial', ponderacion: 100, nota_maxima: 20 },
  ]);
  mock.method(notasModel, 'listarInscripcionesPorMateria', async () => [
    { inscripcion_id: 20, estudiante_id: 10, cedula: '999', nombre: 'Luis', estado: 'activo' },
  ]);
  return tx;
}

describe('Notas por corte', () => {
  afterEach(() => {
    mock.restoreAll();
  });

  it('rechaza calificación fuera de rango con 400 y detalle', async () => {
    const tx = mockGuardarNotas();
    const upsertMock = mock.method(notasModel, 'upsertCalificacion', async () => {
      throw new Error('no debería guardar');
    });

    const res = await request(app)
      .put('/api/materias/1/cortes/11/notas')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send({ items: [{ inscripcion_id: 20, evaluacion_id: 201, calificacion_obtenida: 25 }] });

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDACION');
    assert.ok(
      res.body.error.details.some((d) => d.path === 'items[0].calificacion_obtenida'),
    );
    assert.equal(upsertMock.mock.callCount(), 0);
    assert.deepEqual(tx.queries, ['BEGIN', 'ROLLBACK']);
    assert.equal(tx.isReleased(), true);
  });

  it('rechaza evaluación que no pertenece al corte', async () => {
    mockGuardarNotas();

    const res = await request(app)
      .put('/api/materias/1/cortes/11/notas')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send({ items: [{ inscripcion_id: 20, evaluacion_id: 999, calificacion_obtenida: 15 }] });

    assert.equal(res.status, 400);
    assert.ok(res.body.error.details.some((d) => d.path === 'items[0].evaluacion_id'));
  });

  it('rechaza inscripción que no pertenece a la materia', async () => {
    mockGuardarNotas();

    const res = await request(app)
      .put('/api/materias/1/cortes/11/notas')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send({ items: [{ inscripcion_id: 999, evaluacion_id: 201, calificacion_obtenida: 15 }] });

    assert.equal(res.status, 400);
    assert.ok(res.body.error.details.some((d) => d.path === 'items[0].inscripcion_id'));
  });

  it('hace upsert transaccional y llama al hook de riesgo', async () => {
    const tx = mockGuardarNotas();
    const upsertMock = mock.method(notasModel, 'upsertCalificacion', async (datos) => ({
      id: 1,
      ...datos,
    }));
    const riesgoMock = mock.method(riesgoService, 'evaluarInscripciones', async () => ({
      tutoriasCreadas: 0,
      alertasCreadas: 0,
    }));

    const res = await request(app)
      .put('/api/materias/1/cortes/11/notas')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send({ items: [{ inscripcion_id: 20, evaluacion_id: 201, calificacion_obtenida: 15 }] });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.actualizadas, 1);
    assert.equal(upsertMock.mock.callCount(), 1);
    assert.equal(upsertMock.mock.calls[0].arguments[0].calificacion_obtenida, 15);
    assert.deepEqual(tx.queries, ['BEGIN', 'COMMIT']);
    assert.equal(tx.isReleased(), true);
    assert.equal(riesgoMock.mock.callCount(), 1);
    assert.deepEqual(riesgoMock.mock.calls[0].arguments, [1, [20]]);
  });

  it('upsert actualiza una calificación existente (mismo par inscripción/evaluación)', async () => {
    mockGuardarNotas();
    const guardadas = new Map();
    mock.method(notasModel, 'upsertCalificacion', async (datos) => {
      const clave = `${datos.inscripcion_id}:${datos.evaluacion_id}`;
      guardadas.set(clave, datos.calificacion_obtenida);
      return { id: 1, ...datos };
    });

    const primera = await request(app)
      .put('/api/materias/1/cortes/11/notas')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send({ items: [{ inscripcion_id: 20, evaluacion_id: 201, calificacion_obtenida: 10 }] });
    assert.equal(primera.status, 200);

    const segunda = await request(app)
      .put('/api/materias/1/cortes/11/notas')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send({ items: [{ inscripcion_id: 20, evaluacion_id: 201, calificacion_obtenida: 18 }] });
    assert.equal(segunda.status, 200);
    assert.equal(guardadas.get('20:201'), 18);
  });

  it('permite borrar una calificación existente enviando null', async () => {
    const tx = mockGuardarNotas();
    const upsertMock = mock.method(notasModel, 'upsertCalificacion', async () => {
      throw new Error('no debería hacer upsert');
    });
    const eliminarMock = mock.method(notasModel, 'eliminarCalificacion', async () => 1);
    const riesgoMock = mock.method(riesgoService, 'evaluarInscripciones', async () => ({
      tutoriasCreadas: 0,
      alertasCreadas: 0,
    }));

    const res = await request(app)
      .put('/api/materias/1/cortes/11/notas')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send({ items: [{ inscripcion_id: 20, evaluacion_id: 201, calificacion_obtenida: null }] });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.actualizadas, 1);
    assert.equal(res.body.data.eliminadas, 1);
    assert.equal(upsertMock.mock.callCount(), 0);
    assert.equal(eliminarMock.mock.callCount(), 1);
    assert.deepEqual(eliminarMock.mock.calls[0].arguments[0], {
      inscripcion_id: 20,
      evaluacion_id: 201,
    });
    assert.deepEqual(tx.queries, ['BEGIN', 'COMMIT']);
    assert.equal(riesgoMock.mock.callCount(), 1);
  });

  it('devuelve 404 si el corte no pertenece a la materia', async () => {
    mock.method(materiasModel, 'buscarPorId', async () => materiaBase);
    mock.method(notasModel, 'buscarCortePorMateria', async () => null);

    const res = await request(app)
      .get('/api/materias/1/cortes/99/notas')
      .set('Authorization', `Bearer ${profesorToken}`);

    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, 'CORTE_NO_ENCONTRADO');
  });

  it('calcula correctamente la matriz de notas y la nota de corte', async () => {
    mock.method(materiasModel, 'buscarPorId', async () => materiaBase);
    mock.method(notasModel, 'buscarCortePorMateria', async () => corteBase);
    mock.method(notasModel, 'buscarEvaluacionesPorCorte', async () => [
      { id: 201, corte_id: 11, titulo: 'E1', ponderacion: 30, nota_maxima: 20 },
      { id: 202, corte_id: 11, titulo: 'E2', ponderacion: 30, nota_maxima: 20 },
      { id: 203, corte_id: 11, titulo: 'E3', ponderacion: 40, nota_maxima: 20 },
    ]);
    mock.method(notasModel, 'listarInscripcionesPorMateria', async () => [
      { inscripcion_id: 20, estudiante_id: 10, cedula: '111', nombre: 'Ana', estado: 'activo' },
      { inscripcion_id: 21, estudiante_id: 11, cedula: '222', nombre: 'Beto', estado: 'pendiente' },
    ]);
    mock.method(notasModel, 'listarCalificacionesPorCorte', async () => [
      { inscripcion_id: 20, evaluacion_id: 201, calificacion_obtenida: 15 },
      { inscripcion_id: 20, evaluacion_id: 202, calificacion_obtenida: 10 },
      { inscripcion_id: 20, evaluacion_id: 203, calificacion_obtenida: 18 },
    ]);

    const res = await request(app)
      .get('/api/materias/1/cortes/11/notas')
      .set('Authorization', `Bearer ${profesorToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.estudiantes.length, 2);
    const ana = res.body.data.estudiantes.find((e) => e.inscripcion_id === 20);
    const beto = res.body.data.estudiantes.find((e) => e.inscripcion_id === 21);
    assert.equal(ana.nota_corte, 14.7);
    assert.equal(ana.completa, true);
    assert.equal(beto.nota_corte, null);
    assert.equal(beto.completa, false);
  });

  it('un profesor ajeno recibe 403 en matriz y guardado', async () => {
    mock.method(materiasModel, 'buscarPorId', async () => ({
      ...materiaBase,
      profesor_id: 99,
    }));

    const resGet = await request(app)
      .get('/api/materias/1/cortes/11/notas')
      .set('Authorization', `Bearer ${profesorToken}`);
    const resPut = await request(app)
      .put('/api/materias/1/cortes/11/notas')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send({ items: [{ inscripcion_id: 20, evaluacion_id: 201, calificacion_obtenida: 10 }] });

    assert.equal(resGet.status, 403);
    assert.equal(resPut.status, 403);
  });

  it('el estudiante solo ve sus propias notas con desglose y nota final', async () => {
    mock.method(materiasModel, 'buscarPorId', async () => materiaBase);
    mock.method(inscripcionesModel, 'buscarPorMateriaYEstudiante', async (materiaId, estudianteId) => {
      assert.equal(materiaId, 1);
      assert.equal(estudianteId, 3);
      return { id: 20, materia_id: 1, estudiante_id: 3 };
    });
    mock.method(programacionModel, 'buscarCortesPorMateria', async () => [
      { id: 11, materia_id: 1, numero_corte: 1, nombre_corte: 'Corte 1', ponderacion_corte: 25 },
      { id: 12, materia_id: 1, numero_corte: 2, nombre_corte: 'Corte 2', ponderacion_corte: 25 },
    ]);
    mock.method(programacionModel, 'buscarEvaluacionesPorMateria', async () => [
      { id: 201, corte_id: 11, titulo: 'Parcial', ponderacion: 100, nota_maxima: 20 },
      { id: 202, corte_id: 12, titulo: 'Parcial 2', ponderacion: 100, nota_maxima: 20 },
    ]);
    mock.method(notasModel, 'listarCalificacionesPorInscripcion', async () => [
      { inscripcion_id: 20, evaluacion_id: 201, calificacion_obtenida: 16 },
      { inscripcion_id: 20, evaluacion_id: 202, calificacion_obtenida: 12 },
    ]);

    const res = await request(app)
      .get('/api/estudiante/materias/1/notas')
      .set('Authorization', `Bearer ${estudianteToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.cortes[0].nota_corte, 16);
    assert.equal(res.body.data.cortes[1].nota_corte, 12);
    assert.equal(res.body.data.nota_final, 14);
  });

  it('el estudiante no puede ver notas de una materia ajena', async () => {
    mock.method(materiasModel, 'buscarPorId', async () => materiaBase);
    mock.method(inscripcionesModel, 'buscarPorMateriaYEstudiante', async () => null);

    const res = await request(app)
      .get('/api/estudiante/materias/1/notas')
      .set('Authorization', `Bearer ${estudianteToken}`);

    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, 'SIN_PERMISO');
  });
});
