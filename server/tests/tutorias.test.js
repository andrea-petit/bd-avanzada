import './helpers/testEnv.js';
import { describe, it, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { generarToken } from './helpers/authToken.js';

const { default: app } = await import('../app.js');
const { default: db } = await import('../config/db.js');
const { default: tutoriasModel } = await import('../models/tutorias.model.js');
const { default: inscripcionesModel } = await import('../models/inscripciones.model.js');
const { default: materiasModel } = await import('../models/materias.model.js');
const { default: programacionModel } = await import('../models/programacion.model.js');
const { default: tutoriaService, calcularFechasTutoria, DURACION_TUTORIA_MS } = await import(
  '../services/tutoria.service.js'
);

const adminToken = generarToken({ id: 1, rol: 'admin', cedula: '1000' });
const profesorToken = generarToken({ id: 2, rol: 'profesor', cedula: '2000' });
const otroProfesorToken = generarToken({ id: 9, rol: 'profesor', cedula: '9000' });
const estudianteToken = generarToken({ id: 3, rol: 'estudiante', cedula: '3000' });
const otroEstudianteToken = generarToken({ id: 4, rol: 'estudiante', cedula: '4000' });

const tutoriaBase = {
  id: 50,
  inscripcion_id: 20,
  corte_id: 11,
  evaluacion_id: null,
  origen: 'automatica_sugerida',
  estado: 'sugerida',
  motivo: 'Corte 1: promedio bajo',
  material_url: null,
  fecha_asignacion: null,
  fecha_limite: null,
  fecha_completada: null,
  materia_id: 1,
  estudiante_id: 3,
  profesor_id: 2,
  materia_codigo: 'MAT101',
  materia_nombre: 'Matemáticas',
  estudiante_cedula: '3000',
  estudiante_nombre: 'Ana',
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

describe('Tutorías: listado, detalle y estados', () => {
  afterEach(() => {
    mock.restoreAll();
  });

  it('calcularFechasTutoria asigna fecha_limite a 7 días exactos', () => {
    const ahora = new Date('2026-04-01T10:00:00.000Z');
    const { fecha_asignacion, fecha_limite } = calcularFechasTutoria(ahora);
    assert.equal(fecha_asignacion.toISOString(), '2026-04-01T10:00:00.000Z');
    assert.equal(fecha_limite.toISOString(), '2026-04-08T10:00:00.000Z');
    assert.equal(fecha_limite.getTime() - fecha_asignacion.getTime(), DURACION_TUTORIA_MS);
  });

  it('lista tutorías según el rol del usuario', async () => {
    const marcarVencidasMock = mock.method(tutoriaService, 'marcarVencidas', async () => ({
      vencidas: 0,
      alertasCreadas: 0,
      alertasActualizadas: 0,
    }));
    const listarMock = mock.method(tutoriasModel, 'listar', async () => [tutoriaBase]);

    const resProfesor = await request(app)
      .get('/api/tutorias?estado=sugerida&materia_id=1')
      .set('Authorization', `Bearer ${profesorToken}`);
    assert.equal(resProfesor.status, 200);
    assert.deepEqual(listarMock.mock.calls[0].arguments[0], {
      estado: 'sugerida',
      materia_id: 1,
      profesor_id: 2,
    });

    const resEstudiante = await request(app)
      .get('/api/tutorias')
      .set('Authorization', `Bearer ${estudianteToken}`);
    assert.equal(resEstudiante.status, 200);
    assert.deepEqual(listarMock.mock.calls[1].arguments[0], {
      estado: null,
      materia_id: null,
      estudiante_id: 3,
    });

    const resAdmin = await request(app)
      .get('/api/tutorias')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(resAdmin.status, 200);
    assert.deepEqual(listarMock.mock.calls[2].arguments[0], {
      estado: null,
      materia_id: null,
    });
    assert.equal(marcarVencidasMock.mock.callCount(), 3);
  });

  it('rechaza filtros inválidos con 400', async () => {
    const res = await request(app)
      .get('/api/tutorias?estado=inventado')
      .set('Authorization', `Bearer ${profesorToken}`);
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDACION');
  });

  it('devuelve el detalle con temas, mensajes y reporte al dueño', async () => {
    mock.method(tutoriasModel, 'buscarDetallePorId', async () => tutoriaBase);
    mock.method(tutoriasModel, 'listarTemas', async () => [
      { id: 101, corte_id: 11, titulo: 'Tema 1', descripcion: null, orden: 1 },
    ]);
    mock.method(tutoriasModel, 'listarMensajes', async () => [
      { id: 1, tutoria_id: 50, emisor: 'estudiante', contenido: 'Hola' },
    ]);
    mock.method(tutoriasModel, 'buscarReporte', async () => null);

    const res = await request(app)
      .get('/api/tutorias/50')
      .set('Authorization', `Bearer ${estudianteToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.id, 50);
    assert.equal(res.body.data.temas.length, 1);
    assert.equal(res.body.data.mensajes.length, 1);
    assert.equal(res.body.data.reporte, null);
  });

  it('el detalle devuelve 403 a un estudiante o profesor ajeno y permite admin', async () => {
    mock.method(tutoriasModel, 'buscarDetallePorId', async () => tutoriaBase);
    mock.method(tutoriasModel, 'listarTemas', async () => []);
    mock.method(tutoriasModel, 'listarMensajes', async () => []);
    mock.method(tutoriasModel, 'buscarReporte', async () => null);

    const resEst = await request(app)
      .get('/api/tutorias/50')
      .set('Authorization', `Bearer ${otroEstudianteToken}`);
    assert.equal(resEst.status, 403);

    const resProf = await request(app)
      .get('/api/tutorias/50')
      .set('Authorization', `Bearer ${otroProfesorToken}`);
    assert.equal(resProf.status, 403);

    const resAdmin = await request(app)
      .get('/api/tutorias/50')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(resAdmin.status, 200);
  });

  it('devuelve 404 si la tutoría no existe', async () => {
    mock.method(tutoriasModel, 'buscarDetallePorId', async () => null);
    const res = await request(app)
      .get('/api/tutorias/999')
      .set('Authorization', `Bearer ${profesorToken}`);
    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, 'TUTORIA_NO_ENCONTRADA');
  });

  it('aprobar una sugerencia la deja asignada con fecha_limite a 7 días y reemplaza temas', async () => {
    mock.method(tutoriasModel, 'buscarDetallePorId', async () => tutoriaBase);
    mock.method(programacionModel, 'buscarTemasPorMateria', async () => [
      { id: 101 },
      { id: 102 },
      { id: 201 },
    ]);
    const tx = mockTransaccion();
    const aprobarMock = mock.method(tutoriasModel, 'aprobarTutoria', async (id, datos) => ({
      ...tutoriaBase,
      id,
      estado: 'asignada',
      fecha_asignacion: datos.fecha_asignacion,
      fecha_limite: datos.fecha_limite,
      material_url: datos.material_url,
    }));
    const reemplazarMock = mock.method(tutoriasModel, 'reemplazarTemas', async () => {});

    const res = await request(app)
      .patch('/api/tutorias/50/aprobar')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send({ tema_ids: [101, 102], material_url: 'https://ejemplo.com/guia.pdf' });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.estado, 'asignada');
    assert.equal(res.body.data.material_url, 'https://ejemplo.com/guia.pdf');
    const [idArg, datosArg] = aprobarMock.mock.calls[0].arguments;
    assert.equal(idArg, 50);
    const diff = datosArg.fecha_limite.getTime() - datosArg.fecha_asignacion.getTime();
    assert.equal(diff, DURACION_TUTORIA_MS);
    assert.deepEqual(reemplazarMock.mock.calls[0].arguments.slice(0, 2), [50, [101, 102]]);
    assert.deepEqual(tx.queries, ['BEGIN', 'COMMIT']);
    assert.equal(tx.isReleased(), true);
  });

  it('aprobar sin tema_ids no toca tutoria_temas', async () => {
    mock.method(tutoriasModel, 'buscarDetallePorId', async () => tutoriaBase);
    mockTransaccion();
    mock.method(tutoriasModel, 'aprobarTutoria', async () => ({
      ...tutoriaBase,
      estado: 'asignada',
    }));
    const reemplazarMock = mock.method(tutoriasModel, 'reemplazarTemas', async () => {});

    const res = await request(app)
      .patch('/api/tutorias/50/aprobar')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send({});

    assert.equal(res.status, 200);
    assert.equal(reemplazarMock.mock.callCount(), 0);
  });

  it('aprobar rechaza temas que no pertenecen a la materia con 400', async () => {
    mock.method(tutoriasModel, 'buscarDetallePorId', async () => tutoriaBase);
    mock.method(programacionModel, 'buscarTemasPorMateria', async () => [{ id: 101 }]);
    mockTransaccion();

    const res = await request(app)
      .patch('/api/tutorias/50/aprobar')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send({ tema_ids: [101, 999] });

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDACION');
    assert.equal(res.body.error.details[0].path, 'tema_ids');
  });

  it('aprobar rechaza una transición desde un estado distinto de sugerida', async () => {
    mock.method(tutoriasModel, 'buscarDetallePorId', async () => ({
      ...tutoriaBase,
      estado: 'asignada',
    }));

    const res = await request(app)
      .patch('/api/tutorias/50/aprobar')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send({});

    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, 'TRANSICION_INVALIDA');
  });

  it('aprobar y rechazar devuelven 403 a un profesor ajeno y a un estudiante ajeno', async () => {
    mock.method(tutoriasModel, 'buscarDetallePorId', async () => tutoriaBase);

    const resAjeno = await request(app)
      .patch('/api/tutorias/50/aprobar')
      .set('Authorization', `Bearer ${otroProfesorToken}`)
      .send({});
    assert.equal(resAjeno.status, 403);

    const resEst = await request(app)
      .patch('/api/tutorias/50/rechazar')
      .set('Authorization', `Bearer ${otroEstudianteToken}`);
    assert.equal(resEst.status, 403);

    const resEstSugerida = await request(app)
      .patch('/api/tutorias/50/rechazar')
      .set('Authorization', `Bearer ${estudianteToken}`);
    assert.equal(resEstSugerida.status, 409);
  });

  it('rechazar una sugerencia la deja rechazada', async () => {
    mock.method(tutoriasModel, 'buscarDetallePorId', async () => tutoriaBase);
    const rechazarMock = mock.method(tutoriasModel, 'rechazarTutoria', async (id) => ({
      ...tutoriaBase,
      id,
      estado: 'rechazada',
    }));

    const res = await request(app)
      .patch('/api/tutorias/50/rechazar')
      .set('Authorization', `Bearer ${profesorToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.estado, 'rechazada');
    assert.equal(rechazarMock.mock.callCount(), 1);
  });

  it('rechazar una tutoría que no está sugerida devuelve 409 al profesor', async () => {
    mock.method(tutoriasModel, 'buscarDetallePorId', async () => ({
      ...tutoriaBase,
      estado: 'completada',
    }));

    const res = await request(app)
      .patch('/api/tutorias/50/rechazar')
      .set('Authorization', `Bearer ${profesorToken}`);

    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, 'TRANSICION_INVALIDA');
  });

  it('el estudiante dueño rechaza una tutoría asignada', async () => {
    mock.method(tutoriasModel, 'buscarDetallePorId', async () => ({
      ...tutoriaBase,
      estado: 'asignada',
    }));
    const rechazarMock = mock.method(tutoriasModel, 'rechazarTutoria', async (id) => ({
      ...tutoriaBase,
      id,
      estado: 'rechazada',
    }));

    const res = await request(app)
      .patch('/api/tutorias/50/rechazar')
      .set('Authorization', `Bearer ${estudianteToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.estado, 'rechazada');
    assert.equal(rechazarMock.mock.callCount(), 1);
  });

  it('el estudiante dueño rechaza una tutoría en progreso', async () => {
    mock.method(tutoriasModel, 'buscarDetallePorId', async () => ({
      ...tutoriaBase,
      estado: 'en_progreso',
    }));
    const rechazarMock = mock.method(tutoriasModel, 'rechazarTutoria', async (id) => ({
      ...tutoriaBase,
      id,
      estado: 'rechazada',
    }));

    const res = await request(app)
      .patch('/api/tutorias/50/rechazar')
      .set('Authorization', `Bearer ${estudianteToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.estado, 'rechazada');
    assert.equal(rechazarMock.mock.callCount(), 1);
  });

  it('un estudiante no puede rechazar una tutoría ajena', async () => {
    mock.method(tutoriasModel, 'buscarDetallePorId', async () => ({
      ...tutoriaBase,
      estado: 'asignada',
    }));
    const rechazarMock = mock.method(tutoriasModel, 'rechazarTutoria', async () => {
      throw new Error('no debería rechazar');
    });

    const resAjeno = await request(app)
      .patch('/api/tutorias/50/rechazar')
      .set('Authorization', `Bearer ${otroEstudianteToken}`);
    assert.equal(resAjeno.status, 403);
    assert.equal(rechazarMock.mock.callCount(), 0);
  });

  it('un estudiante no puede rechazar una tutoría en estado cerrado', async () => {
    mock.method(tutoriasModel, 'buscarDetallePorId', async () => ({
      ...tutoriaBase,
      estado: 'completada',
    }));
    const rechazarMock = mock.method(tutoriasModel, 'rechazarTutoria', async () => {
      throw new Error('no debería rechazar');
    });

    const resCerrada = await request(app)
      .patch('/api/tutorias/50/rechazar')
      .set('Authorization', `Bearer ${estudianteToken}`);
    assert.equal(resCerrada.status, 409);
    assert.equal(resCerrada.body.error.code, 'TRANSICION_INVALIDA');
    assert.equal(rechazarMock.mock.callCount(), 0);
  });

  it('POST /api/tutorias crea una tutoría manual_docente asignada con fechas a 7 días', async () => {
    mock.method(inscripcionesModel, 'buscarPorId', async () => ({
      id: 20,
      materia_id: 1,
      estudiante_id: 3,
    }));
    mock.method(materiasModel, 'buscarPorId', async () => ({
      id: 1,
      profesor_id: 2,
      escala_maxima: 20,
    }));
    mock.method(programacionModel, 'buscarCortesPorMateria', async () => [{ id: 11 }]);
    mock.method(programacionModel, 'buscarTemasPorMateria', async () => [{ id: 101 }]);
    const tx = mockTransaccion();
    const crearMock = mock.method(tutoriasModel, 'crearTutoria', async (datos) => ({
      id: 77,
      ...datos,
    }));
    const temasMock = mock.method(tutoriasModel, 'agregarTemas', async () => {});

    const res = await request(app)
      .post('/api/tutorias')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send({ inscripcion_id: 20, corte_id: 11, tema_ids: [101], motivo: 'Refuerzo' });

    assert.equal(res.status, 201);
    assert.equal(res.body.data.origen, 'manual_docente');
    assert.equal(res.body.data.estado, 'asignada');
    const datos = crearMock.mock.calls[0].arguments[0];
    assert.equal(datos.inscripcion_id, 20);
    assert.equal(datos.corte_id, 11);
    assert.equal(datos.motivo, 'Refuerzo');
    assert.equal(
      datos.fecha_limite.getTime() - datos.fecha_asignacion.getTime(),
      DURACION_TUTORIA_MS,
    );
    assert.deepEqual(temasMock.mock.calls[0].arguments.slice(0, 2), [77, [101]]);
    assert.deepEqual(tx.queries, ['BEGIN', 'COMMIT']);
  });

  it('POST /api/tutorias valida corte ajeno y profesor no dueño', async () => {
    mock.method(inscripcionesModel, 'buscarPorId', async () => ({
      id: 20,
      materia_id: 1,
      estudiante_id: 3,
    }));
    mock.method(materiasModel, 'buscarPorId', async () => ({ id: 1, profesor_id: 2 }));
    mock.method(programacionModel, 'buscarCortesPorMateria', async () => [{ id: 11 }]);

    const resCorte = await request(app)
      .post('/api/tutorias')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send({ inscripcion_id: 20, corte_id: 99 });
    assert.equal(resCorte.status, 400);

    const resAjeno = await request(app)
      .post('/api/tutorias')
      .set('Authorization', `Bearer ${otroProfesorToken}`)
      .send({ inscripcion_id: 20 });
    assert.equal(resAjeno.status, 403);

    const resEst = await request(app)
      .post('/api/tutorias')
      .set('Authorization', `Bearer ${estudianteToken}`)
      .send({ inscripcion_id: 20 });
    assert.equal(resEst.status, 403);
  });
});
