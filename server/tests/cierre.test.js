import './helpers/testEnv.js';
import { describe, it, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { generarToken } from './helpers/authToken.js';

const { default: app } = await import('../app.js');
const { default: db } = await import('../config/db.js');
const { default: tutoriasModel } = await import('../models/tutorias.model.js');
const { default: alertasModel } = await import('../models/alertas.model.js');
const { default: aiService } = await import('../services/ai.service.js');

const adminToken = generarToken({ id: 1, rol: 'admin', cedula: '1000' });
const profesorToken = generarToken({ id: 2, rol: 'profesor', cedula: '2000' });
const otroProfesorToken = generarToken({ id: 9, rol: 'profesor', cedula: '9000' });
const estudianteToken = generarToken({ id: 3, rol: 'estudiante', cedula: '3000' });
const otroEstudianteToken = generarToken({ id: 4, rol: 'estudiante', cedula: '4000' });

const tutoriaBase = {
  id: 50,
  inscripcion_id: 20,
  corte_id: 11,
  origen: 'manual_docente',
  estado: 'en_progreso',
  motivo: 'Refuerzo',
  materia_id: 1,
  estudiante_id: 3,
  profesor_id: 2,
  materia_codigo: 'MAT101',
  materia_nombre: 'Matemáticas',
  numero_corte: 1,
  nombre_corte: 'Corte 1',
};

const mensajesBase = [
  { id: 1, tutoria_id: 50, emisor: 'estudiante', contenido: 'No entiendo límites' },
  { id: 2, tutoria_id: 50, emisor: 'ia', contenido: 'Veamos el concepto' },
];

const reporteIA = {
  resumen_ejecutivo: 'El estudiante necesita reforzar límites laterales.',
  puntos_debiles: [{ tema: 'Límites', detalle: 'Confunde límites laterales.' }],
  nivel_comprension: 'bajo',
  requiere_alerta: true,
  recomendaciones: 'Practicar ejercicios guiados.',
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

function mockCierre({
  tutoria = tutoriaBase,
  mensajes = mensajesBase,
  reporteIA: respuestaIA = reporteIA,
  alertaExistente = null,
} = {}) {
  mock.method(tutoriasModel, 'buscarDetallePorId', async () => tutoria);
  mock.method(tutoriasModel, 'listarMensajes', async () => mensajes);
  const iaMock = mock.method(aiService, 'generarReporteTutoria', async () => respuestaIA);
  const tx = mockTransaccion();
  const crearReporteMock = mock.method(tutoriasModel, 'crearReporte', async (datos) => ({
    id: 1,
    leido_por_profesor: false,
    ...datos,
  }));
  const completadaMock = mock.method(
    tutoriasModel,
    'marcarCompletada',
    async (id, fecha) => ({
      ...tutoria,
      id,
      estado: 'completada',
      fecha_completada: fecha,
    }),
  );
  const buscarAlertaMock = mock.method(
    alertasModel,
    'buscarNoLeidaSimilar',
    async () => alertaExistente,
  );
  const crearAlertaMock = mock.method(alertasModel, 'crearAlerta', async (datos) => ({
    id: 99,
    ...datos,
  }));
  const actualizarAlertaMock = mock.method(alertasModel, 'actualizarAlerta', async (id, datos) => ({
    id,
    ...datos,
  }));
  return {
    tx,
    iaMock,
    crearReporteMock,
    completadaMock,
    buscarAlertaMock,
    crearAlertaMock,
    actualizarAlertaMock,
  };
}

describe('Cierre de tutoría y reporte', () => {
  afterEach(() => {
    mock.restoreAll();
  });

  it('cierra la tutoría, guarda el reporte y crea alerta bloqueo_critico alta', async () => {
    const mocks = mockCierre();

    const res = await request(app)
      .post('/api/tutorias/50/cerrar')
      .set('Authorization', `Bearer ${estudianteToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.tutoria.estado, 'completada');
    assert.equal(res.body.data.reporte.nivel_comprension, 'bajo');
    assert.equal(mocks.crearReporteMock.mock.callCount(), 1);
    const datosReporte = mocks.crearReporteMock.mock.calls[0].arguments[0];
    assert.equal(datosReporte.tutoria_id, 50);
    assert.equal(datosReporte.requiere_alerta, true);
    assert.deepEqual(datosReporte.puntos_debiles, reporteIA.puntos_debiles);
    assert.equal(mocks.completadaMock.mock.callCount(), 1);

    assert.equal(mocks.crearAlertaMock.mock.callCount(), 1);
    const alerta = mocks.crearAlertaMock.mock.calls[0].arguments[0];
    assert.equal(alerta.tipo, 'bloqueo_critico');
    assert.equal(alerta.severidad, 'alta');
    assert.equal(alerta.profesor_id, 2);
    assert.equal(alerta.estudiante_id, 3);
    assert.equal(alerta.materia_id, 1);
    assert.equal(alerta.corte_id, 11);
    assert.equal(alerta.tutoria_id, 50);
    assert.deepEqual(mocks.tx.queries, ['BEGIN', 'COMMIT']);
    assert.equal(mocks.tx.isReleased(), true);
  });

  it('si requiere_alerta es false no crea alerta', async () => {
    const mocks = mockCierre({
      reporteIA: { ...reporteIA, requiere_alerta: false },
    });

    const res = await request(app)
      .post('/api/tutorias/50/cerrar')
      .set('Authorization', `Bearer ${profesorToken}`);

    assert.equal(res.status, 200);
    assert.equal(mocks.buscarAlertaMock.mock.callCount(), 0);
    assert.equal(mocks.crearAlertaMock.mock.callCount(), 0);
  });

  it('respeta el dedup si ya existe una alerta bloqueo_critico no leída', async () => {
    const mocks = mockCierre({
      alertaExistente: { id: 7, severidad: 'alta', leida: false },
    });

    const res = await request(app)
      .post('/api/tutorias/50/cerrar')
      .set('Authorization', `Bearer ${estudianteToken}`);

    assert.equal(res.status, 200);
    assert.equal(mocks.buscarAlertaMock.mock.callCount(), 1);
    assert.equal(mocks.crearAlertaMock.mock.callCount(), 0);
    assert.equal(mocks.actualizarAlertaMock.mock.callCount(), 0);
  });

  it('si la IA falla responde 502 y la tutoría no se cierra ni guarda reporte', async () => {
    const mocks = mockCierre();
    mocks.iaMock.mock.mockImplementation(async () => {
      const { HttpError } = await import('../utils/httpError.js');
      throw new HttpError(502, 'IA_REPORTE_INVALIDO', 'Reporte inválido');
    });

    const res = await request(app)
      .post('/api/tutorias/50/cerrar')
      .set('Authorization', `Bearer ${estudianteToken}`);

    assert.equal(res.status, 502);
    assert.equal(res.body.error.code, 'IA_REPORTE_INVALIDO');
    assert.equal(mocks.crearReporteMock.mock.callCount(), 0);
    assert.equal(mocks.completadaMock.mock.callCount(), 0);
    assert.equal(mocks.tx.queries.length, 0);
  });

  it('exige al menos un mensaje del estudiante y estado en_progreso', async () => {
    mockCierre({ mensajes: [{ id: 1, emisor: 'ia', contenido: 'Hola' }] });
    const resSinMensajes = await request(app)
      .post('/api/tutorias/50/cerrar')
      .set('Authorization', `Bearer ${estudianteToken}`);
    assert.equal(resSinMensajes.status, 422);
    assert.equal(resSinMensajes.body.error.code, 'MENSAJES_INSUFICIENTES');
    mock.restoreAll();

    mockCierre({ tutoria: { ...tutoriaBase, estado: 'asignada' }, mensajes: [] });
    const resAsignada = await request(app)
      .post('/api/tutorias/50/cerrar')
      .set('Authorization', `Bearer ${estudianteToken}`);
    assert.equal(resAsignada.status, 422);
    mock.restoreAll();

    mock.method(tutoriasModel, 'buscarDetallePorId', async () => ({
      ...tutoriaBase,
      estado: 'completada',
    }));
    const resCompletada = await request(app)
      .post('/api/tutorias/50/cerrar')
      .set('Authorization', `Bearer ${estudianteToken}`);
    assert.equal(resCompletada.status, 409);
    assert.equal(resCompletada.body.error.code, 'TRANSICION_INVALIDA');
  });

  it('permisos de cierre: solo estudiante dueño o profesor dueño', async () => {
    mock.method(tutoriasModel, 'buscarDetallePorId', async () => tutoriaBase);

    const resOtroEst = await request(app)
      .post('/api/tutorias/50/cerrar')
      .set('Authorization', `Bearer ${otroEstudianteToken}`);
    assert.equal(resOtroEst.status, 403);

    const resOtroProf = await request(app)
      .post('/api/tutorias/50/cerrar')
      .set('Authorization', `Bearer ${otroProfesorToken}`);
    assert.equal(resOtroProf.status, 403);

    const resAdmin = await request(app)
      .post('/api/tutorias/50/cerrar')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(resAdmin.status, 403);
  });

  it('GET reporte es visible para estudiante dueño, profesor dueño y admin', async () => {
    const reporte = { id: 1, tutoria_id: 50, resumen_ejecutivo: 'Resumen', leido_por_profesor: false };
    mock.method(tutoriasModel, 'buscarDetallePorId', async () => tutoriaBase);
    mock.method(tutoriasModel, 'buscarReporte', async () => reporte);

    for (const token of [estudianteToken, profesorToken, adminToken]) {
      const res = await request(app)
        .get('/api/tutorias/50/reporte')
        .set('Authorization', `Bearer ${token}`);
      assert.equal(res.status, 200);
      assert.equal(res.body.data.resumen_ejecutivo, 'Resumen');
    }

    const resAjeno = await request(app)
      .get('/api/tutorias/50/reporte')
      .set('Authorization', `Bearer ${otroEstudianteToken}`);
    assert.equal(resAjeno.status, 403);

    const resOtroProf = await request(app)
      .get('/api/tutorias/50/reporte')
      .set('Authorization', `Bearer ${otroProfesorToken}`);
    assert.equal(resOtroProf.status, 403);
  });

  it('GET reporte devuelve 404 si aún no existe', async () => {
    mock.method(tutoriasModel, 'buscarDetallePorId', async () => tutoriaBase);
    mock.method(tutoriasModel, 'buscarReporte', async () => null);

    const res = await request(app)
      .get('/api/tutorias/50/reporte')
      .set('Authorization', `Bearer ${estudianteToken}`);
    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, 'REPORTE_NO_ENCONTRADO');
  });

  it('PATCH reporte/leido solo lo permite el profesor dueño y es idempotente', async () => {
    const reporte = { id: 1, tutoria_id: 50, leido_por_profesor: false };
    mock.method(tutoriasModel, 'buscarDetallePorId', async () => tutoriaBase);
    mock.method(tutoriasModel, 'buscarReporte', async () => reporte);
    const marcarMock = mock.method(tutoriasModel, 'marcarReporteLeido', async () => ({
      ...reporte,
      leido_por_profesor: true,
    }));

    const resEst = await request(app)
      .patch('/api/tutorias/50/reporte/leido')
      .set('Authorization', `Bearer ${estudianteToken}`);
    assert.equal(resEst.status, 403);

    const resOtroProf = await request(app)
      .patch('/api/tutorias/50/reporte/leido')
      .set('Authorization', `Bearer ${otroProfesorToken}`);
    assert.equal(resOtroProf.status, 403);

    const resProf = await request(app)
      .patch('/api/tutorias/50/reporte/leido')
      .set('Authorization', `Bearer ${profesorToken}`);
    assert.equal(resProf.status, 200);
    assert.equal(resProf.body.data.leido_por_profesor, true);
    assert.equal(marcarMock.mock.callCount(), 1);

    mock.method(tutoriasModel, 'buscarReporte', async () => ({
      ...reporte,
      leido_por_profesor: true,
    }));
    const resIdem = await request(app)
      .patch('/api/tutorias/50/reporte/leido')
      .set('Authorization', `Bearer ${profesorToken}`);
    assert.equal(resIdem.status, 200);
    assert.equal(marcarMock.mock.callCount(), 1);
  });
});
