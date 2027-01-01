function redondear2(valor) {
  return Math.round((valor + Number.EPSILON) * 100) / 100;
}

function esNumeroValido(valor) {
  return valor !== null && valor !== undefined && valor !== '' && Number.isFinite(Number(valor));
}

export function notaEvalEscala(calificacion, notaMaxima, escalaMaxima) {
  if (!esNumeroValido(calificacion) || !esNumeroValido(notaMaxima) || Number(notaMaxima) <= 0) {
    return null;
  }
  const escala = esNumeroValido(escalaMaxima) ? Number(escalaMaxima) : 20;
  return (Number(calificacion) / Number(notaMaxima)) * escala;
}

/**
 * Calcula la nota del corte (0..escalaMaxima).
 * evaluaciones: [{ calificacion_obtenida, nota_maxima, ponderacion }]
 */
export function notaCorte(evaluaciones = [], escalaMaxima = 20) {
  const lista = Array.isArray(evaluaciones) ? evaluaciones : [];
  const calificadas = lista.filter((ev) => esNumeroValido(ev.calificacion_obtenida));

  if (calificadas.length === 0) {
    return { nota: null, completa: false, evaluacionesCalificadas: 0 };
  }

  let sumaPonderada = 0;
  let sumaPonderaciones = 0;
  for (const ev of calificadas) {
    const nota20 = notaEvalEscala(ev.calificacion_obtenida, ev.nota_maxima, escalaMaxima);
    const ponderacion = Number(ev.ponderacion ?? 0);
    if (nota20 === null || !Number.isFinite(ponderacion) || ponderacion <= 0) continue;
    sumaPonderada += nota20 * ponderacion;
    sumaPonderaciones += ponderacion;
  }

  if (sumaPonderaciones <= 0) {
    return { nota: null, completa: false, evaluacionesCalificadas: 0 };
  }

  const nota = redondear2(sumaPonderada / sumaPonderaciones);
  return {
    nota,
    completa: calificadas.length === lista.length && lista.length > 0,
    evaluacionesCalificadas: calificadas.length,
  };
}

/**
 * Calcula la nota final ponderada por cortes.
 * cortes: [{ nota_corte (o nota), ponderacion_corte }]
 * Los cortes sin nota se ignoran y se normaliza por las ponderaciones disponibles.
 */
export function notaFinal(cortes = []) {
  const lista = Array.isArray(cortes) ? cortes : [];
  let sumaPonderada = 0;
  let sumaPonderaciones = 0;

  for (const corte of lista) {
    const nota = corte?.nota_corte ?? corte?.nota ?? null;
    const ponderacion = Number(corte?.ponderacion_corte ?? 0);
    if (!esNumeroValido(nota) || !Number.isFinite(ponderacion) || ponderacion <= 0) continue;
    sumaPonderada += Number(nota) * ponderacion;
    sumaPonderaciones += ponderacion;
  }

  if (sumaPonderaciones <= 0) return null;
  return redondear2(sumaPonderada / sumaPonderaciones);
}

/**
 * Regla RI del acta provisional: si la nota del corte 4 no alcanza el 50%
 * de la escala máxima (2.5/5 puntos del acta, equivalente a menos de 10/20),
 * la nota final queda en estado RI.
 */
export function esRI(cortes = [], escalaMaxima = 20) {
  const lista = Array.isArray(cortes) ? cortes : [];
  const corte4 = lista.find((corte) => Number(corte?.numero_corte) === 4);
  if (!corte4 || !esNumeroValido(corte4.nota_corte)) return false;
  const escala = esNumeroValido(escalaMaxima) ? Number(escalaMaxima) : 20;
  return Number(corte4.nota_corte) < escala / 2;
}

export function resultadoFinalCortes(cortes = [], escalaMaxima = 20) {
  const nota = notaFinal(cortes);
  const ri = esRI(cortes, escalaMaxima);
  return {
    nota_final: nota,
    es_ri: ri,
    estado_final: ri ? 'RI' : null,
  };
}

/**
 * Resumen de asistencia.
 * asistencias: [{ estado }] o ['presente', ...]
 */
export function resumenAsistencia(asistencias = []) {
  const lista = Array.isArray(asistencias) ? asistencias : [];
  let presentes = 0;
  let ausentes = 0;
  let justificados = 0;

  for (const item of lista) {
    const estado = typeof item === 'string' ? item : item?.estado;
    if (estado === 'presente') presentes += 1;
    else if (estado === 'ausente') ausentes += 1;
    else if (estado === 'justificado') justificados += 1;
  }

  const denominador = presentes + ausentes;
  const porcentaje = denominador === 0 ? 100 : redondear2((presentes / denominador) * 100);

  return {
    presentes,
    ausentes,
    justificados,
    porcentaje,
    ausencias: ausentes,
  };
}

export default {
  notaEvalEscala,
  notaCorte,
  notaFinal,
  esRI,
  resultadoFinalCortes,
  resumenAsistencia,
};
