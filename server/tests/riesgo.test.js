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
const { default: asistenciasModel } = await import('../models/asistencias.model.js');
const { default: tutoriasModel } = await import('../models/tutorias.model.js');
const { default: alertasModel } = await import('../models/alertas.model.js');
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

const cortesBase = [
  {
    id: 11,
    materia_id: 1,
    numero_corte: 1,
    nombre_corte: 'Corte 1',
    ponderacion_corte: 25,
  },
];

const temasBase = [
  { id: 101, corte_id: 11, titulo: 'Tema 1', descripcion: null, orden: 1 },
  { id: 102, corte_id: 11, titulo: 'Tema 2', descripcion: null, orden: 2 },
];

const inscripcionesBase = [
  {
    inscripcion_id: 20,
    estudiante_id: 10,
    cedula: '111',
    nombre: 'Ana',
    estado: 'activo',
  },
  {
    inscripcion_id: 21,
    estudiante_id: 11,
    cedula: '222',
    nombre: 'Beto',
    estado: 'activo',
  },
];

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

function mockBase({
  materia = materiaBase,
  evaluaciones = [{ id: 201, corte_id: 11, titulo: 'Parcial', ponderacion: 100, nota_maxima: 20 }],
  evaluacionTemas = [{ evaluacion_id: 201, tema_id: 101 }],
  calificaciones = [],
  asistencias = [],
} = {}) {
  mock.method(materiasModel, 'buscarPorId', async () => materia);
  mock.method(notasModel, 'listarInscripcionesPorMateria', async () => inscripcionesBase);
  mock.method(notasModel, 'listarCalificacionesPorMateria', async () => calificaciones);
  mock.method(programacionModel, 'buscarCortesPorMateria', async () => cortesBase);
  mock.method(programacionModel, 'buscarTemasPorMateria', async () => temasBase);
  mock.method(programacionModel, 'buscarEvaluacionesPorMateria', async () => evaluaciones);
  mock.method(programacionModel, 'buscarEvaluacionTemasPorMateria', async () => evaluacionTemas);
  mock.method(asistenciasModel, 'listarPorMateria', async () => asistencias);
}

function mockPersistencia({ tutoriasIniciales = [], alertasIniciales = [] } = {}) {
  const tutorias = tutoriasIniciales.map((t) => ({ ...t }));
  const alertas = alertasIniciales.map((a) => ({ ...a }));
  const temas = new Map();
  let tutoriaSeq = Math.max(0, ...tutorias.map((t) => t.id)) + 1;
  let alertaSeq = Math.max(0, ...alertas.map((a) => a.id)) + 1;

  mock.method(tutoriasModel, 'buscarSugeridaActiva', async (inscripcionId, corteId) => {
    return (
      tutorias.find(
        (t) =>
          t.inscripcion_id === inscripcionId &&
          t.corte_id === corteId &&
          t.origen === 'automatica_sugerida' &&
          ['sugerida', 'asignada', 'en_progreso'].includes(t.estado),
      ) ?? null
    );
  });
  const crearTutoria = mock.method(tutoriasModel, 'crearTutoria', async (datos) => {
    const tutoria = { id: tutoriaSeq, ...datos };
    tutoriaSeq += 1;
    tutorias.push(tutoria);
    return tutoria;
  });
  const agregarTemas = mock.method(tutoriasModel, 'agregarTemas', async (tutoriaId, temaIds) => {
    temas.set(tutoriaId, [...temaIds]);
  });
  mock.method(alertasModel, 'buscarNoLeidaSimilar', async (filtro) => {
    return (
      alertas.find(
        (a) =>
          !a.leida &&
          a.profesor_id === filtro.profesor_id &&
          a.estudiante_id === filtro.estudiante_id &&
          a.materia_id === filtro.materia_id &&
          a.corte_id === filtro.corte_id &&
          a.tipo === filtro.tipo,
      ) ?? null
    );
  });
  const crearAlerta = mock.method(alertasModel, 'crearAlerta', async (datos) => {
    const alerta = { id: alertaSeq, leida: false, ...datos };
    alertaSeq += 1;
    alertas.push(alerta);
    return alerta;
  });
  const actualizarAlerta = mock.method(
    alertasModel,
    'actualizarAlerta',
    async (id, datos) => {
      const alerta = alertas.find((a) => a.id === id);
      Object.assign(alerta, datos);
      return alerta;
    },
  );

  return { tutorias, alertas, temas, crearTutoria, agregarTemas, crearAlerta, actualizarAlerta };
}

