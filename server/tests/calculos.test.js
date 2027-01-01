import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  notaEvalEscala,
  notaCorte,
  notaFinal,
  esRI,
  resultadoFinalCortes,
  resumenAsistencia,
} from '../utils/calculos.js';

describe('Cálculos de notas y asistencia', () => {
  it('calcula 3 evaluaciones 7.5/7.5/10 (total 25 del corte) con notas 15, 10, 18 sobre 20 => 14.7', () => {
    const resultado = notaCorte(
      [
        { calificacion_obtenida: 15, nota_maxima: 20, ponderacion: 7.5 },
        { calificacion_obtenida: 10, nota_maxima: 20, ponderacion: 7.5 },
        { calificacion_obtenida: 18, nota_maxima: 20, ponderacion: 10 },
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
        { calificacion_obtenida: 15, nota_maxima: 20, ponderacion: 7.5 },
        { calificacion_obtenida: 10, nota_maxima: 20, ponderacion: 7.5 },
        { calificacion_obtenida: null, nota_maxima: 20, ponderacion: 10 },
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
      [{ calificacion_obtenida: null, nota_maxima: 20, ponderacion: 25 }],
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

  it('reproduce la nota final del acta provisional del ejemplo (fila 13 => 14.27)', () => {
    const cortes = [
      {
        numero_corte: 1,
        ponderacion_corte: 25,
        nota_corte: notaCorte(
          [
            { calificacion_obtenida: 17, nota_maxima: 20, ponderacion: 5 },
            { calificacion_obtenida: 16, nota_maxima: 20, ponderacion: 5 },
            { calificacion_obtenida: 19.8, nota_maxima: 20, ponderacion: 15 },
          ],
          20,
        ).nota,
      },
      {
        numero_corte: 2,
        ponderacion_corte: 25,
        nota_corte: notaCorte(
          [
            { calificacion_obtenida: 0, nota_maxima: 20, ponderacion: 15 },
            { calificacion_obtenida: 18, nota_maxima: 20, ponderacion: 10 },
          ],
          20,
        ).nota,
      },
      {
        numero_corte: 3,
        ponderacion_corte: 25,
        nota_corte: notaCorte(
          [
            { calificacion_obtenida: 19, nota_maxima: 20, ponderacion: 15 },
            { calificacion_obtenida: 0, nota_maxima: 20, ponderacion: 10 },
          ],
          20,
        ).nota,
      },
      {
        numero_corte: 4,
        ponderacion_corte: 25,
        nota_corte: notaCorte(
          [
            { calificacion_obtenida: 20, nota_maxima: 20, ponderacion: 15 },
            { calificacion_obtenida: 20, nota_maxima: 20, ponderacion: 10 },
          ],
          20,
        ).nota,
      },
    ];
    assert.deepEqual(
      cortes.map((corte) => corte.nota_corte),
      [18.48, 7.2, 11.4, 20],
    );
    const resultado = resultadoFinalCortes(cortes, 20);
    assert.equal(resultado.nota_final, 14.27);
    assert.equal(resultado.es_ri, false);
    assert.equal(resultado.estado_final, null);
  });

  it('marca RI cuando el corte 4 queda por debajo del 50% de la escala', () => {
    const cortes = [
      { numero_corte: 1, nota_corte: 18, ponderacion_corte: 25 },
      { numero_corte: 2, nota_corte: 17, ponderacion_corte: 25 },
      { numero_corte: 3, nota_corte: 19, ponderacion_corte: 25 },
      { numero_corte: 4, nota_corte: 9.5, ponderacion_corte: 25 },
    ];
    assert.equal(esRI(cortes, 20), true);
    assert.deepEqual(resultadoFinalCortes(cortes, 20), {
      nota_final: 15.88,
      es_ri: true,
      estado_final: 'RI',
    });
    assert.equal(esRI([...cortes.slice(0, 3), { numero_corte: 4, nota_corte: 10, ponderacion_corte: 25 }], 20), false);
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
