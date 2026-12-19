import './helpers/testEnv.js';
import { describe, it, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { generarToken } from './helpers/authToken.js';

const { default: app } = await import('../app.js');
const { default: db } = await import('../config/db.js');
const { default: tutoriasModel } = await import('../models/tutorias.model.js');
const { default: alertasModel } = await import('../models/alertas.model.js');
const { default: inscripcionesModel } = await import('../models/inscripciones.model.js');
const { default: materiasModel } = await import('../models/materias.model.js');
const { default: usuariosModel } = await import('../models/usuarios.model.js');
const { default: programacionModel } = await import('../models/programacion.model.js');
const { DURACION_TUTORIA_MS } = await import('../services/tutoria.service.js');

const estudianteToken = generarToken({ id: 3, rol: 'estudiante', cedula: '3000' });
const profesorToken = generarToken({ id: 2, rol: 'profesor', cedula: '2000' });

const materiaBase = { id: 1, codigo: 'MAT101', nombre: 'Matemáticas', profesor_id: 2 };
const temasBase = [
  { id: 101, corte_id: 11, titulo: 'Límites' },
  { id: 102, corte_id: 11, titulo: 'Continuidad' },
  { id: 201, corte_id: 12, titulo: 'Derivadas' },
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
  inscripcion = { id: 20, materia_id: 1, estudiante_id: 3 },
  estudiante = { id: 3, nombre: 'Ana', estado: 'activo' },
  materia = materiaBase,
  temas = temasBase,
  solicitudActiva = null,
} = {}) {
  mock.method(inscripcionesModel, 'buscarPorMateriaYEstudiante', async () => inscripcion);
  mock.method(usuariosModel, 'buscarPorId', async () => estudiante);
  mock.method(materiasModel, 'buscarPorId', async () => materia);
  mock.method(programacionModel, 'buscarTemasPorMateria', async () => temas);
  mock.method(tutoriasModel, 'buscarSolicitudActiva', async () => solicitudActiva);
}

