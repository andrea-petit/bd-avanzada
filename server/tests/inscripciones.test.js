import './helpers/testEnv.js';
import { describe, it, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import bcrypt from 'bcrypt';
import { generarToken } from './helpers/authToken.js';

const { default: app } = await import('../app.js');
const { default: db } = await import('../config/db.js');
const { default: usuariosModel } = await import('../models/usuarios.model.js');
const { default: materiasModel } = await import('../models/materias.model.js');
const { default: inscripcionesModel } = await import('../models/inscripciones.model.js');

const adminToken = generarToken({ id: 1, rol: 'admin', cedula: '1000' });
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

describe('Inscripciones y nómina', () => {
  afterEach(() => {
    mock.restoreAll();
  });

  it('pre-carga un estudiante pendiente y crea la inscripción en transacción', async () => {
    const tx = mockTransaccion();
    let estudianteCreado;
    mock.method(materiasModel, 'buscarPorId', async () => materiaBase);
    mock.method(usuariosModel, 'buscarPorCedula', async () => null);
    mock.method(usuariosModel, 'crear', async (datos) => {
      estudianteCreado = datos;
      return {
        id: 10,
        cedula: datos.cedula,
        nombre: datos.nombre,
        correo: null,
        rol: 'estudiante',
        estado: 'pendiente',
      };
    });
    mock.method(inscripcionesModel, 'buscarPorMateriaYEstudiante', async () => null);
    mock.method(inscripcionesModel, 'crear', async (datos) => ({
      id: 20,
      ...datos,
      created_at: '2026-01-01T00:00:00.000Z',
    }));

    const res = await request(app)
      .post('/api/materias/1/inscripciones')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send({ cedula: '9999999999', nombre: 'Luis Pre-cargado' });

    assert.equal(res.status, 201);
    assert.equal(res.body.data.estudiante.estado, 'pendiente');
    assert.equal(res.body.data.estudiante.rol, 'estudiante');
    assert.equal(estudianteCreado.correo, null);
    assert.equal(estudianteCreado.password_hash, null);
    assert.equal(estudianteCreado.estado, 'pendiente');
    assert.equal(estudianteCreado.rol, 'estudiante');
    assert.deepEqual(tx.queries, ['BEGIN', 'COMMIT']);
    assert.equal(tx.isReleased(), true);
  });

  it('devuelve 409 si el estudiante ya está inscrito', async () => {
    const tx = mockTransaccion();
    mock.method(materiasModel, 'buscarPorId', async () => materiaBase);
    mock.method(usuariosModel, 'buscarPorCedula', async () => ({
      id: 10,
      cedula: '9999999999',
      nombre: 'Luis',
      rol: 'estudiante',
      estado: 'pendiente',
    }));
    mock.method(inscripcionesModel, 'buscarPorMateriaYEstudiante', async () => ({
      id: 20,
      materia_id: 1,
      estudiante_id: 10,
    }));

    const res = await request(app)
      .post('/api/materias/1/inscripciones')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send({ cedula: '9999999999', nombre: 'Luis' });

    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, 'INSCRIPCION_DUPLICADA');
    assert.deepEqual(tx.queries, ['BEGIN', 'ROLLBACK']);
    assert.equal(tx.isReleased(), true);
  });

  it('no permite inscribir usuarios con rol distinto de estudiante', async () => {
    mockTransaccion();
    mock.method(materiasModel, 'buscarPorId', async () => materiaBase);
    mock.method(usuariosModel, 'buscarPorId', async () => ({
      id: 2,
      cedula: '2000',
      nombre: 'Profe',
      rol: 'profesor',
      estado: 'activo',
    }));

    const res = await request(app)
      .post('/api/materias/1/inscripciones')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send({ estudiante_id: 2 });

    assert.equal(res.status, 422);
    assert.equal(res.body.error.code, 'ROL_INVALIDO');
  });

  it('pre-carga por cédula, luego el estudiante activa su cuenta y ve sus materias', async () => {
    mockTransaccion();
    let estadoUsuario = {
      id: 10,
      cedula: '9999999999',
      nombre: 'Luis',
      correo: null,
      password_hash: null,
      rol: 'estudiante',
      estado: 'pendiente',
    };

    mock.method(materiasModel, 'buscarPorId', async () => materiaBase);
    mock.method(usuariosModel, 'buscarPorCedula', async (cedula) =>
      cedula === estadoUsuario.cedula ? estadoUsuario : null,
    );
    mock.method(usuariosModel, 'crear', async (datos) => {
      estadoUsuario = {
        id: 10,
        ...datos,
      };
      return { ...estadoUsuario, password_hash: undefined };
    });
    mock.method(inscripcionesModel, 'buscarPorMateriaYEstudiante', async () => null);
    mock.method(inscripcionesModel, 'crear', async (datos) => ({ id: 20, ...datos }));

    const resInscripcion = await request(app)
      .post('/api/materias/1/inscripciones')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send({ cedula: '9999999999', nombre: 'Luis' });
    assert.equal(resInscripcion.status, 201);
    assert.equal(estadoUsuario.estado, 'pendiente');

    mock.method(usuariosModel, 'activarCuenta', async (id, datos) => {
      estadoUsuario = {
        ...estadoUsuario,
        id,
        correo: datos.correo,
        password_hash: datos.password_hash,
        estado: 'activo',
      };
      const { password_hash, ...publico } = estadoUsuario;
      return publico;
    });

    const resActivar = await request(app).post('/api/auth/activar').send({
      cedula: '9999999999',
      correo: 'luis@correo.com',
      password: 'Clave1234',
    });
    assert.equal(resActivar.status, 200);
    assert.equal(resActivar.body.data.estado, 'activo');

    mock.method(usuariosModel, 'buscarPorIdentificador', async (identificador) => {
      if (identificador === estadoUsuario.cedula || identificador === estadoUsuario.correo) {
        return estadoUsuario;
      }
      return null;
    });

    const resLogin = await request(app).post('/api/auth/login').send({
      identificador: '9999999999',
      password: 'Clave1234',
    });
    assert.equal(resLogin.status, 200);
    assert.equal(await bcrypt.compare('Clave1234', estadoUsuario.password_hash), true);

    mock.method(materiasModel, 'listarPorEstudiante', async (estudianteId) => {
      assert.equal(estudianteId, 10);
      return [materiaBase];
    });

    const resMaterias = await request(app)
      .get('/api/materias')
      .set('Authorization', `Bearer ${resLogin.body.data.token}`);
    assert.equal(resMaterias.status, 200);
    assert.equal(resMaterias.body.data.length, 1);
    assert.equal(resMaterias.body.data[0].codigo, 'MAT101');
  });

  it('la nómina muestra estado activo/pendiente y promedios nulos si no hay datos', async () => {
    mock.method(materiasModel, 'buscarPorId', async () => materiaBase);
    mock.method(inscripcionesModel, 'listarNomina', async () => [
      {
        inscripcion_id: 20,
        estudiante_id: 10,
        cedula: '9999999999',
        nombre: 'Luis',
        correo: 'luis@correo.com',
        estado: 'activo',
        promedio: null,
        porcentaje_asistencia: null,
      },
      {
        inscripcion_id: 21,
        estudiante_id: 11,
        cedula: '8888888888',
        nombre: 'Marta',
        correo: null,
        estado: 'pendiente',
        promedio: null,
        porcentaje_asistencia: null,
      },
    ]);

    const res = await request(app)
      .get('/api/materias/1/estudiantes')
      .set('Authorization', `Bearer ${profesorToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.length, 2);
    assert.equal(res.body.data[0].estado, 'activo');
    assert.equal(res.body.data[1].estado, 'pendiente');
    assert.equal(res.body.data[0].promedio, null);
    assert.equal(res.body.data[0].porcentaje_asistencia, null);
  });

  it('un profesor ajeno no puede inscribir ni ver la nómina', async () => {
    mock.method(materiasModel, 'buscarPorId', async () => ({
      ...materiaBase,
      profesor_id: 99,
    }));

    const resInsc = await request(app)
      .post('/api/materias/1/inscripciones')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send({ cedula: '999', nombre: 'Luis' });
    assert.equal(resInsc.status, 403);

    const resNomina = await request(app)
      .get('/api/materias/1/estudiantes')
      .set('Authorization', `Bearer ${profesorToken}`);
    assert.equal(resNomina.status, 403);

    const resEstudiante = await request(app)
      .get('/api/materias/1/estudiantes')
      .set('Authorization', `Bearer ${estudianteToken}`);
    assert.equal(resEstudiante.status, 403);
  });
});
