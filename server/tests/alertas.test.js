import './helpers/testEnv.js';
import { describe, it, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { generarToken } from './helpers/authToken.js';

const { default: app } = await import('../app.js');
const { default: alertasModel } = await import('../models/alertas.model.js');

const adminToken = generarToken({ id: 1, rol: 'admin', cedula: '1000' });
const profesorToken = generarToken({ id: 2, rol: 'profesor', cedula: '2000' });
const otroProfesorToken = generarToken({ id: 9, rol: 'profesor', cedula: '9000' });
const estudianteToken = generarToken({ id: 3, rol: 'estudiante', cedula: '3000' });

const alertaBase = {
  id: 5,
  profesor_id: 2,
  estudiante_id: 10,
  materia_id: 1,
  corte_id: 11,
  tutoria_id: 1,
  tipo: 'bajo_rendimiento',
  severidad: 'alta',
  mensaje: 'Ana: Promedio 8.00/20',
  leida: false,
  leida_en: null,
  created_at: '2026-03-10T10:00:00.000Z',
};

describe('API de alertas', () => {
  afterEach(() => {
    mock.restoreAll();
  });

  it('el profesor solo lista sus propias alertas', async () => {
    const listarMock = mock.method(alertasModel, 'listar', async () => [alertaBase]);

    const res = await request(app)
      .get('/api/alertas')
      .set('Authorization', `Bearer ${profesorToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.length, 1);
    assert.equal(res.body.data[0].id, 5);
    assert.equal(listarMock.mock.callCount(), 1);
    assert.deepEqual(listarMock.mock.calls[0].arguments[0], {
      profesor_id: 2,
      leida: null,
    });
  });

  it('filtra por leida=true/false', async () => {
    const listarMock = mock.method(alertasModel, 'listar', async () => []);

    const res = await request(app)
      .get('/api/alertas?leida=false')
      .set('Authorization', `Bearer ${profesorToken}`);

    assert.equal(res.status, 200);
    assert.deepEqual(listarMock.mock.calls[0].arguments[0], {
      profesor_id: 2,
      leida: false,
    });

    await request(app)
      .get('/api/alertas?leida=true')
      .set('Authorization', `Bearer ${profesorToken}`);
    assert.deepEqual(listarMock.mock.calls[1].arguments[0], {
      profesor_id: 2,
      leida: true,
    });
  });

  it('rechaza filtro leida inválido con 400', async () => {
    const res = await request(app)
      .get('/api/alertas?leida=quizas')
      .set('Authorization', `Bearer ${profesorToken}`);

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDACION');
  });

  it('admin lista todas las alertas sin filtro de profesor', async () => {
    const listarMock = mock.method(alertasModel, 'listar', async () => [alertaBase]);

    const res = await request(app)
      .get('/api/alertas')
      .set('Authorization', `Bearer ${adminToken}`);

    assert.equal(res.status, 200);
    assert.deepEqual(listarMock.mock.calls[0].arguments[0], {
      profesor_id: null,
      leida: null,
    });
  });

  it('un estudiante recibe 403 en listado y marcado', async () => {
    const resGet = await request(app)
      .get('/api/alertas')
      .set('Authorization', `Bearer ${estudianteToken}`);
    const resPatch = await request(app)
      .patch('/api/alertas/5/leida')
      .set('Authorization', `Bearer ${estudianteToken}`);

    assert.equal(resGet.status, 403);
    assert.equal(resPatch.status, 403);
  });

  it('el profesor dueño marca su alerta como leída', async () => {
    mock.method(alertasModel, 'buscarPorId', async () => alertaBase);
    const marcarMock = mock.method(alertasModel, 'marcarLeida', async (id) => ({
      ...alertaBase,
      id,
      leida: true,
      leida_en: '2026-03-11T09:00:00.000Z',
    }));

    const res = await request(app)
      .patch('/api/alertas/5/leida')
      .set('Authorization', `Bearer ${profesorToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.leida, true);
    assert.equal(res.body.data.leida_en, '2026-03-11T09:00:00.000Z');
    assert.equal(marcarMock.mock.callCount(), 1);
    assert.equal(marcarMock.mock.calls[0].arguments[0], 5);
  });

  it('un profesor no puede marcar leída una alerta de otro', async () => {
    mock.method(alertasModel, 'buscarPorId', async () => alertaBase);
    const marcarMock = mock.method(alertasModel, 'marcarLeida', async () => {
      throw new Error('no debería marcar');
    });

    const res = await request(app)
      .patch('/api/alertas/5/leida')
      .set('Authorization', `Bearer ${otroProfesorToken}`);

    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, 'SIN_PERMISO');
    assert.equal(marcarMock.mock.callCount(), 0);
  });

  it('devuelve 404 si la alerta no existe', async () => {
    mock.method(alertasModel, 'buscarPorId', async () => null);

    const res = await request(app)
      .patch('/api/alertas/99/leida')
      .set('Authorization', `Bearer ${profesorToken}`);

    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, 'ALERTA_NO_ENCONTRADA');
  });

  it('marcar una alerta ya leída es idempotente', async () => {
    mock.method(alertasModel, 'buscarPorId', async () => ({
      ...alertaBase,
      leida: true,
      leida_en: '2026-03-11T09:00:00.000Z',
    }));
    const marcarMock = mock.method(alertasModel, 'marcarLeida', async () => {
      throw new Error('no debería volver a marcar');
    });

    const res = await request(app)
      .patch('/api/alertas/5/leida')
      .set('Authorization', `Bearer ${profesorToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.leida, true);
    assert.equal(marcarMock.mock.callCount(), 0);
  });

  it('el profesor marca todas sus alertas como leídas', async () => {
    const marcarTodasMock = mock.method(alertasModel, 'marcarTodasLeidas', async () => 2);

    const res = await request(app)
      .patch('/api/alertas/leer-todas')
      .set('Authorization', `Bearer ${profesorToken}`);

    assert.equal(res.status, 200);
    assert.deepEqual(res.body.data, { actualizadas: 2 });
    assert.equal(marcarTodasMock.mock.callCount(), 1);
    assert.equal(marcarTodasMock.mock.calls[0].arguments[0], 2);
  });

  it('el admin marca todas las alertas sin leer', async () => {
    const marcarTodasMock = mock.method(alertasModel, 'marcarTodasLeidas', async () => 3);

    const res = await request(app)
      .patch('/api/alertas/leer-todas')
      .set('Authorization', `Bearer ${adminToken}`);

    assert.equal(res.status, 200);
    assert.deepEqual(res.body.data, { actualizadas: 3 });
    assert.equal(marcarTodasMock.mock.calls[0].arguments[0], null);
  });

  it('un estudiante recibe 403 al intentar marcar todas las alertas', async () => {
    const marcarTodasMock = mock.method(alertasModel, 'marcarTodasLeidas', async () => 0);

    const res = await request(app)
      .patch('/api/alertas/leer-todas')
      .set('Authorization', `Bearer ${estudianteToken}`);

    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, 'SIN_PERMISO');
    assert.equal(marcarTodasMock.mock.callCount(), 0);
  });

  it('marcar todas es idempotente cuando no hay alertas sin leer', async () => {
    mock.method(alertasModel, 'marcarTodasLeidas', async () => 0);

    const res = await request(app)
      .patch('/api/alertas/leer-todas')
      .set('Authorization', `Bearer ${profesorToken}`);

    assert.equal(res.status, 200);
    assert.deepEqual(res.body.data, { actualizadas: 0 });
  });
});
