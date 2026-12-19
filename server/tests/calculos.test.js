import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  notaEvalEscala,
  notaCorte,
  notaFinal,
  resumenAsistencia,
} from '../utils/calculos.js';

describe('Cálculos de notas y asistencia', () => {
  it('calcula 3 evaluaciones 30/30/40 con notas 15, 10, 18 sobre 20 => 14.7', () => {
    const resultado = notaCorte(
      [
        { calificacion_obtenida: 15, nota_maxima: 20, ponderacion: 30 },
        { calificacion_obtenida: 10, nota_maxima: 20, ponderacion: 30 },
        { calificacion_obtenida: 18, nota_maxima: 20, ponderacion: 40 },
      ],
      20,
    );
    assert.equal(resultado.nota, 14.7);
    assert.equal(resultado.completa, true);
    assert.equal(resultado.evaluacionesCalificadas, 3);
  });

  it('normaliza una evaluación con nota_maxima 10 y calificación 8 a escala 20 => 16', () => {
    assert.equal(notaEvalEscala(8, 10, 20), 16);
  });

  it('calcula promedio parcial normalizado por ponderaciones calificadas', () => {
    // Evaluaciones con ponderaciones 30, 30 y 40; solo las dos primeras calificadas.
    const resultado = notaCorte(
      [
        { calificacion_obtenida: 15, nota_maxima: 20, ponderacion: 30 },
        { calificacion_obtenida: 10, nota_maxima: 20, ponderacion: 30 },
        { calificacion_obtenida: null, nota_maxima: 20, ponderacion: 40 },
      ],
      20,
    );
    // (15*30 + 10*30) / (30+30) = 750/60 = 12.5
    assert.equal(resultado.nota, 12.5);
    assert.equal(resultado.completa, false);
    assert.equal(resultado.evaluacionesCalificadas, 2);
  });

  it('devuelve nota null si no hay evaluaciones calificadas', () => {
    const resultado = notaCorte(
      [{ calificacion_obtenida: null, nota_maxima: 20, ponderacion: 100 }],
      20,
    );
    assert.equal(resultado.nota, null);
    assert.equal(resultado.completa, false);
    assert.equal(resultado.evaluacionesCalificadas, 0);
  });

  it('calcula nota final con 4 cortes de notas 12, 8, 15, 10 => 11.25', () => {
    const resultado = notaFinal([
      { nota_corte: 12, ponderacion_corte: 25 },
      { nota_corte: 8, ponderacion_corte: 25 },
      { nota_corte: 15, ponderacion_corte: 25 },
      { nota_corte: 10, ponderacion_corte: 25 },
    ]);
    assert.equal(resultado, 11.25);
  });

  it('calcula nota final ignorando cortes sin nota y normalizando', () => {
    const resultado = notaFinal([
      { nota_corte: 10, ponderacion_corte: 25 },
      { nota_corte: null, ponderacion_corte: 25 },
    ]);
    assert.equal(resultado, 10);
  });

  it('resumen de asistencia: 6 presentes, 2 ausentes, 1 justificado => 75% y 2 ausencias', () => {
    const asistencias = [
      ...Array.from({ length: 6 }, () => ({ estado: 'presente' })),
      ...Array.from({ length: 2 }, () => ({ estado: 'ausente' })),
      { estado: 'justificado' },
    ];
    const resumen = resumenAsistencia(asistencias);
    assert.equal(resumen.porcentaje, 75);
    assert.equal(resumen.ausencias, 2);
    assert.equal(resumen.presentes, 6);
    assert.equal(resumen.ausentes, 2);
    assert.equal(resumen.justificados, 1);
  });

  it('porcentaje de asistencia es 100 cuando no hay clases consideradas', () => {
    const resumen = resumenAsistencia([{ estado: 'justificado' }]);
    assert.equal(resumen.porcentaje, 100);
    assert.equal(resumen.ausencias, 0);
  });
});
