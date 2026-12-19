import './helpers/testEnv.js';
import { describe, it, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import bcrypt from 'bcrypt';
import { generarToken } from './helpers/authToken.js';

const { default: app } = await import('../app.js');
const { default: usuariosModel } = await import('../models/usuarios.model.js');

const adminToken = generarToken({ id: 1, rol: 'admin', cedula: '1000' });
const profesorToken = generarToken({ id: 2, rol: 'profesor', cedula: '2000' });
const estudianteToken = generarToken({ id: 3, rol: 'estudiante', cedula: '3000' });

describe('Usuarios (admin)', () => {
  afterEach(() => {
    mock.restoreAll();
  });

  it('devuelve 403 para profesor y estudiante', async () => {
    for (const token of [profesorToken, estudianteToken]) {
      const res = await request(app)
        .get('/api/usuarios')
        .set('Authorization', `Bearer ${token}`);
      assert.equal(res.status, 403);
      assert.equal(res.body.error.code, 'SIN_PERMISO');
    }
  });

  it('admin crea un profesor con bcrypt y sin exponer hash', async () => {
    let datosCreados;
    mock.method(usuariosModel, 'buscarPorCedula', async () => null);
    mock.method(usuariosModel, 'crear', async (datos) => {
      datosCreados = datos;
      return {
        id: 10,
        cedula: datos.cedula,
        nombre: datos.nombre,
        correo: datos.correo,
        rol: datos.rol,
        estado: datos.estado,
        created_at: '2026-01-01T00:00:00.000Z',
        updated_at: '2026-01-01T00:00:00.000Z',
      };
    });

    const res = await request(app)
      .post('/api/usuarios')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        cedula: '5555555555',
        nombre: 'Profesor Nuevo',
        correo: 'Profe@Correo.com',
        password: 'Clave1234',
        rol: 'profesor',
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.ok, true);
    assert.equal(res.body.data.rol, 'profesor');
    assert.equal(res.body.data.estado, 'activo');
    assert.equal(res.body.data.correo, 'profe@correo.com');
    assert.equal(res.body.data.password_hash, undefined);
    assert.match(datosCreados.password_hash, /^\$2[aby]\$12\$/);
    assert.equal(await bcrypt.compare('Clave1234', datosCreados.password_hash), true);
  });

  it('lista usuarios con filtros de rol y estado sin hash', async () => {
    let filtrosRecibidos;
    mock.method(usuariosModel, 'listar', async (filtros) => {
      filtrosRecibidos = filtros;
      return [
        {
          id: 10,
          cedula: '5555555555',
          nombre: 'Profesor Nuevo',
          correo: 'profe@correo.com',
          rol: 'profesor',
          estado: 'activo',
        },
      ];
    });

    const res = await request(app)
      .get('/api/usuarios?rol=profesor&estado=activo')
      .set('Authorization', `Bearer ${adminToken}`);

    assert.equal(res.status, 200);
    assert.deepEqual(filtrosRecibidos, { rol: 'profesor', estado: 'activo' });
    assert.equal(res.body.data.length, 1);
    assert.equal(res.body.data[0].password_hash, undefined);
  });

  it('rechaza filtros inválidos con 400', async () => {
    const res = await request(app)
      .get('/api/usuarios?rol=inventado')
      .set('Authorization', `Bearer ${adminToken}`);

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDACION');
  });

  it('actualiza datos/estado y re-hashea password si viene, sin exponer hash', async () => {
    let camposActualizados;
    mock.method(usuariosModel, 'buscarPorId', async (id) => ({
      id,
      cedula: '5555555555',
      nombre: 'Profesor Nuevo',
      correo: 'profe@correo.com',
      rol: 'profesor',
      estado: 'activo',
    }));
    mock.method(usuariosModel, 'actualizar', async (id, campos) => {
      camposActualizados = campos;
      return {
        id,
        cedula: '5555555555',
        nombre: campos.nombre ?? 'Profesor Nuevo',
        correo: 'profe@correo.com',
        rol: 'profesor',
        estado: campos.estado ?? 'activo',
      };
    });

    const res = await request(app)
      .patch('/api/usuarios/10')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nombre: 'Profesor Editado', estado: 'pendiente', password: 'NuevaClave1' });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.nombre, 'Profesor Editado');
    assert.equal(res.body.data.estado, 'pendiente');
    assert.equal(res.body.data.password_hash, undefined);
    assert.equal(camposActualizados.nombre, 'Profesor Editado');
    assert.equal(camposActualizados.estado, 'pendiente');
    assert.match(camposActualizados.password_hash, /^\$2[aby]\$12\$/);
    assert.equal(await bcrypt.compare('NuevaClave1', camposActualizados.password_hash), true);
  });

  it('devuelve 404 si intenta actualizar un usuario inexistente', async () => {
    mock.method(usuariosModel, 'buscarPorId', async () => null);

    const res = await request(app)
      .patch('/api/usuarios/999')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nombre: 'X' });

    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, 'USUARIO_NO_ENCONTRADO');
  });
});
