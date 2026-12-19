import './helpers/testEnv.js';
import { describe, it, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';

process.env.CRON_SECRET = 'cron-secret-test-1234567890';

const { default: app } = await import('../app.js');
const { default: db } = await import('../config/db.js');
const { default: tutoriasModel } = await import('../models/tutorias.model.js');
const { default: alertasModel } = await import('../models/alertas.model.js');
const { default: tutoriaService } = await import('../services/tutoria.service.js');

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

describe('Vencimiento de tutorías y cron', () => {
  afterEach(() => {
    mock.restoreAll();
  });

  it('el cron devuelve 401 sin secreto o con secreto incorrecto', async () => {
    const resSin = await request(app).get('/api/cron/vencimientos');
    assert.equal(resSin.status, 401);
    assert.equal(resSin.body.error.code, 'NO_AUTORIZADO');

    const resMal = await request(app)
      .get('/api/cron/vencimientos')
      .set('Authorization', 'Bearer otro-secreto');
    assert.equal(resMal.status, 401);
  });

  it('el cron con secreto válido ejecuta marcarVencidas y responde resumen', async () => {
    const mockMarcar = mock.method(tutoriaService, 'marcarVencidas', async () => ({
      vencidas: 2,
      alertasCreadas: 2,
      alertasActualizadas: 0,
    }));

    const res = await request(app)
      .get('/api/cron/vencimientos')
      .set('Authorization', 'Bearer cron-secret-test-1234567890');

    assert.equal(res.status, 200);
    assert.deepEqual(res.body.data, {
      vencidas: 2,
      alertasCreadas: 2,
      alertasActualizadas: 0,
    });
    assert.equal(mockMarcar.mock.callCount(), 1);
  });

  it('marca vencidas las asignadas/en_progreso con fecha pasada y crea alerta media', async () => {
    const ahora = new Date('2026-05-10T12:00:00.000Z');
    const pasada = new Date('2026-05-01T12:00:00.000Z');
    const futura = new Date('2026-05-20T12:00:00.000Z');
    const tx = mockTransaccion();

    const tutorias = [
      {
        id: 1,
        estado: 'asignada',
        fecha_limite: pasada,
        estudiante_id: 3,
        materia_id: 1,
        profesor_id: 2,
        corte_id: 11,
        materia_nombre: 'Matemáticas',
        materia_codigo: 'MAT101',
      },
      {
        id: 2,
        estado: 'sugerida',
        fecha_limite: pasada,
        estudiante_id: 4,
        materia_id: 1,
        profesor_id: 2,
        corte_id: 11,
        materia_nombre: 'Matemáticas',
        materia_codigo: 'MAT101',
      },
      {
        id: 3,
        estado: 'en_progreso',
        fecha_limite: futura,
        estudiante_id: 5,
        materia_id: 1,
        profesor_id: 2,
        corte_id: 11,
        materia_nombre: 'Matemáticas',
        materia_codigo: 'MAT101',
      },
    ];
    mock.method(tutoriasModel, 'listarVencibles', async () => tutorias);
    const marcarMock = mock.method(tutoriasModel, 'marcarVencida', async (id) => {
      const tutoria = tutorias.find((t) => t.id === id);
      tutoria.estado = 'vencida';
      return { ...tutoria };
    });
    mock.method(tutoriasModel, 'contarVencidasEstudianteMateria', async () => 1);
    const buscarAlertaMock = mock.method(alertasModel, 'buscarNoLeidaSimilar', async () => null);
    const crearAlertaMock = mock.method(alertasModel, 'crearAlerta', async (datos) => ({
      id: 90,
      ...datos,
    }));

    const resultado = await tutoriaService.marcarVencidas(ahora);

    assert.deepEqual(resultado, { vencidas: 1, alertasCreadas: 1, alertasActualizadas: 0 });
    assert.equal(marcarMock.mock.callCount(), 1);
    assert.equal(marcarMock.mock.calls[0].arguments[0], 1);
    assert.equal(tutorias[1].estado, 'sugerida');
    assert.equal(tutorias[2].estado, 'en_progreso');
    assert.equal(buscarAlertaMock.mock.callCount(), 1);
    assert.equal(crearAlertaMock.mock.callCount(), 1);
    const alerta = crearAlertaMock.mock.calls[0].arguments[0];
    assert.equal(alerta.tipo, 'tutoria_vencida');
    assert.equal(alerta.severidad, 'media');
    assert.equal(alerta.tutoria_id, 1);
    assert.equal(alerta.profesor_id, 2);
    assert.equal(alerta.estudiante_id, 3);
    assert.deepEqual(tx.queries, ['BEGIN', 'COMMIT']);
    assert.equal(tx.isReleased(), true);
  });

  it('una sugerida con fecha pasada nunca vence', async () => {
    const ahora = new Date('2026-05-10T12:00:00.000Z');
    mockTransaccion();
    mock.method(tutoriasModel, 'listarVencibles', async () => [
      {
        id: 2,
        estado: 'sugerida',
        fecha_limite: new Date('2026-05-01T12:00:00.000Z'),
        estudiante_id: 4,
        materia_id: 1,
        profesor_id: 2,
      },
    ]);
    const marcarMock = mock.method(tutoriasModel, 'marcarVencida', async () => {
      throw new Error('no debería marcar');
    });

    const resultado = await tutoriaService.marcarVencidas(ahora);
    assert.deepEqual(resultado, { vencidas: 0, alertasCreadas: 0, alertasActualizadas: 0 });
    assert.equal(marcarMock.mock.callCount(), 0);
  });

  it('con 2 vencidas en la misma materia crea alerta alta y sube severidad si ya existía', async () => {
    const ahora = new Date('2026-05-10T12:00:00.000Z');
    mockTransaccion();
    mock.method(tutoriasModel, 'listarVencibles', async () => [
      {
        id: 5,
        estado: 'en_progreso',
        fecha_limite: new Date('2026-05-01T12:00:00.000Z'),
        estudiante_id: 3,
        materia_id: 1,
        profesor_id: 2,
        corte_id: 11,
        materia_nombre: 'Matemáticas',
        materia_codigo: 'MAT101',
      },
    ]);
    mock.method(tutoriasModel, 'marcarVencida', async () => ({ id: 5, estado: 'vencida' }));
    mock.method(tutoriasModel, 'contarVencidasEstudianteMateria', async () => 2);
    mock.method(alertasModel, 'buscarNoLeidaSimilar', async () => ({
      id: 7,
      severidad: 'media',
      leida: false,
    }));
    const actualizarMock = mock.method(alertasModel, 'actualizarAlerta', async (id, datos) => ({
      id,
      ...datos,
    }));
    const crearMock = mock.method(alertasModel, 'crearAlerta', async () => {
      throw new Error('no debería crear');
    });

    const resultado = await tutoriaService.marcarVencidas(ahora);

    assert.deepEqual(resultado, { vencidas: 1, alertasCreadas: 0, alertasActualizadas: 1 });
    assert.equal(crearMock.mock.callCount(), 0);
    assert.equal(actualizarMock.mock.callCount(), 1);
    assert.equal(actualizarMock.mock.calls[0].arguments[0], 7);
    assert.equal(actualizarMock.mock.calls[0].arguments[1].severidad, 'alta');
  });

  it('listar tutorías aplica la verificación perezosa antes de responder', async () => {
    const orden = [];
    const marcarMock = mock.method(tutoriaService, 'marcarVencidas', async () => {
      orden.push('marcarVencidas');
      return { vencidas: 0, alertasCreadas: 0, alertasActualizadas: 0 };
    });
    mock.method(tutoriasModel, 'listar', async () => {
      orden.push('listar');
      return [];
    });
    const { generarToken } = await import('./helpers/authToken.js');
    const token = generarToken({ id: 3, rol: 'estudiante', cedula: '3000' });

    const res = await request(app)
      .get('/api/tutorias')
      .set('Authorization', `Bearer ${token}`);

    assert.equal(res.status, 200);
    assert.equal(marcarMock.mock.callCount(), 1);
    assert.deepEqual(orden, ['marcarVencidas', 'listar']);
  });
});
