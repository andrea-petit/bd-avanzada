import './helpers/testEnv.js';
import { describe, it, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';

const { default: app } = await import('../app.js');
const { default: usuariosModel } = await import('../models/usuarios.model.js');

const usuarioPendiente = {
  id: 7,
  cedula: '1234567890',
  nombre: 'Ana Estudiante',
  correo: null,
  rol: 'estudiante',
  estado: 'pendiente',
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

describe('Auth', () => {
  afterEach(() => {
    mock.restoreAll();
  });

  it('activa una cuenta pendiente y guarda hash bcrypt costo 12', async () => {
    let hashGuardado;
    mock.method(usuariosModel, 'buscarPorCedula', async () => usuarioPendiente);
    mock.method(usuariosModel, 'activarCuenta', async (id, datos) => {
      hashGuardado = datos.password_hash;
      return {
        ...usuarioPendiente,
        id,
        correo: datos.correo,
        estado: 'activo',
      };
    });

    const res = await request(app).post('/api/auth/activar').send({
      cedula: '1234567890',
      correo: 'Ana@Correo.com',
      password: 'Secreta123',
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.ok, true);
    assert.equal(res.body.data.estado, 'activo');
    assert.equal(res.body.data.correo, 'ana@correo.com');
    assert.equal(res.body.data.password_hash, undefined);
    assert.match(hashGuardado, /^\$2[aby]\$12\$/);
    assert.equal(await bcrypt.compare('Secreta123', hashGuardado), true);
  });

  it('devuelve 404 si la cédula no está en la nómina', async () => {
    mock.method(usuariosModel, 'buscarPorCedula', async () => null);

    const res = await request(app).post('/api/auth/activar').send({
      cedula: '0000000000',
      correo: 'nadie@correo.com',
      password: 'Secreta123',
    });

    assert.equal(res.status, 404);
    assert.equal(res.body.ok, false);
    assert.equal(res.body.error.code, 'NO_EN_NOMINA');
  });

  it('devuelve 409 si la cuenta ya está activa', async () => {
    mock.method(usuariosModel, 'buscarPorCedula', async () => ({
      ...usuarioPendiente,
      estado: 'activo',
    }));

    const res = await request(app).post('/api/auth/activar').send({
      cedula: '1234567890',
      correo: 'ana@correo.com',
      password: 'Secreta123',
    });

    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, 'CUENTA_ACTIVA');
  });

  it('devuelve 409 si el correo pre-cargado no coincide (case-insensitive)', async () => {
    mock.method(usuariosModel, 'buscarPorCedula', async () => ({
      ...usuarioPendiente,
      correo: 'institucional@correo.com',
    }));

    const res = await request(app).post('/api/auth/activar').send({
      cedula: '1234567890',
      correo: 'otro@correo.com',
      password: 'Secreta123',
    });

    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, 'CORREO_NO_COINCIDE');
  });

  it('rechaza login de cuenta pendiente con 401 genérico', async () => {
    mock.method(usuariosModel, 'buscarPorIdentificador', async () => ({
      ...usuarioPendiente,
      password_hash: await bcrypt.hash('Secreta123', 4),
    }));

    const res = await request(app).post('/api/auth/login').send({
      identificador: '1234567890',
      password: 'Secreta123',
    });

    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, 'CREDENCIALES_INVALIDAS');
    assert.equal(res.body.error.message, 'Credenciales inválidas');
  });

  it('rechaza login con contraseña incorrecta con 401 genérico', async () => {
    mock.method(usuariosModel, 'buscarPorIdentificador', async () => ({
      ...usuarioPendiente,
      estado: 'activo',
      correo: 'ana@correo.com',
      password_hash: await bcrypt.hash('Correcta123', 4),
    }));

    const res = await request(app).post('/api/auth/login').send({
      identificador: 'ana@correo.com',
      password: 'Incorrecta123',
    });

    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, 'CREDENCIALES_INVALIDAS');
  });

  it('hace login y devuelve token HS256 con { sub, rol, cedula }', async () => {
    const password_hash = await bcrypt.hash('Secreta123', 4);
    mock.method(usuariosModel, 'buscarPorIdentificador', async () => ({
      ...usuarioPendiente,
      correo: 'ana@correo.com',
      estado: 'activo',
      password_hash,
    }));

    const res = await request(app).post('/api/auth/login').send({
      identificador: 'ana@correo.com',
      password: 'Secreta123',
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.ok, true);
    assert.equal(typeof res.body.data.token, 'string');
    assert.equal(res.body.data.usuario.password_hash, undefined);
    assert.deepEqual(res.body.data.usuario, {
      id: 7,
      cedula: '1234567890',
      nombre: 'Ana Estudiante',
      correo: 'ana@correo.com',
      rol: 'estudiante',
    });

    const decoded = jwt.verify(res.body.data.token, process.env.JWT_SECRET, {
      algorithms: ['HS256'],
    });
    assert.equal(decoded.sub, 7);
    assert.equal(decoded.rol, 'estudiante');
    assert.equal(decoded.cedula, '1234567890');
    assert.equal(jwt.decode(res.body.data.token, { complete: true }).header.alg, 'HS256');
  });

  it('devuelve 401 con token inválido en /auth/me', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer token-invalido');

    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, 'TOKEN_INVALIDO');
  });

  it('devuelve 401 sin token en /auth/me', async () => {
    const res = await request(app).get('/api/auth/me');
    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, 'NO_AUTENTICADO');
  });

  it('devuelve el usuario actual en /auth/me con token válido', async () => {
    mock.method(usuariosModel, 'buscarPorId', async (id) => ({
      ...usuarioPendiente,
      id,
      correo: 'ana@correo.com',
      estado: 'activo',
    }));

    const token = jwt.sign(
      { sub: 7, rol: 'estudiante', cedula: '1234567890' },
      process.env.JWT_SECRET,
      { algorithm: 'HS256', expiresIn: '1h' },
    );

    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.id, 7);
    assert.equal(res.body.data.estado, 'activo');
    assert.equal(res.body.data.password_hash, undefined);
  });
});
