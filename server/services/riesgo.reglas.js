const ORDEN_SEVERIDAD = { baja: 1, media: 2, alta: 3 };

export const DEFAULTS_RIESGO = {
  escala_maxima: 20,
  nota_aprobatoria: 10,
  porcentaje_min_asistencia: 75,
  max_ausencias: 4,
  min_evaluaciones_bajas: 2,
};

function esNumero(valor) {
  return valor !== null && valor !== undefined && valor !== '' && Number.isFinite(Number(valor));
}

function mayorSeveridad(actual, candidata) {
  if (!actual) return candidata;
  if (!candidata) return actual;
  return ORDEN_SEVERIDAD[candidata] > ORDEN_SEVERIDAD[actual] ? candidata : actual;
}

function unicos(ids) {
  const resultado = [];
  const vistos = new Set();
  for (const id of ids) {
    if (id === null || id === undefined) continue;
    const numero = Number(id);
    if (!Number.isFinite(numero) || vistos.has(numero)) continue;
    vistos.add(numero);
    resultado.push(numero);
  }
  return resultado;
}

/**
 * Evalúa las reglas de riesgo académico para una inscripción y un corte.
 *
 * Entrada:
 * - notaCorte: número | null (escala de la materia)
 * - evaluaciones: [{ evaluacion_id?, nota_eval_20, tema_ids? }]
 * - ausencias: número de ausencias injustificadas (justificados no cuentan)
 * - porcentajeAsistencia: 0..100
 * - hayAlertaManual: boolean
 * - materia: { escala_maxima, nota_aprobatoria, porcentaje_min_asistencia, max_ausencias, min_evaluaciones_bajas? }
 * - temasCorteIds: ids de temas del corte (fallback para tutoría sugerida)
 *
 * Salida: { motivos, severidad, requiereTutoria, temasSugeridosIds }
 * Cada motivo: { regla, tipo, severidad, mensaje }
 */
export function evaluarRiesgo({
  notaCorte = null,
  evaluaciones = [],
  ausencias = 0,
  porcentajeAsistencia = 100,
  hayAlertaManual = false,
  materia = {},
  temasCorteIds = [],
} = {}) {
  const escalaMaxima = Number(materia.escala_maxima ?? DEFAULTS_RIESGO.escala_maxima);
  const notaAprobatoria = Number(materia.nota_aprobatoria ?? DEFAULTS_RIESGO.nota_aprobatoria);
  const porcentajeMin = Number(
    materia.porcentaje_min_asistencia ?? DEFAULTS_RIESGO.porcentaje_min_asistencia,
  );
  const maxAusencias = Number(materia.max_ausencias ?? DEFAULTS_RIESGO.max_ausencias);
  const minEvaluacionesBajas = Number(
    materia.min_evaluaciones_bajas ?? DEFAULTS_RIESGO.min_evaluaciones_bajas,
  );

  const listaEvaluaciones = Array.isArray(evaluaciones) ? evaluaciones : [];
  const evaluacionesBajas = listaEvaluaciones.filter(
    (ev) => esNumero(ev?.nota_eval_20) && Number(ev.nota_eval_20) < notaAprobatoria,
  );
  const totalAusencias = Math.max(0, Number(ausencias) || 0);
  const porcentaje = esNumero(porcentajeAsistencia) ? Number(porcentajeAsistencia) : 100;

  const motivos = [];
  let temasSugeridos = [];

  // R1 (promedio bajo) y R2 (múltiples evaluaciones bajas).
  const r1 = esNumero(notaCorte) && Number(notaCorte) < notaAprobatoria;
  const r2 = evaluacionesBajas.length >= minEvaluacionesBajas;

  if (r1 || r2) {
    const partes = [];
    if (r1) {
      partes.push(
        `Promedio ${Number(notaCorte).toFixed(2)}/${escalaMaxima} (por debajo de ${notaAprobatoria})`,
      );
    }
    if (r2) {
      partes.push(`${evaluacionesBajas.length} evaluaciones por debajo de ${notaAprobatoria}`);
    }
    motivos.push({
      regla: r1 && r2 ? 'R1+R2' : r1 ? 'R1' : 'R2',
      tipo: 'bajo_rendimiento',
      severidad: r1 ? 'alta' : 'media',
      mensaje: partes.join('; '),
    });

    const temasDeBajas = unicos(evaluacionesBajas.flatMap((ev) => ev.tema_ids ?? []));
    temasSugeridos = temasDeBajas.length > 0 ? temasDeBajas : unicos(temasCorteIds);
  }

  // R3 (inasistencia), R3b (crítica) y R3c (combinada con bajo rendimiento).
  const asistenciaBaja = porcentaje < porcentajeMin;
  const r3Media = (totalAusencias >= 2 && totalAusencias < maxAusencias) || asistenciaBaja;
  const r3Critica = totalAusencias >= maxAusencias || Boolean(hayAlertaManual);
  const r3Combinada = totalAusencias >= 1 && (r1 || r2);

  if (r3Critica) {
    const partes = [];
    if (totalAusencias >= maxAusencias) {
      partes.push(`${totalAusencias} ausencias injustificadas (límite ${maxAusencias})`);
    }
    if (hayAlertaManual) partes.push('Alerta manual de asistencia');
    motivos.push({
      regla: 'R3b',
      tipo: 'inasistencia',
      severidad: 'alta',
      mensaje: partes.join('; '),
    });
  } else if (r3Combinada) {
    motivos.push({
      regla: 'R3c',
      tipo: 'inasistencia',
      severidad: 'alta',
      mensaje: `${totalAusencias} ausencia(s) injustificada(s) combinada(s) con bajo rendimiento`,
    });
  } else if (r3Media) {
    const partes = [];
    if (totalAusencias >= 2) {
      partes.push(`${totalAusencias} ausencias injustificadas (límite ${maxAusencias})`);
    }
    if (asistenciaBaja) {
      partes.push(`Asistencia ${porcentaje}% por debajo del ${porcentajeMin}%`);
    }
    motivos.push({
      regla: 'R3',
      tipo: 'inasistencia',
      severidad: 'media',
      mensaje: partes.join('; '),
    });
  }

  if ((r3Critica || r3Media || r3Combinada) && temasSugeridos.length === 0) {
    temasSugeridos = unicos(temasCorteIds);
  }

  let severidad = null;
  for (const motivo of motivos) {
    severidad = mayorSeveridad(severidad, motivo.severidad);
  }

  return {
    motivos,
    severidad,
    requiereTutoria: motivos.length > 0,
    temasSugeridosIds: temasSugeridos,
  };
}

export default { evaluarRiesgo, DEFAULTS_RIESGO };
