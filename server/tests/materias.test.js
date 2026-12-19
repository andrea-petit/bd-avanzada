import './helpers/testEnv.js';
import { describe, it, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { generarToken } from './helpers/authToken.js';

const { default: app } = await import('../app.js');
const { default: materiasModel } = await import('../models/materias.model.js');
const { default: usuariosModel } = await import('../models/usuarios.model.js');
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

describe('Materias', () => {
  afterEach(() => {
    mock.restoreAll();
  });

  it('filtra el listado según el rol autenticado', async () => {
    const llamadas = [];
    mock.method(materiasModel, 'listarParaAdmin', async () => {
      llamadas.push('admin');
      return [{ ...materiaBase, id: 1 }];
    });
    mock.method(materiasModel, 'listarPorProfesor', async (id) => {
      llamadas.push(`profesor:${id}`);
      return [{ ...materiaBase, id: 2 }];
    });
    mock.method(materiasModel, 'listarPorEstudiante', async (id) => {
      llamadas.push(`estudiante:${id}`);
      return [{ ...materiaBase, id: 3 }];
    });

    const resAdmin = await request(app)
      .get('/api/materias')
      .set('Authorization', `Bearer ${adminToken}`);
    const resProf = await request(app)
      .get('/api/materias')
      .set('Authorization', `Bearer ${profesorToken}`);
    const resEst = await request(app)
      .get('/api/materias')
      .set('Authorization', `Bearer ${estudianteToken}`);

    assert.equal(resAdmin.status, 200);
    assert.equal(resProf.status, 200);
    assert.equal(resEst.status, 200);
    assert.equal(resAdmin.body.data[0].id, 1);
    assert.equal(resProf.body.data[0].id, 2);
    assert.equal(resEst.body.data[0].id, 3);
    assert.deepEqual(llamadas, ['admin', 'profesor:2', 'estudiante:3']);
  });

  it('devuelve 403 a un profesor sobre una materia ajena (GET y PATCH)', async () => {
    mock.method(materiasModel, 'buscarPorId', async () => ({
      ...materiaBase,
      profesor_id: 99,
    }));

    const resGet = await request(app)
      .get('/api/materias/1')
      .set('Authorization', `Bearer ${profesorToken}`);
    const resPatch = await request(app)
      .patch('/api/materias/1')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send({ nombre: 'Otro nombre' });

    assert.equal(resGet.status, 403);
    assert.equal(resGet.body.error.code, 'SIN_PERMISO');
    assert.equal(resPatch.status, 403);
    assert.equal(resPatch.body.error.code, 'SIN_PERMISO');
  });

  it('devuelve 403 a un estudiante no inscrito en el detalle', async () => {
    mock.method(materiasModel, 'buscarPorId', async () => materiaBase);
    mock.method(inscripcionesModel, 'buscarPorMateriaYEstudiante', async () => null);

    const res = await request(app)
      .get('/api/materias/1')
      .set('Authorization', `Bearer ${estudianteToken}`);

    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, 'SIN_PERMISO');
  });

  it('permite a un estudiante inscrito ver el detalle', async () => {
    mock.method(materiasModel, 'buscarPorId', async () => materiaBase);
    mock.method(inscripcionesModel, 'buscarPorMateriaYEstudiante', async () => ({
      id: 5,
      materia_id: 1,
      estudiante_id: 3,
    }));

    const res = await request(app)
      .get('/api/materias/1')
      .set('Authorization', `Bearer ${estudianteToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.codigo, 'MAT101');
  });

  it('valida rangos al crear: nota_aprobatoria > 0 y <= escala_maxima', async () => {
    const resCero = await request(app)
      .post('/api/materias')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        codigo: 'MAT101',
        nombre: 'Matemáticas',
        periodo: '2026-1',
        profesor_id: 2,
        escala_maxima: 20,
        nota_aprobatoria: 0,
      });
    assert.equal(resCero.status, 400);
    assert.equal(resCero.body.error.code, 'VALIDACION');

    const resMayor = await request(app)
      .post('/api/materias')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        codigo: 'MAT101',
        nombre: 'Matemáticas',
        periodo: '2026-1',
        profesor_id: 2,
        escala_maxima: 20,
        nota_aprobatoria: 25,
      });
    assert.equal(resMayor.status, 400);
    assert.equal(resMayor.body.error.code, 'VALIDACION');
  });

  it('valida rangos contra los valores actuales al actualizar', async () => {
    mock.method(materiasModel, 'buscarPorId', async () => materiaBase);
    const actualizarMock = mock.method(materiasModel, 'actualizar', async () => materiaBase);

    const res = await request(app)
      .patch('/api/materias/1')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ escala_maxima: 5 });

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDACION');
    assert.equal(actualizarMock.mock.callCount(), 0);
  });

  it('crea una materia con valores por defecto', async () => {
    let datosCreados;
    mock.method(usuariosModel, 'buscarPorId', async (id) => ({
      id,
      rol: 'profesor',
      estado: 'activo',
    }));
    mock.method(materiasModel, 'crear', async (datos) => {
      datosCreados = datos;
      return { ...materiaBase, ...datos, id: 1 };
    });

    const res = await request(app)
      .post('/api/materias')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        codigo: 'MAT101',
        nombre: 'Matemáticas',
        periodo: '2026-1',
        profesor_id: 2,
      });

    assert.equal(res.status, 201);
    assert.equal(datosCreados.escala_maxima, 20);
    assert.equal(datosCreados.nota_aprobatoria, 10);
    assert.equal(datosCreados.porcentaje_min_asistencia, 75);
    assert.equal(datosCreados.max_ausencias, 4);
  });

  it('un profesor no puede cambiar profesor_id ni otros campos no permitidos', async () => {
    mock.method(materiasModel, 'buscarPorId', async () => materiaBase);
    const actualizarMock = mock.method(materiasModel, 'actualizar', async () => materiaBase);

    const res = await request(app)
      .patch('/api/materias/1')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send({ profesor_id: 8 });

    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, 'CAMPO_NO_PERMITIDO');
    assert.equal(actualizarMock.mock.callCount(), 0);
  });

  it('un profesor dueño puede editar nombre y umbrales', async () => {
    mock.method(materiasModel, 'buscarPorId', async () => materiaBase);
    mock.method(materiasModel, 'actualizar', async (id, cambios) => ({
      ...materiaBase,
      ...cambios,
      id,
    }));

    const res = await request(app)
      .patch('/api/materias/1')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send({ nombre: 'Matemáticas II', max_ausencias: 5 });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.nombre, 'Matemáticas II');
    assert.equal(res.body.data.max_ausencias, 5);
  });

  it('solo admin puede crear y eliminar materias', async () => {
    const resProfCreate = await request(app)
      .post('/api/materias')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send({
        codigo: 'MAT101',
        nombre: 'Matemáticas',
        periodo: '2026-1',
        profesor_id: 2,
      });
    assert.equal(resProfCreate.status, 403);

    const resProfDelete = await request(app)
      .delete('/api/materias/1')
      .set('Authorization', `Bearer ${profesorToken}`);
    assert.equal(resProfDelete.status, 403);

    mock.method(materiasModel, 'buscarPorId', async () => materiaBase);
    mock.method(materiasModel, 'eliminar', async (id) => ({ id }));
    const resAdminDelete = await request(app)
      .delete('/api/materias/1')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(resAdminDelete.status, 200);
    assert.equal(resAdminDelete.body.data.id, 1);
  });
});
