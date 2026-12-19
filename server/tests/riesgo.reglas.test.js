import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { evaluarRiesgo, DEFAULTS_RIESGO } from '../services/riesgo.reglas.js';
import { resumenAsistencia } from '../utils/calculos.js';

const materia = {
  escala_maxima: 20,
  nota_aprobatoria: 10,
  porcentaje_min_asistencia: 75,
  max_ausencias: 4,
};

function tipos(resultado) {
  return resultado.motivos.map((m) => m.tipo);
}

describe('Reglas puras de riesgo', () => {
  it('usa los umbrales por defecto del playbook', () => {
    assert.equal(DEFAULTS_RIESGO.nota_aprobatoria, 10);
    assert.equal(DEFAULTS_RIESGO.max_ausencias, 4);
    assert.equal(DEFAULTS_RIESGO.porcentaje_min_asistencia, 75);
    assert.equal(DEFAULTS_RIESGO.min_evaluaciones_bajas, 2);
  });

  it('R1: promedio 8.5 (< 10) genera bajo_rendimiento alta y requiere tutoría', () => {
    const resultado = evaluarRiesgo({
      notaCorte: 8.5,
      evaluaciones: [{ evaluacion_id: 1, nota_eval_20: 8.5, tema_ids: [101] }],
      ausencias: 0,
      porcentajeAsistencia: 100,
      materia,
    });

    assert.equal(resultado.requiereTutoria, true);
    assert.equal(resultado.severidad, 'alta');
    const motivo = resultado.motivos.find((m) => m.tipo === 'bajo_rendimiento');
    assert.ok(motivo);
    assert.equal(motivo.regla, 'R1');
    assert.equal(motivo.severidad, 'alta');
    assert.match(motivo.mensaje, /8\.50\/20/);
    assert.deepEqual(resultado.temasSugeridosIds, [101]);
  });

  it('R2: promedio 11 con 2 evaluaciones < 10 genera bajo_rendimiento media y tutoría', () => {
    const resultado = evaluarRiesgo({
      notaCorte: 11,
      evaluaciones: [
        { evaluacion_id: 1, nota_eval_20: 7, tema_ids: [101] },
        { evaluacion_id: 2, nota_eval_20: 9, tema_ids: [102] },
        { evaluacion_id: 3, nota_eval_20: 17, tema_ids: [103] },
      ],
      ausencias: 0,
      porcentajeAsistencia: 100,
      materia,
    });

    assert.equal(resultado.requiereTutoria, true);
    assert.equal(resultado.severidad, 'media');
    const motivo = resultado.motivos.find((m) => m.tipo === 'bajo_rendimiento');
    assert.ok(motivo);
    assert.equal(motivo.regla, 'R2');
    assert.equal(motivo.severidad, 'media');
    assert.deepEqual(resultado.temasSugeridosIds, [101, 102]);
  });

  it('R2 no se dispara con 1 evaluación baja y promedio >= 10', () => {
    const resultado = evaluarRiesgo({
      notaCorte: 12,
      evaluaciones: [
        { evaluacion_id: 1, nota_eval_20: 8, tema_ids: [101] },
        { evaluacion_id: 2, nota_eval_20: 14, tema_ids: [102] },
        { evaluacion_id: 3, nota_eval_20: 14, tema_ids: [103] },
      ],
      ausencias: 0,
      porcentajeAsistencia: 100,
      materia,
    });

    assert.equal(resultado.requiereTutoria, false);
    assert.equal(resultado.motivos.length, 0);
    assert.equal(resultado.severidad, null);
    assert.deepEqual(resultado.temasSugeridosIds, []);
  });

  it('R3: 2 y 3 ausencias generan inasistencia media + tutoría', () => {
    for (const ausencias of [2, 3]) {
      const resultado = evaluarRiesgo({
        notaCorte: 15,
        evaluaciones: [],
        ausencias,
        porcentajeAsistencia: 80,
        materia,
        temasCorteIds: [201, 202],
      });

      assert.equal(resultado.requiereTutoria, true);
      assert.equal(resultado.severidad, 'media');
      const motivo = resultado.motivos.find((m) => m.tipo === 'inasistencia');
      assert.ok(motivo);
      assert.equal(motivo.regla, 'R3');
      assert.equal(motivo.severidad, 'media');
      assert.match(motivo.mensaje, new RegExp(`${ausencias} ausencias`));
      assert.deepEqual(resultado.temasSugeridosIds, [201, 202]);
    }
  });

  it('R3b: 4 ausencias genera inasistencia alta + tutoría', () => {
    const resultado = evaluarRiesgo({
      notaCorte: 15,
      evaluaciones: [],
      ausencias: 4,
      porcentajeAsistencia: 50,
      materia,
    });

    assert.equal(resultado.requiereTutoria, true);
    assert.equal(resultado.severidad, 'alta');
    const motivo = resultado.motivos.find((m) => m.tipo === 'inasistencia');
    assert.equal(motivo.regla, 'R3b');
    assert.equal(motivo.severidad, 'alta');
    assert.match(motivo.mensaje, /4 ausencias/);
  });

  it('R3b: alerta_manual_asistencia=true genera alta aunque haya 0 ausencias', () => {
    const resultado = evaluarRiesgo({
      notaCorte: 16,
      evaluaciones: [],
      ausencias: 0,
      porcentajeAsistencia: 100,
      hayAlertaManual: true,
      materia,
    });

    assert.equal(resultado.requiereTutoria, true);
    assert.equal(resultado.severidad, 'alta');
    const motivo = resultado.motivos.find((m) => m.tipo === 'inasistencia');
    assert.equal(motivo.regla, 'R3b');
    assert.equal(motivo.severidad, 'alta');
    assert.match(motivo.mensaje, /Alerta manual/);
  });

  it('R3: los justificados no suman ausencias', () => {
    const asistencias = [
      { estado: 'presente' },
      { estado: 'presente' },
      { estado: 'presente' },
      { estado: 'justificado' },
      { estado: 'justificado' },
    ];
    const resumen = resumenAsistencia(asistencias);
    assert.equal(resumen.ausencias, 0);
    assert.equal(resumen.porcentaje, 100);

    const resultado = evaluarRiesgo({
      notaCorte: 16,
      evaluaciones: [],
      ausencias: resumen.ausencias,
      porcentajeAsistencia: resumen.porcentaje,
      materia,
    });

    assert.equal(resultado.requiereTutoria, false);
    assert.equal(resultado.motivos.length, 0);
  });

  it('R3: porcentaje de asistencia bajo el mínimo dispara inasistencia media', () => {
    const resultado = evaluarRiesgo({
      notaCorte: 15,
      evaluaciones: [],
      ausencias: 1,
      porcentajeAsistencia: 70,
      materia,
    });

    assert.equal(resultado.requiereTutoria, true);
    assert.equal(resultado.severidad, 'media');
    const motivo = resultado.motivos.find((m) => m.tipo === 'inasistencia');
    assert.equal(motivo.regla, 'R3');
    assert.match(motivo.mensaje, /70%/);
  });

  it('R3c: 1 ausencia + R1 genera severidad alta combinada', () => {
    const resultado = evaluarRiesgo({
      notaCorte: 8,
      evaluaciones: [{ evaluacion_id: 1, nota_eval_20: 8, tema_ids: [101] }],
      ausencias: 1,
      porcentajeAsistencia: 90,
      materia,
    });

    assert.equal(resultado.requiereTutoria, true);
    assert.equal(resultado.severidad, 'alta');
    assert.deepEqual(tipos(resultado).sort(), ['bajo_rendimiento', 'inasistencia']);
    const inasistencia = resultado.motivos.find((m) => m.tipo === 'inasistencia');
    assert.equal(inasistencia.regla, 'R3c');
    assert.equal(inasistencia.severidad, 'alta');
  });

  it('sin riesgo: promedio 15 y 0 ausencias no genera motivos ni tutoría', () => {
    const resultado = evaluarRiesgo({
      notaCorte: 15,
      evaluaciones: [{ evaluacion_id: 1, nota_eval_20: 15, tema_ids: [101] }],
      ausencias: 0,
      porcentajeAsistencia: 100,
      materia,
    });

    assert.equal(resultado.requiereTutoria, false);
    assert.equal(resultado.severidad, null);
    assert.deepEqual(resultado.motivos, []);
    assert.deepEqual(resultado.temasSugeridosIds, []);
  });

  it('R1 sin evaluaciones bajas usa los temas del corte como respaldo', () => {
    const resultado = evaluarRiesgo({
      notaCorte: 9,
      evaluaciones: [],
      ausencias: 0,
      porcentajeAsistencia: 100,
      materia,
      temasCorteIds: [301, 302, 301],
    });

    assert.equal(resultado.requiereTutoria, true);
    assert.deepEqual(resultado.temasSugeridosIds, [301, 302]);
  });
});