describe('Motor de riesgo y persistencia', () => {
  afterEach(() => {
    mock.restoreAll();
  });

  it('R1 crea una tutoría sugerida y una alerta alta al evaluar una nota de 8', async () => {
    mockBase({
      calificaciones: [{ inscripcion_id: 20, evaluacion_id: 201, calificacion_obtenida: 8 }],
    });
    const tx = mockTransaccion();
    const persistencia = mockPersistencia();

    const res = await request(app)
      .post('/api/materias/1/evaluar-riesgo')
      .set('Authorization', `Bearer ${profesorToken}`);

    assert.equal(res.status, 200);
    assert.deepEqual(res.body.data, { tutoriasCreadas: 1, alertasCreadas: 1 });
    assert.equal(persistencia.tutorias.length, 1);
    const tutoria = persistencia.tutorias[0];
    assert.equal(tutoria.inscripcion_id, 20);
    assert.equal(tutoria.corte_id, 11);
    assert.equal(tutoria.evaluacion_id, null);
    assert.equal(tutoria.origen, 'automatica_sugerida');
    assert.equal(tutoria.estado, 'sugerida');
    assert.match(tutoria.motivo, /Corte 1/);
    assert.match(tutoria.motivo, /8\.00\/20/);
    assert.deepEqual(persistencia.temas.get(tutoria.id), [101]);

    assert.equal(persistencia.alertas.length, 1);
    const alerta = persistencia.alertas[0];
    assert.equal(alerta.profesor_id, 2);
    assert.equal(alerta.estudiante_id, 10);
    assert.equal(alerta.materia_id, 1);
    assert.equal(alerta.corte_id, 11);
    assert.equal(alerta.tipo, 'bajo_rendimiento');
    assert.equal(alerta.severidad, 'alta');
    assert.equal(alerta.tutoria_id, tutoria.id);
    assert.match(alerta.mensaje, /Ana/);
    assert.deepEqual(tx.queries, ['BEGIN', 'COMMIT']);
    assert.equal(tx.isReleased(), true);
  });

  it('recalcular dos veces no duplica tutorías ni alertas', async () => {
    mockBase({
      calificaciones: [{ inscripcion_id: 20, evaluacion_id: 201, calificacion_obtenida: 8 }],
    });
    mockTransaccion();
    const persistencia = mockPersistencia();

    const primera = await request(app)
      .post('/api/materias/1/evaluar-riesgo')
      .set('Authorization', `Bearer ${profesorToken}`);
    const segunda = await request(app)
      .post('/api/materias/1/evaluar-riesgo')
      .set('Authorization', `Bearer ${profesorToken}`);

    assert.equal(primera.status, 200);
    assert.deepEqual(primera.body.data, { tutoriasCreadas: 1, alertasCreadas: 1 });
    assert.equal(segunda.status, 200);
    assert.deepEqual(segunda.body.data, { tutoriasCreadas: 0, alertasCreadas: 0 });
    assert.equal(persistencia.tutorias.length, 1);
    assert.equal(persistencia.alertas.length, 1);
    assert.equal(persistencia.crearTutoria.mock.callCount(), 1);
    assert.equal(persistencia.crearAlerta.mock.callCount(), 1);
  });

  it('actualiza la severidad de una alerta no leída existente en lugar de duplicarla', async () => {
    mockBase({
      calificaciones: [{ inscripcion_id: 20, evaluacion_id: 201, calificacion_obtenida: 8 }],
    });
    mockTransaccion();
    const persistencia = mockPersistencia({
      alertasIniciales: [
        {
          id: 7,
          profesor_id: 2,
          estudiante_id: 10,
          materia_id: 1,
          corte_id: 11,
          tutoria_id: null,
          tipo: 'bajo_rendimiento',
          severidad: 'media',
          mensaje: 'Alerta previa',
          leida: false,
        },
      ],
    });

    const res = await request(app)
      .post('/api/materias/1/evaluar-riesgo')
      .set('Authorization', `Bearer ${profesorToken}`);

    assert.equal(res.status, 200);
    assert.deepEqual(res.body.data, { tutoriasCreadas: 1, alertasCreadas: 0 });
    assert.equal(persistencia.alertas.length, 1);
    assert.equal(persistencia.alertas[0].severidad, 'alta');
    assert.equal(persistencia.alertas[0].tutoria_id, 1);
    assert.equal(persistencia.crearAlerta.mock.callCount(), 0);
    assert.equal(persistencia.actualizarAlerta.mock.callCount(), 1);
  });

  it('R2 llena evaluacion_id con la evaluación más baja y severidad media', async () => {
    mockBase({
      evaluaciones: [
        { id: 201, corte_id: 11, titulo: 'E1', ponderacion: 20, nota_maxima: 20 },
        { id: 202, corte_id: 11, titulo: 'E2', ponderacion: 20, nota_maxima: 20 },
        { id: 203, corte_id: 11, titulo: 'E3', ponderacion: 60, nota_maxima: 20 },
      ],
      evaluacionTemas: [
        { evaluacion_id: 201, tema_id: 101 },
        { evaluacion_id: 202, tema_id: 102 },
      ],
      calificaciones: [
        { inscripcion_id: 20, evaluacion_id: 201, calificacion_obtenida: 7 },
        { inscripcion_id: 20, evaluacion_id: 202, calificacion_obtenida: 9 },
        { inscripcion_id: 20, evaluacion_id: 203, calificacion_obtenida: 17 },
      ],
    });
    mockTransaccion();
    const persistencia = mockPersistencia();

    const res = await request(app)
      .post('/api/materias/1/evaluar-riesgo')
      .set('Authorization', `Bearer ${profesorToken}`);

    assert.equal(res.status, 200);
    assert.deepEqual(res.body.data, { tutoriasCreadas: 1, alertasCreadas: 1 });
    assert.equal(persistencia.tutorias[0].evaluacion_id, 201);
    assert.deepEqual(persistencia.temas.get(persistencia.tutorias[0].id), [101, 102]);
    assert.equal(persistencia.alertas[0].severidad, 'media');
  });

  it('R3 crea tutoría y alerta de inasistencia por 2 ausencias', async () => {
    mockBase({
      asistencias: [
        { inscripcion_id: 20, corte_id: 11, estado: 'ausente', alerta_manual_asistencia: false },
        { inscripcion_id: 20, corte_id: 11, estado: 'ausente', alerta_manual_asistencia: false },
        { inscripcion_id: 20, corte_id: 11, estado: 'presente', alerta_manual_asistencia: false },
      ],
    });
    mockTransaccion();
    const persistencia = mockPersistencia();

    const res = await request(app)
      .post('/api/materias/1/evaluar-riesgo')
      .set('Authorization', `Bearer ${profesorToken}`);

    assert.equal(res.status, 200);
    assert.deepEqual(res.body.data, { tutoriasCreadas: 1, alertasCreadas: 1 });
    const tutoria = persistencia.tutorias[0];
    assert.equal(tutoria.corte_id, 11);
    assert.equal(tutoria.evaluacion_id, null);
    assert.match(tutoria.motivo, /2 ausencias/);
    assert.deepEqual(persistencia.temas.get(tutoria.id), [101, 102]);
    assert.equal(persistencia.alertas[0].tipo, 'inasistencia');
    assert.equal(persistencia.alertas[0].severidad, 'media');
  });

  it('R3b con alerta manual y 0 ausencias crea alerta alta', async () => {
    mockBase({
      asistencias: [
        {
          inscripcion_id: 20,
          corte_id: 11,
          estado: 'presente',
          alerta_manual_asistencia: true,
        },
      ],
    });
    mockTransaccion();
    const persistencia = mockPersistencia();

    const res = await request(app)
      .post('/api/materias/1/evaluar-riesgo')
      .set('Authorization', `Bearer ${profesorToken}`);

    assert.equal(res.status, 200);
    assert.deepEqual(res.body.data, { tutoriasCreadas: 1, alertasCreadas: 1 });
    assert.equal(persistencia.alertas[0].tipo, 'inasistencia');
    assert.equal(persistencia.alertas[0].severidad, 'alta');
  });

  it('R3c con 1 ausencia y R1 crea una tutoría y dos alertas altas', async () => {
    mockBase({
      calificaciones: [{ inscripcion_id: 20, evaluacion_id: 201, calificacion_obtenida: 8 }],
      asistencias: [
        { inscripcion_id: 20, corte_id: 11, estado: 'ausente', alerta_manual_asistencia: false },
        { inscripcion_id: 20, corte_id: 11, estado: 'presente', alerta_manual_asistencia: false },
      ],
    });
    mockTransaccion();
    const persistencia = mockPersistencia();

    const res = await request(app)
      .post('/api/materias/1/evaluar-riesgo')
      .set('Authorization', `Bearer ${profesorToken}`);

    assert.equal(res.status, 200);
    assert.deepEqual(res.body.data, { tutoriasCreadas: 1, alertasCreadas: 2 });
    assert.equal(persistencia.tutorias.length, 1);
    assert.deepEqual(
      persistencia.alertas.map((a) => a.tipo).sort(),
      ['bajo_rendimiento', 'inasistencia'],
    );
    assert.ok(persistencia.alertas.every((a) => a.severidad === 'alta'));
    assert.ok(persistencia.alertas.every((a) => a.tutoria_id === persistencia.tutorias[0].id));
  });

  it('el hook evaluarInscripciones solo evalúa las inscripciones indicadas', async () => {
    mockBase({
      calificaciones: [
        { inscripcion_id: 20, evaluacion_id: 201, calificacion_obtenida: 8 },
        { inscripcion_id: 21, evaluacion_id: 201, calificacion_obtenida: 8 },
      ],
    });
    mockTransaccion();
    const persistencia = mockPersistencia();

    const resultado = await riesgoService.evaluarInscripciones(1, [20]);

    assert.deepEqual(resultado, { tutoriasCreadas: 1, alertasCreadas: 1 });
    assert.equal(persistencia.tutorias.length, 1);
    assert.equal(persistencia.tutorias[0].inscripcion_id, 20);
    assert.equal(persistencia.alertas[0].estudiante_id, 10);
  });

  it('hace ROLLBACK y libera el cliente si falla la persistencia', async () => {
    mockBase({
      calificaciones: [{ inscripcion_id: 20, evaluacion_id: 201, calificacion_obtenida: 8 }],
    });
    const tx = mockTransaccion();
    mock.method(tutoriasModel, 'buscarSugeridaActiva', async () => null);
    mock.method(tutoriasModel, 'crearTutoria', async () => {
      throw new Error('fallo simulado');
    });

    await assert.rejects(() => riesgoService.evaluarInscripciones(1, [20]), /fallo simulado/);
    assert.deepEqual(tx.queries, ['BEGIN', 'ROLLBACK']);
    assert.equal(tx.isReleased(), true);
  });

  it('devuelve 403 a un profesor ajeno y a un estudiante', async () => {
    mockBase({ materia: { ...materiaBase, profesor_id: 99 } });
    const resProfesor = await request(app)
      .post('/api/materias/1/evaluar-riesgo')
      .set('Authorization', `Bearer ${profesorToken}`);
    assert.equal(resProfesor.status, 403);

    const resEstudiante = await request(app)
      .post('/api/materias/1/evaluar-riesgo')
      .set('Authorization', `Bearer ${estudianteToken}`);
    assert.equal(resEstudiante.status, 403);
  });

  it('sin datos de notas ni asistencia no crea nada', async () => {
    mockBase();
    mockTransaccion();
    const persistencia = mockPersistencia();

    const res = await request(app)
      .post('/api/materias/1/evaluar-riesgo')
      .set('Authorization', `Bearer ${profesorToken}`);

    assert.equal(res.status, 200);
    assert.deepEqual(res.body.data, { tutoriasCreadas: 0, alertasCreadas: 0 });
    assert.equal(persistencia.tutorias.length, 0);
    assert.equal(persistencia.alertas.length, 0);
  });
});
