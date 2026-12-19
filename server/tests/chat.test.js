import './helpers/testEnv.js';
import { describe, it, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { generarToken } from './helpers/authToken.js';

const { default: app } = await import('../app.js');
const { default: db } = await import('../config/db.js');
const { default: tutoriasModel } = await import('../models/tutorias.model.js');
const { default: aiService } = await import('../services/ai.service.js');

const estudianteToken = generarToken({ id: 3, rol: 'estudiante', cedula: '3000' });
const otroEstudianteToken = generarToken({ id: 4, rol: 'estudiante', cedula: '4000' });
const profesorToken = generarToken({ id: 2, rol: 'profesor', cedula: '2000' });

const tutoriaBase = {
  id: 50,
  inscripcion_id: 20,
  corte_id: 11,
  origen: 'manual_docente',
  estado: 'asignada',
  motivo: 'Refuerzo de límites',
  material_texto_extraido: 'Guía de límites',
  materia_id: 1,
  estudiante_id: 3,
  profesor_id: 2,
  materia_codigo: 'MAT101',
  materia_nombre: 'Matemáticas',
  numero_corte: 1,
  nombre_corte: 'Corte 1',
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

function mockChat({ tutoria = tutoriaBase, mensajesPrevios = [], totalMensajes } = {}) {
  const mensajes = mensajesPrevios.map((m) => ({ ...m }));
  let secuencia = mensajes.length;
  mock.method(tutoriasModel, 'buscarDetallePorId', async () => tutoria);
  mock.method(
    tutoriasModel,
    'contarMensajes',
    async () => totalMensajes ?? mensajes.length,
  );
  const crearMock = mock.method(tutoriasModel, 'crearMensaje', async (datos) => {
    secuencia += 1;
    const mensaje = { id: secuencia, ...datos };
    mensajes.push(mensaje);
    return mensaje;
  });
  const estadoMock = mock.method(tutoriasModel, 'actualizarEstado', async (id, estado) => ({
    ...tutoria,
    id,
    estado,
  }));
  mock.method(tutoriasModel, 'listarMensajes', async () => mensajes);
  mock.method(tutoriasModel, 'listarTemas', async () => [
    { id: 101, titulo: 'Límites' },
  ]);
  return { mensajes, crearMock, estadoMock };
}

describe('Chat de tutoría', () => {
  afterEach(() => {
    mock.restoreAll();
  });

  it('primer mensaje en asignada pasa a en_progreso y guarda ambos mensajes', async () => {
    const tx = mockTransaccion();
    const chat = mockChat({
      mensajesPrevios: [
        { id: 1, tutoria_id: 50, emisor: 'sistema', contenido: 'Tutoría iniciada' },
      ],
    });
    const iaMock = mock.method(aiService, 'generarRespuestaTutoria', async () => 'Respuesta IA');

    const res = await request(app)
      .post('/api/tutorias/50/mensajes')
      .set('Authorization', `Bearer ${estudianteToken}`)
      .send({ contenido: 'No entiendo los límites' });

    assert.equal(res.status, 201);
    assert.equal(res.body.data.estado, 'en_progreso');
    assert.equal(res.body.data.mensaje_estudiante.emisor, 'estudiante');
    assert.equal(res.body.data.mensaje_estudiante.contenido, 'No entiendo los límites');
    assert.equal(res.body.data.mensaje_ia.emisor, 'ia');
    assert.equal(res.body.data.mensaje_ia.contenido, 'Respuesta IA');
    assert.equal(chat.estadoMock.mock.callCount(), 1);
    assert.equal(chat.estadoMock.mock.calls[0].arguments[1], 'en_progreso');
    assert.equal(chat.crearMock.mock.callCount(), 2);
    assert.deepEqual(tx.queries, ['BEGIN', 'COMMIT']);
    assert.equal(tx.isReleased(), true);

    const contexto = iaMock.mock.calls[0].arguments[0];
    assert.equal(contexto.materia.nombre, 'Matemáticas');
    assert.equal(contexto.materia.codigo, 'MAT101');
    assert.equal(contexto.corte.numero_corte, 1);
    assert.equal(contexto.temas.length, 1);
    assert.equal(contexto.mensajes.length, 3);
    assert.ok(
      contexto.mensajes.some(
        (mensaje) => mensaje.emisor === 'estudiante' && mensaje.contenido === 'No entiendo los límites',
      ),
    );
  });

  it('en en_progreso no vuelve a cambiar de estado', async () => {
    mockTransaccion();
    const chat = mockChat({ tutoria: { ...tutoriaBase, estado: 'en_progreso' } });
    mock.method(aiService, 'generarRespuestaTutoria', async () => 'Respuesta IA');

    const res = await request(app)
      .post('/api/tutorias/50/mensajes')
      .set('Authorization', `Bearer ${estudianteToken}`)
      .send({ contenido: 'Una duda más' });

    assert.equal(res.status, 201);
    assert.equal(chat.estadoMock.mock.callCount(), 0);
    assert.equal(res.body.data.estado, 'en_progreso');
  });

  it('rechaza tutoría vencida o completada con 409', async () => {
    for (const estado of ['vencida', 'completada', 'sugerida', 'rechazada']) {
      mock.method(tutoriasModel, 'buscarDetallePorId', async () => ({
        ...tutoriaBase,
        estado,
      }));
      const res = await request(app)
        .post('/api/tutorias/50/mensajes')
        .set('Authorization', `Bearer ${estudianteToken}`)
        .send({ contenido: 'Hola' });
      assert.equal(res.status, 409);
      assert.equal(res.body.error.code, 'TRANSICION_INVALIDA');
      mock.restoreAll();
    }
  });

  it('devuelve 403 a otro estudiante o a un profesor', async () => {
    mock.method(tutoriasModel, 'buscarDetallePorId', async () => tutoriaBase);

    const resOtro = await request(app)
      .post('/api/tutorias/50/mensajes')
      .set('Authorization', `Bearer ${otroEstudianteToken}`)
      .send({ contenido: 'Hola' });
    assert.equal(resOtro.status, 403);

    const resProf = await request(app)
      .post('/api/tutorias/50/mensajes')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send({ contenido: 'Hola' });
    assert.equal(resProf.status, 403);
  });

  it('valida contenido vacío y mayor a 2000 caracteres con 400', async () => {
    const resVacio = await request(app)
      .post('/api/tutorias/50/mensajes')
      .set('Authorization', `Bearer ${estudianteToken}`)
      .send({ contenido: '   ' });
    assert.equal(resVacio.status, 400);
    assert.equal(resVacio.body.error.code, 'VALIDACION');

    const resLargo = await request(app)
      .post('/api/tutorias/50/mensajes')
      .set('Authorization', `Bearer ${estudianteToken}`)
      .send({ contenido: 'a'.repeat(2001) });
    assert.equal(resLargo.status, 400);
  });

  it('al llegar a 40 mensajes responde 422 y sugiere cerrar la tutoría', async () => {
    mock.method(tutoriasModel, 'buscarDetallePorId', async () => tutoriaBase);
    mock.method(tutoriasModel, 'contarMensajes', async () => 40);
    const crearMock = mock.method(tutoriasModel, 'crearMensaje', async () => {
      throw new Error('no debería guardar');
    });
    const iaMock = mock.method(aiService, 'generarRespuestaTutoria', async () => {
      throw new Error('no debería llamar IA');
    });

    const res = await request(app)
      .post('/api/tutorias/50/mensajes')
      .set('Authorization', `Bearer ${estudianteToken}`)
      .send({ contenido: 'Mensaje 41' });

    assert.equal(res.status, 422);
    assert.equal(res.body.error.code, 'LIMITE_MENSAJES');
    assert.match(res.body.error.message, /cerrar la tutoría/);
    assert.equal(crearMock.mock.callCount(), 0);
    assert.equal(iaMock.mock.callCount(), 0);
  });

  it('si la IA falla responde 502, conserva el mensaje del estudiante y no guarda respuesta', async () => {
    mockTransaccion();
    const chat = mockChat();
    mock.method(aiService, 'generarRespuestaTutoria', async () => {
      const { HttpError } = await import('../utils/httpError.js');
      throw new HttpError(502, 'IA_ERROR', 'No se pudo obtener respuesta del servicio de IA');
    });

    const res = await request(app)
      .post('/api/tutorias/50/mensajes')
      .set('Authorization', `Bearer ${estudianteToken}`)
      .send({ contenido: 'Mensaje huérfano' });

    assert.equal(res.status, 502);
    assert.equal(res.body.error.code, 'IA_ERROR');
    assert.equal(chat.crearMock.mock.callCount(), 1);
    assert.equal(chat.mensajes.length, 1);
    assert.equal(chat.mensajes[0].emisor, 'estudiante');
  });
});
