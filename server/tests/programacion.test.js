import './helpers/testEnv.js';
import { describe, it, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { generarToken } from './helpers/authToken.js';

const { default: app } = await import('../app.js');
const { default: db } = await import('../config/db.js');
const { default: materiasModel } = await import('../models/materias.model.js');
const { default: inscripcionesModel } = await import('../models/inscripciones.model.js');
const { default: programacionModel } = await import('../models/programacion.model.js');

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

function programacionBase(overrides = {}) {
  const cortes = [1, 2, 3, 4].map((numero) => ({
    numero_corte: numero,
    nombre_corte: `Corte ${numero}`,
    ponderacion_corte: 25,
    temas: [
      {
        titulo: `Tema ${numero}`,
        descripcion: `Descripción ${numero}`,
        orden: 1,
      },
    ],
    evaluaciones: [
      {
        titulo: `Evaluación ${numero}`,
        ponderacion: 25,
        nota_maxima: 20,
        tema_titulos: [`Tema ${numero}`],
      },
    ],
  }));
  return { cortes, ...overrides };
}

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

function mockGuardarNuevo() {
  mock.method(materiasModel, 'buscarPorId', async () => materiaBase);
  const tx = mockTransaccion();
  let corteId = 10;
  let temaId = 100;
  let evaluacionId = 200;
  mock.method(programacionModel, 'buscarCortesPorMateria', async () => []);
  mock.method(programacionModel, 'buscarTemasPorMateria', async () => []);
  mock.method(programacionModel, 'buscarEvaluacionesPorMateria', async () => []);
  mock.method(programacionModel, 'crearCorte', async (datos) => {
    corteId += 1;
    return { id: corteId, ...datos };
  });
  mock.method(programacionModel, 'crearTema', async (datos) => {
    temaId += 1;
    return { id: temaId, ...datos };
  });
  mock.method(programacionModel, 'crearEvaluacion', async (datos) => {
    evaluacionId += 1;
    return { id: evaluacionId, ...datos };
  });
  mock.method(programacionModel, 'reemplazarTemasEvaluacion', async () => {});
  return tx;
}

describe('Programación de la materia', () => {
  afterEach(() => {
    mock.restoreAll();
  });

  it('rechaza suma de ponderaciones de cortes distinta de 100', async () => {
    mock.method(materiasModel, 'buscarPorId', async () => materiaBase);
    const body = programacionBase();
    body.cortes[0].ponderacion_corte = 20;

    const res = await request(app)
      .put('/api/materias/1/programacion')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send(body);

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDACION');
  });

  it('rechaza evaluaciones del corte que no suman la ponderación del corte (25)', async () => {
    mock.method(materiasModel, 'buscarPorId', async () => materiaBase);
    const body = programacionBase();
    body.cortes[0].evaluaciones = [
      { titulo: 'Parcial 1', ponderacion: 10, nota_maxima: 20, tema_ids: [] },
      { titulo: 'Parcial 2', ponderacion: 10, nota_maxima: 20, tema_ids: [] },
    ];

    const res = await request(app)
      .put('/api/materias/1/programacion')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send(body);

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDACION');
    assert.ok(
      res.body.error.details.some((detalle) =>
        detalle.message.includes('deben sumar 25'),
      ),
    );
  });

  it('rechaza una evaluación que supera la ponderación de su corte (30 en corte de 25)', async () => {
    mock.method(materiasModel, 'buscarPorId', async () => materiaBase);
    const body = programacionBase();
    body.cortes[0].evaluaciones = [
      { titulo: 'Parcial 1', ponderacion: 30, nota_maxima: 20, tema_ids: [] },
    ];

    const res = await request(app)
      .put('/api/materias/1/programacion')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send(body);

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDACION');
    assert.ok(
      res.body.error.details.some((detalle) =>
        detalle.message.includes('no puede superar la ponderación del corte'),
      ),
    );
  });

  it('rechaza una programación con 3 cortes', async () => {
    mock.method(materiasModel, 'buscarPorId', async () => materiaBase);
    const body = programacionBase();
    body.cortes = body.cortes.slice(0, 3);

    const res = await request(app)
      .put('/api/materias/1/programacion')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send(body);

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDACION');
  });

  it('devuelve 403 a un profesor ajeno', async () => {
    mock.method(materiasModel, 'buscarPorId', async () => ({
      ...materiaBase,
      profesor_id: 99,
    }));

    const res = await request(app)
      .put('/api/materias/1/programacion')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send(programacionBase());

    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, 'SIN_PERMISO');
  });

  it('guarda programación nueva y vincula evaluaciones por título de tema', async () => {
    const tx = mockGuardarNuevo();

    const res = await request(app)
      .put('/api/materias/1/programacion')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send(programacionBase());

    assert.equal(res.status, 200);
    assert.equal(res.body.data.cortes.length, 4);
    assert.equal(res.body.data.cortes[0].temas[0].id, 101);
    assert.deepEqual(res.body.data.cortes[0].evaluaciones[0].tema_ids, [101]);
    assert.deepEqual(tx.queries, ['BEGIN', 'COMMIT']);
    assert.equal(tx.isReleased(), true);
  });

  it('actualiza conservando IDs de cortes, temas y evaluaciones', async () => {
    mock.method(materiasModel, 'buscarPorId', async () => materiaBase);
    mockTransaccion();

    const cortesExistentes = [1, 2, 3, 4].map((numero) => ({
      id: 10 + numero,
      materia_id: 1,
      numero_corte: numero,
      nombre_corte: `Corte ${numero}`,
      ponderacion_corte: 25,
    }));
    const temasExistentes = [1, 2, 3, 4].map((numero) => ({
      id: 100 + numero,
      corte_id: 10 + numero,
      titulo: `Tema ${numero}`,
      descripcion: `Descripción ${numero}`,
      orden: 1,
    }));
    const evaluacionesExistentes = [1, 2, 3, 4].map((numero) => ({
      id: 200 + numero,
      corte_id: 10 + numero,
      titulo: `Evaluación ${numero}`,
      ponderacion: 25,
      nota_maxima: 20,
    }));

    mock.method(programacionModel, 'buscarCortesPorMateria', async () => cortesExistentes);
    mock.method(programacionModel, 'buscarTemasPorMateria', async () => temasExistentes);
    mock.method(programacionModel, 'buscarEvaluacionesPorMateria', async () => evaluacionesExistentes);
    const actualizarCorte = mock.method(programacionModel, 'actualizarCorte', async (id, datos) => ({
      id,
      ...datos,
    }));
    const crearCorte = mock.method(programacionModel, 'crearCorte', async () => {
      throw new Error('no debería crear cortes');
    });
    mock.method(programacionModel, 'desplazarOrdenesTemas', async () => {});
    mock.method(programacionModel, 'actualizarTema', async (id, datos) => ({ id, ...datos }));
    mock.method(programacionModel, 'actualizarEvaluacion', async (id, datos) => ({ id, ...datos }));
    mock.method(programacionModel, 'reemplazarTemasEvaluacion', async () => {});
    const eliminarTema = mock.method(programacionModel, 'eliminarTema', async () => {
      throw new Error('no debería eliminar temas');
    });
    const eliminarEvaluacion = mock.method(programacionModel, 'eliminarEvaluacion', async () => {
      throw new Error('no debería eliminar evaluaciones');
    });

    const body = {
      cortes: cortesExistentes.map((corte, indice) => ({
        id: corte.id,
        numero_corte: corte.numero_corte,
        nombre_corte: indice === 0 ? 'Corte 1 actualizado' : corte.nombre_corte,
        ponderacion_corte: 25,
        temas: [
          {
            id: temasExistentes[indice].id,
            titulo: temasExistentes[indice].titulo,
            descripcion: temasExistentes[indice].descripcion,
            orden: 1,
          },
        ],
        evaluaciones: [
          {
            id: evaluacionesExistentes[indice].id,
            titulo: evaluacionesExistentes[indice].titulo,
            ponderacion: 25,
            nota_maxima: 20,
            tema_ids: [temasExistentes[indice].id],
          },
        ],
      })),
    };

    const res = await request(app)
      .put('/api/materias/1/programacion')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send(body);

    assert.equal(res.status, 200);
    assert.deepEqual(
      res.body.data.cortes.map((corte) => corte.id),
      [11, 12, 13, 14],
    );
    assert.equal(res.body.data.cortes[0].nombre_corte, 'Corte 1 actualizado');
    assert.equal(res.body.data.cortes[0].temas[0].id, 101);
    assert.equal(res.body.data.cortes[0].evaluaciones[0].id, 201);
    assert.equal(actualizarCorte.mock.callCount(), 4);
    assert.equal(crearCorte.mock.callCount(), 0);
    assert.equal(eliminarTema.mock.callCount(), 0);
    assert.equal(eliminarEvaluacion.mock.callCount(), 0);
  });

  it('devuelve 409 al eliminar una evaluación con calificaciones asociadas', async () => {
    mock.method(materiasModel, 'buscarPorId', async () => materiaBase);
    const tx = mockTransaccion();

    const cortesExistentes = [1, 2, 3, 4].map((numero) => ({
      id: 10 + numero,
      materia_id: 1,
      numero_corte: numero,
      nombre_corte: `Corte ${numero}`,
      ponderacion_corte: 25,
    }));
    const evaluacionesExistentes = [1, 2, 3, 4].map((numero) => ({
      id: 200 + numero,
      corte_id: 10 + numero,
      titulo: `Evaluación ${numero}`,
      ponderacion: 25,
      nota_maxima: 20,
    }));

    mock.method(programacionModel, 'buscarCortesPorMateria', async () => cortesExistentes);
    mock.method(programacionModel, 'buscarTemasPorMateria', async () => []);
    mock.method(programacionModel, 'buscarEvaluacionesPorMateria', async () => evaluacionesExistentes);
    mock.method(programacionModel, 'actualizarCorte', async (id, datos) => ({ id, ...datos }));
    mock.method(programacionModel, 'crearEvaluacion', async (datos) => ({ id: 999, ...datos }));
    mock.method(programacionModel, 'reemplazarTemasEvaluacion', async () => {});
    mock.method(programacionModel, 'contarCalificacionesEvaluacion', async (id) =>
      id === 201 ? 2 : 0,
    );
    mock.method(programacionModel, 'eliminarEvaluacion', async () => {
      throw new Error('no debería eliminar evaluación con notas');
    });

    const body = {
      cortes: cortesExistentes.map((corte, indice) => ({
        id: corte.id,
        numero_corte: corte.numero_corte,
        nombre_corte: corte.nombre_corte,
        ponderacion_corte: 25,
        temas: [],
        evaluaciones:
          indice === 0
            ? [
                {
                  titulo: 'Nueva evaluación',
                  ponderacion: 25,
                  nota_maxima: 20,
                  tema_ids: [],
                },
              ]
            : [
                {
                  id: evaluacionesExistentes[indice].id,
                  titulo: evaluacionesExistentes[indice].titulo,
                  ponderacion: 25,
                  nota_maxima: 20,
                  tema_ids: [],
                },
              ],
      })),
    };

    const res = await request(app)
      .put('/api/materias/1/programacion')
      .set('Authorization', `Bearer ${profesorToken}`)
      .send(body);

    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, 'EVALUACION_CON_CALIFICACIONES');
    assert.deepEqual(tx.queries, ['BEGIN', 'ROLLBACK']);
    assert.equal(tx.isReleased(), true);
  });

  it('devuelve el árbol completo de programación al leer', async () => {
    mock.method(materiasModel, 'buscarPorId', async () => materiaBase);
    mock.method(inscripcionesModel, 'buscarPorMateriaYEstudiante', async () => ({
      id: 50,
      materia_id: 1,
      estudiante_id: 3,
    }));
    mock.method(programacionModel, 'buscarCortesPorMateria', async () => [
      { id: 11, materia_id: 1, numero_corte: 1, nombre_corte: 'Corte 1', ponderacion_corte: 25 },
    ]);
    mock.method(programacionModel, 'buscarTemasPorMateria', async () => [
      { id: 101, corte_id: 11, titulo: 'Tema A', descripcion: null, orden: 1 },
      { id: 102, corte_id: 11, titulo: 'Tema B', descripcion: null, orden: 2 },
    ]);
    mock.method(programacionModel, 'buscarEvaluacionesPorMateria', async () => [
      { id: 201, corte_id: 11, titulo: 'Parcial', ponderacion: 25, nota_maxima: 20 },
    ]);
    mock.method(programacionModel, 'buscarEvaluacionTemasPorMateria', async () => [
      { evaluacion_id: 201, tema_id: 101 },
      { evaluacion_id: 201, tema_id: 102 },
    ]);

    const res = await request(app)
      .get('/api/materias/1/programacion')
      .set('Authorization', `Bearer ${estudianteToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.cortes.length, 1);
    assert.equal(res.body.data.cortes[0].temas.length, 2);
    assert.deepEqual(res.body.data.cortes[0].evaluaciones[0].tema_ids, [101, 102]);
  });

  it('un estudiante no inscrito no puede leer la programación', async () => {
    mock.method(materiasModel, 'buscarPorId', async () => materiaBase);
    mock.method(inscripcionesModel, 'buscarPorMateriaYEstudiante', async () => null);

    const res = await request(app)
      .get('/api/materias/1/programacion')
      .set('Authorization', `Bearer ${estudianteToken}`);

    assert.equal(res.status, 403);
  });

  it('solo admin o profesor dueño pueden guardar programación', async () => {
    const resEstudiante = await request(app)
      .put('/api/materias/1/programacion')
      .set('Authorization', `Bearer ${estudianteToken}`)
      .send(programacionBase());
    assert.equal(resEstudiante.status, 403);

    mockGuardarNuevo();
    const resAdmin = await request(app)
      .put('/api/materias/1/programacion')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(programacionBase());
    assert.equal(resAdmin.status, 200);
  });
});
