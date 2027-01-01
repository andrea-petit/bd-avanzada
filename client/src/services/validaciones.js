export function normalizarNumero(texto) {
  if (typeof texto === 'number') return texto;
  const limpio = String(texto ?? '').trim().replace(',', '.');
  if (limpio === '') return null;
  const numero = Number(limpio);
  return Number.isFinite(numero) ? numero : NaN;
}

export function validarNota(texto, notaMaxima, { obligatoria = false } = {}) {
  const numero = normalizarNumero(texto);
  if (numero === null) return obligatoria ? 'Escribe una calificación.' : null;
  if (Number.isNaN(numero)) return 'Usa solo números. Por ejemplo, 14,5.';
  if (numero < 0) return 'La calificación no puede ser negativa.';
  if (numero > notaMaxima) return `La calificación no puede superar ${notaMaxima}.`;
  return null;
}

export function validarPassword(valor) {
  if (!valor) return 'Escribe una contraseña.';
  if (valor.length < 6) return 'Usa al menos 6 caracteres.';
  if (valor.length > 72) return 'Usa como máximo 72 caracteres.';
  return null;
}

export function esCorreo(valor) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(valor ?? '').trim());
}

export function sumarPonderaciones(lista, campo) {
  return lista.reduce((total, item) => total + (Number(item?.[campo]) || 0), 0);
}

export function esCasi100(valor) {
  return Math.abs(Number(valor) - 100) < 0.01;
}

export function validarSolicitud({ materiaId, temaIds, motivo }) {
  const errores = {};
  if (!materiaId) errores.materia_id = 'Elige una materia.';
  if (!Array.isArray(temaIds) || temaIds.length === 0) errores.tema_ids = 'Selecciona al menos un tema.';
  if (temaIds?.length > 50) errores.tema_ids = 'Selecciona como máximo 50 temas.';
  if (String(motivo ?? '').trim().length > 1000) errores.motivo = 'El motivo no puede superar 1000 caracteres.';
  return errores;
}

/**
 * Devuelve una lista de { campo, mensaje } con las reglas del backend
 * (4 cortes; las evaluaciones son % de la nota final y suman la ponderación
 * de su corte).
 */
export function validarProgramacion(cortes) {
  const errores = [];
  if (!Array.isArray(cortes) || cortes.length !== 4) {
    errores.push({ campo: 'cortes', mensaje: 'La programación debe tener exactamente 4 cortes.' });
    return errores;
  }
  const numeros = cortes.map((corte) => Number(corte.numero_corte));
  if (new Set(numeros).size !== 4 || numeros.some((n) => !Number.isInteger(n) || n < 1 || n > 4)) {
    errores.push({ campo: 'cortes', mensaje: 'Los números de corte deben ser 1, 2, 3 y 4 sin repetirse.' });
  }
  if (!esCasi100(sumarPonderaciones(cortes, 'ponderacion_corte'))) {
    errores.push({ campo: 'cortes.ponderacion_corte', mensaje: 'Las ponderaciones de los 4 cortes deben sumar 100.' });
  }
  cortes.forEach((corte, indiceCorte) => {
    const prefijo = `cortes[${indiceCorte}]`;
    if (!String(corte.nombre_corte ?? '').trim()) {
      errores.push({ campo: `${prefijo}.nombre_corte`, mensaje: `El corte ${corte.numero_corte} necesita un nombre.` });
    }
    if (!(Number(corte.ponderacion_corte) > 0)) {
      errores.push({ campo: `${prefijo}.ponderacion_corte`, mensaje: `La ponderación del corte ${corte.numero_corte} debe ser mayor que 0.` });
    }
    const evaluaciones = corte.evaluaciones ?? [];
    const ponderacionCorte = Number(corte.ponderacion_corte) || 0;
    if (evaluaciones.length === 0) {
      errores.push({ campo: `${prefijo}.evaluaciones`, mensaje: `El corte ${corte.numero_corte} necesita al menos una evaluación.` });
    }
    if (
      evaluaciones.length > 0 &&
      Math.abs(sumarPonderaciones(evaluaciones, 'ponderacion') - ponderacionCorte) >= 0.01
    ) {
      errores.push({
        campo: `${prefijo}.evaluaciones.ponderacion`,
        mensaje: `Las evaluaciones del corte ${corte.numero_corte} deben sumar ${ponderacionCorte}.`,
      });
    }
    evaluaciones.forEach((evaluacion, indiceEvaluacion) => {
      const ruta = `${prefijo}.evaluaciones[${indiceEvaluacion}]`;
      if (!String(evaluacion.titulo ?? '').trim()) {
        errores.push({ campo: `${ruta}.titulo`, mensaje: 'Cada evaluación necesita un título.' });
      }
      if (!(Number(evaluacion.ponderacion) > 0)) {
        errores.push({ campo: `${ruta}.ponderacion`, mensaje: 'La ponderación debe ser mayor que 0.' });
      } else if (Number(evaluacion.ponderacion) > ponderacionCorte + 0.01) {
        errores.push({
          campo: `${ruta}.ponderacion`,
          mensaje: `Una evaluación no puede superar la ponderación del corte (${ponderacionCorte}%).`,
        });
      }
      if (!(Number(evaluacion.nota_maxima) > 0)) {
        errores.push({ campo: `${ruta}.nota_maxima`, mensaje: 'La nota máxima debe ser mayor que 0.' });
      }
    });
    const ordenes = (corte.temas ?? []).map((tema) => Number(tema.orden));
    if (new Set(ordenes).size !== ordenes.length) {
      errores.push({ campo: `${prefijo}.temas`, mensaje: `El corte ${corte.numero_corte} tiene órdenes de tema repetidos.` });
    }
  });
  return errores;
}