describe('Solicitud de tutoría por estudiante', () => {
  afterEach(() => {
    mock.restoreAll();
  });

  it('crea la tutoría asignada, deriva corte, inserta temas y alerta al profesor', async () => {
    mockBase();
    const tx = mockTransaccion();
    const crearMock = mock.method(tutoriasModel, 'crearTutoria', async (datos) => ({
      id: 88,
      ...datos,
    }));
    const temasMock = mock.method(tutoriasModel, 'agregarTemas', async () => {});
    const alertaMock = mock.method(alertasModel, 'crearAlerta', async (datos) => ({
      id: 9,
      ...datos,
    }));

    const res = await request(app)
      .post('/api/tutorias/solicitud')
      .set('Authorization', `Bearer ${estudianteToken}`)
      .send({ materia_id: 1, tema_ids: [101, 102], motivo: 'No entiendo límites' });

    assert.equal(res.status, 201);
    const datos = crearMock.mock.calls[0].arguments[0];
    assert.equal(datos.origen, 'solicitud_estudiante');
    assert.equal(datos.estado, 'asignada');
    assert.equal(datos.corte_id, 11);
    assert.equal(datos.inscripcion_id, 20);
    assert.equal(datos.motivo, 'No entiendo límites');
    assert.equal(
      datos.fecha_limite.getTime() - datos.fecha_asignacion.getTime(),
      DURACION_TUTORIA_MS,
    );
    assert.deepEqual(temasMock.mock.calls[0].arguments.slice(0, 2), [88, [101, 102]]);

    assert.equal(alertaMock.mock.callCount(), 1);
    const alerta = alertaMock.mock.calls[0].arguments[0];
    assert.equal(alerta.tipo, 'solicitud_tutoria');
    assert.equal(alerta.severidad, 'baja');
    assert.equal(alerta.profesor_id, 2);
    assert.equal(alerta.estudiante_id, 3);
    assert.equal(alerta.materia_id, 1);
    assert.equal(alerta.corte_id, 11);
    assert.equal(alerta.tutoria_id, 88);
    assert.match(alerta.mensaje, /Ana/);
    assert.match(alerta.mensaje, /No entiendo límites/);
    assert.deepEqual(tx.queries, ['BEGIN', 'COMMIT']);
    assert.equal(tx.isReleased(), true);
  });

  it('deja corte_id null si los temas son de cortes distintos', async () => {
    mockBase();
    mockTransaccion();
    const crearMock = mock.method(tutoriasModel, 'crearTutoria', async (datos) => ({
      id: 89,
      ...datos,
    }));
    mock.method(tutoriasModel, 'agregarTemas', async () => {});
    mock.method(alertasModel, 'crearAlerta', async () => ({ id: 1 }));

    const res = await request(app)
      .post('/api/tutorias/solicitud')
      .set('Authorization', `Bearer ${estudianteToken}`)
      .send({ materia_id: 1, tema_ids: [101, 201] });

    assert.equal(res.status, 201);
    assert.equal(crearMock.mock.calls[0].arguments[0].corte_id, null);
  });

  it('devuelve 403 si el estudiante no está inscrito o su cuenta no está activa', async () => {
    mockBase({ inscripcion: null });
    const resNoInscrito = await request(app)
      .post('/api/tutorias/solicitud')
      .set('Authorization', `Bearer ${estudianteToken}`)
      .send({ materia_id: 1, tema_ids: [101] });
    assert.equal(resNoInscrito.status, 403);
    assert.equal(resNoInscrito.body.error.code, 'NO_INSCRITO');
    mock.restoreAll();

    mockBase({ estudiante: { id: 3, nombre: 'Ana', estado: 'pendiente' } });
    const resInactivo = await request(app)
      .post('/api/tutorias/solicitud')
      .set('Authorization', `Bearer ${estudianteToken}`)
      .send({ materia_id: 1, tema_ids: [101] });
    assert.equal(resInactivo.status, 403);
    assert.equal(resInactivo.body.error.code, 'CUENTA_INACTIVA');
  });

  it('devuelve 400 con temas ajenos o lista vacía', async () => {
    mockBase();

    const resAjeno = await request(app)
      .post('/api/tutorias/solicitud')
      .set('Authorization', `Bearer ${estudianteToken}`)
      .send({ materia_id: 1, tema_ids: [101, 999] });
    assert.equal(resAjeno.status, 400);
    assert.equal(resAjeno.body.error.code, 'VALIDACION');
    assert.equal(resAjeno.body.error.details[0].path, 'tema_ids');

    const resVacio = await request(app)
      .post('/api/tutorias/solicitud')
      .set('Authorization', `Bearer ${estudianteToken}`)
      .send({ materia_id: 1, tema_ids: [] });
    assert.equal(resVacio.status, 400);
    assert.equal(resVacio.body.error.code, 'VALIDACION');
  });

  it('devuelve 409 si ya existe una solicitud activa para la materia', async () => {
    mockBase({ solicitudActiva: { id: 70, estado: 'asignada' } });

    const res = await request(app)
      .post('/api/tutorias/solicitud')
      .set('Authorization', `Bearer ${estudianteToken}`)
      .send({ materia_id: 1, tema_ids: [101] });

    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, 'SOLICITUD_ACTIVA');
  });

  it('devuelve 403 a un profesor y 400 si falta materia_id', async () => {
    const resProf = await request(app)
      .post('/api/tutorias/solicitud')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send({ materia_id: 1, tema_ids: [101] });
    assert.equal(resProf.status, 403);

    const resSinMateria = await request(app)
      .post('/api/tutorias/solicitud')
      .set('Authorization', `Bearer ${estudianteToken}`)
      .send({ tema_ids: [101] });
    assert.equal(resSinMateria.status, 400);
  });
});
