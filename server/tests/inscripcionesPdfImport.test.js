import './helpers/testEnv.js';
import { describe, it, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { generarToken } from './helpers/authToken.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixturePath = path.join(__dirname, 'fixtures', 'lista-inscripcion-prueba.pdf');

const { default: app } = await import('../app.js');
const { default: db } = await import('../config/db.js');
const { default: usuariosModel } = await import('../models/usuarios.model.js');
const { default: materiasModel } = await import('../models/materias.model.js');
const { default: inscripcionesModel } = await import('../models/inscripciones.model.js');

const profesorToken = generarToken({ id: 2, rol: 'profesor', cedula: '2000' });
const estudianteToken = generarToken({ id: 3, rol: 'estudiante', cedula: '3000' });

const materiaBase = {
  id: 1,
  codigo: 'MAT101',
  nombre: 'SIMULACION Y MODELOS',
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

function pdfFixture() {
  return fs.readFileSync(fixturePath);
}

describe('Importación de inscripciones desde PDF', () => {
  afterEach(() => {
    mock.restoreAll();
  });

  it('crea estudiantes pendientes e inscribe la nómina en una transacción', async () => {
    mock.method(materiasModel, 'buscarPorId', async () => materiaBase);
    const tx = mockTransaccion();
    const existentes = new Map([
      ['30222333', { id: 50, cedula: 'V-30222333', nombre: 'MARIA JOSE LOPEZ DIAZ', rol: 'estudiante', estado: 'activo' }],
      ['30333444', { id: 51, cedula: 'E-30333444', nombre: 'PEDRO RAMIREZ SOLANO', rol: 'estudiante', estado: 'activo' }],
    ]);
    const buscarMock = mock.method(
      usuariosModel,
      'buscarPorCedulaNormalizada',
      async (cedula) => {
        const digitos = String(cedula).replace(/\D/g, '');
        return existentes.get(digitos) ?? null;
      },
    );
    let siguienteId = 60;
    const crearMock = mock.method(usuariosModel, 'crear', async (datos) => {
      const usuario = { id: siguienteId++, ...datos };
      return usuario;
    });
    const buscarInscripcionMock = mock.method(
      inscripcionesModel,
      'buscarPorMateriaYEstudiante',
      async (materiaId, estudianteId) =>
        estudianteId === 51
          ? { id: 99, materia_id: materiaId, estudiante_id: estudianteId }
          : null,
    );
    const crearInscripcionMock = mock.method(inscripcionesModel, 'crear', async (datos) => ({
      id: 100 + crearInscripcionMock.mock.callCount(),
      ...datos,
    }));

    const res = await request(app)
      .post('/api/materias/1/importar/inscripciones')
      .set('Authorization', `Bearer ${profesorToken}`)
      .attach('archivo', pdfFixture(), 'lista.pdf');

    assert.equal(res.status, 200);
    assert.equal(res.body.data.creados, 3);
    assert.equal(res.body.data.inscritos, 4);
    assert.equal(res.body.data.omitidos, 1);
    assert.deepEqual(res.body.data.errores, []);
    assert.deepEqual(res.body.data.advertencias, []);
    assert.equal(res.body.data.metadata.seccion, '07S-2630-D3');
    assert.equal(buscarMock.mock.callCount(), 5);
    assert.equal(crearMock.mock.callCount(), 3);
    assert.equal(
      crearMock.mock.calls.every((llamada) => llamada.arguments[0].rol === 'estudiante'),
      true,
    );
    assert.equal(
      crearMock.mock.calls.every((llamada) => llamada.arguments[0].estado === 'pendiente'),
      true,
    );
    assert.equal(buscarInscripcionMock.mock.callCount(), 5);
    assert.equal(crearInscripcionMock.mock.callCount(), 4);
    assert.deepEqual(tx.queries, ['BEGIN', 'COMMIT']);
    assert.equal(tx.isReleased(), true);
  });

  it('es idempotente cuando todos los estudiantes ya están inscritos', async () => {
    mock.method(materiasModel, 'buscarPorId', async () => materiaBase);
    mockTransaccion();
    mock.method(usuariosModel, 'buscarPorCedulaNormalizada', async (cedula) => ({
      id: 10,
      cedula,
      nombre: 'Existente',
      rol: 'estudiante',
      estado: 'activo',
    }));
    mock.method(inscripcionesModel, 'buscarPorMateriaYEstudiante', async () => ({
      id: 20,
      materia_id: 1,
      estudiante_id: 10,
    }));
    const crearInscripcion = mock.method(inscripcionesModel, 'crear', async () => {
      throw new Error('no debería crear inscripciones');
    });

    const res = await request(app)
      .post('/api/materias/1/importar/inscripciones')
      .set('Authorization', `Bearer ${profesorToken}`)
      .attach('archivo', pdfFixture(), 'lista.pdf');

    assert.equal(res.status, 200);
    assert.deepEqual(res.body.data, {
      ...res.body.data,
      creados: 0,
      inscritos: 0,
      omitidos: 5,
      errores: [],
    });
    assert.equal(crearInscripcion.mock.callCount(), 0);
  });

  it('advierte si la materia del encabezado no coincide pero no bloquea', async () => {
    mock.method(materiasModel, 'buscarPorId', async () => ({
      ...materiaBase,
      nombre: 'Otra Materia',
    }));
    mockTransaccion();
    mock.method(usuariosModel, 'buscarPorCedulaNormalizada', async () => null);
    mock.method(usuariosModel, 'crear', async (datos) => ({ id: 10, ...datos }));
    mock.method(inscripcionesModel, 'buscarPorMateriaYEstudiante', async () => null);
    mock.method(inscripcionesModel, 'crear', async (datos) => ({ id: 20, ...datos }));

    const res = await request(app)
      .post('/api/materias/1/importar/inscripciones')
      .set('Authorization', `Bearer ${profesorToken}`)
      .attach('archivo', pdfFixture(), 'lista.pdf');

    assert.equal(res.status, 200);
    assert.equal(res.body.data.inscritos, 5);
    assert.equal(res.body.data.advertencias.length, 1);
    assert.match(res.body.data.advertencias[0], /no coincide/i);
  });

  it('rechaza el archivo y hace rollback si una cédula pertenece a un no estudiante', async () => {
    mock.method(materiasModel, 'buscarPorId', async () => materiaBase);
    const tx = mockTransaccion();
    mock.method(usuariosModel, 'buscarPorCedulaNormalizada', async (cedula) =>
      String(cedula).includes('30111222')
        ? { id: 1, cedula: 'V-30111222', nombre: 'Docente', rol: 'profesor', estado: 'activo' }
        : null,
    );
    const crearUsuario = mock.method(usuariosModel, 'crear', async () => {
      throw new Error('no debería crear usuarios');
    });
    mock.method(inscripcionesModel, 'crear', async () => {
      throw new Error('no debería crear inscripciones');
    });

    const res = await request(app)
      .post('/api/materias/1/importar/inscripciones')
      .set('Authorization', `Bearer ${profesorToken}`)
      .attach('archivo', pdfFixture(), 'lista.pdf');

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'IMPORTACION_INVALIDA');
    assert.equal(res.body.error.details[0].columna, 'cedula');
    assert.equal(crearUsuario.mock.callCount(), 0);
    assert.deepEqual(tx.queries, ['BEGIN', 'ROLLBACK']);
    assert.equal(tx.isReleased(), true);
  });

  it('rechaza un PDF inválido con ARCHIVO_INVALIDO', async () => {
    mock.method(materiasModel, 'buscarPorId', async () => materiaBase);

    const res = await request(app)
      .post('/api/materias/1/importar/inscripciones')
      .set('Authorization', `Bearer ${profesorToken}`)
      .attach('archivo', Buffer.from('no es un pdf'), 'lista.pdf');

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'ARCHIVO_INVALIDO');
  });

  it('rechaza extensiones distintas de .pdf y valida permisos', async () => {
    mock.method(materiasModel, 'buscarPorId', async () => materiaBase);

    const resExtension = await request(app)
      .post('/api/materias/1/importar/inscripciones')
      .set('Authorization', `Bearer ${profesorToken}`)
      .attach('archivo', Buffer.from('x'), 'lista.xlsx');
    assert.equal(resExtension.status, 400);
    assert.equal(resExtension.body.error.code, 'ARCHIVO_INVALIDO');

    const resEstudiante = await request(app)
      .post('/api/materias/1/importar/inscripciones')
      .set('Authorization', `Bearer ${estudianteToken}`)
      .attach('archivo', pdfFixture(), 'lista.pdf');
    assert.equal(resEstudiante.status, 403);

    mock.method(materiasModel, 'buscarPorId', async () => ({
      ...materiaBase,
      profesor_id: 99,
    }));
    const resAjeno = await request(app)
      .post('/api/materias/1/importar/inscripciones')
      .set('Authorization', `Bearer ${profesorToken}`)
      .attach('archivo', pdfFixture(), 'lista.pdf');
    assert.equal(resAjeno.status, 403);
  });
});
