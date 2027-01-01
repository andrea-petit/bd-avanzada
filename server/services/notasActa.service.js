import ExcelJS from 'exceljs';
import { HttpError } from '../utils/httpError.js';
import { claveCedula, normalizarCedula } from './inscripcionesPdf.service.js';

const PONDERACION_CORTE_ACTA = 25;
const PESO_TOTAL_CORTE = 0.25;
const TOLERANCIA = 0.01;
const NOTA_MAXIMA_ACTA = 20;

function normalizarTexto(valor) {
  return String(valor ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
}

function normalizarTitulo(valor) {
  return normalizarTexto(valor).toLowerCase().replace(/[.\s]+$/g, '');
}

function redondear(valor, decimales = 2) {
  const factor = 10 ** decimales;
  return Math.round((Number(valor) + Number.EPSILON) * factor) / factor;
}

function valorCelda(cell) {
  const valor = cell?.value;
  if (valor === null || valor === undefined) return '';
  if (valor instanceof Date) return valor;
  if (typeof valor === 'object') {
    if (Array.isArray(valor.richText)) {
      return valor.richText.map((parte) => parte.text ?? '').join('');
    }
    if ('result' in valor) return valor.result ?? '';
    if (valor.text !== undefined) return valor.text;
    if (valor.hyperlink !== undefined) return valor.text ?? valor.hyperlink;
    if ('formula' in valor || 'sharedFormula' in valor) return '';
  }
  return valor;
}

function texto(valor) {
  return String(valorCelda({ value: valor }) ?? '').trim();
}

function numero(valor) {
  const v = valorCelda({ value: valor });
  if (v === '' || v === null || v === undefined) return null;
  if (typeof v === 'number') return v;
  const parsed = Number(String(v).trim().replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : NaN;
}

function esEtiquetaConocida(normalizada) {
  return /^(MATERIA|PERIODO|DOCENTE|CARRERA|SEMESTRE|SECCION|CEDULA)\b/.test(normalizada);
}

function extraerValorEtiqueta(sheet, etiqueta, maxFila = 20) {
  const etiquetaNormalizada = normalizarTexto(etiqueta);
  const limiteFila = Math.min(sheet.rowCount || 0, maxFila);
  for (let r = 1; r <= limiteFila; r += 1) {
    const row = sheet.getRow(r);
    for (let c = 1; c <= (sheet.columnCount || 0); c += 1) {
      const contenido = texto(row.getCell(c).value);
      if (!contenido) continue;
      const normalizada = normalizarTexto(contenido);
      if (
        normalizada !== etiquetaNormalizada &&
        normalizada !== `${etiquetaNormalizada}:` &&
        !normalizada.startsWith(`${etiquetaNormalizada}:`)
      ) {
        continue;
      }

      const partes = contenido.split(/[:：]/);
      const resto = partes.slice(1).join(':').trim();
      if (resto) return resto;

      for (let siguiente = c + 1; siguiente <= (sheet.columnCount || 0); siguiente += 1) {
        const valor = texto(row.getCell(siguiente).value);
        if (!valor) continue;
        const normalizadoValor = normalizarTexto(valor);
        if (
          normalizadoValor === etiquetaNormalizada ||
          normalizadoValor === `${etiquetaNormalizada}:`
        ) {
          continue;
        }
        if (esEtiquetaConocida(normalizadoValor)) break;
        return valor;
      }
    }
  }
  return null;
}

function extraerMetadata(sheet) {
  return {
    materia: extraerValorEtiqueta(sheet, 'MATERIA'),
    periodo: extraerValorEtiqueta(sheet, 'PERIODO'),
    docente: extraerValorEtiqueta(sheet, 'DOCENTE'),
    carrera: extraerValorEtiqueta(sheet, 'CARRERA'),
    semestre: extraerValorEtiqueta(sheet, 'SEMESTRE'),
    seccion: extraerValorEtiqueta(sheet, 'SECCION'),
  };
}

function detectarFilaCortes(sheet) {
  const limite = Math.min(sheet.rowCount || 0, 40);
  let mejor = null;

  for (let r = 1; r <= limite; r += 1) {
    const row = sheet.getRow(r);
    const porNumero = new Map();
    for (let c = 1; c <= (sheet.columnCount || 0); c += 1) {
      const valor = texto(row.getCell(c).value);
      if (!valor) continue;
      const normalizada = normalizarTexto(valor);
      if (normalizada.includes('ACUM') || normalizada.includes('PTOS')) continue;
      const coincide =
        /(?:^|\s)\d+\s*(?:ER|DO|TO|MO|RO)?\s*CORTE(?:\s|$)/.test(normalizada) ||
        /CORTE\s*\d+/.test(normalizada);
      if (!coincide) continue;
      const numeroCorte = Number(/(\d+)/.exec(normalizada)?.[1]);
      if (!Number.isInteger(numeroCorte) || numeroCorte < 1 || numeroCorte > 4) continue;
      if (!porNumero.has(numeroCorte)) porNumero.set(numeroCorte, c);
      else porNumero.set(numeroCorte, Math.min(porNumero.get(numeroCorte), c));
    }
    if (porNumero.size > (mejor?.cortes.length ?? 0)) {
      mejor = {
        fila: r,
        cortes: [...porNumero.entries()]
          .map(([numero_corte, columna]) => ({ numero_corte, columna }))
          .sort((a, b) => a.columna - b.columna),
      };
    }
  }

  return mejor;
}

function detectarFilaEncabezados(sheet, filaCortes) {
  const limite = Math.min(sheet.rowCount || 0, filaCortes + 5);
  for (let r = filaCortes + 1; r <= limite; r += 1) {
    const row = sheet.getRow(r);
    let tieneCedula = false;
    for (let c = 1; c <= (sheet.columnCount || 0); c += 1) {
      const normalizada = normalizarTexto(texto(row.getCell(c).value));
      if (normalizada === 'CEDULA' || normalizada.startsWith('CEDULA ')) {
        tieneCedula = true;
        break;
      }
    }
    if (tieneCedula) return r;
  }
  return null;
}

function columnasEstudiante(sheet, filaEncabezados) {
  const row = sheet.getRow(filaEncabezados);
  const columnas = { cedula: null, apellido: null, nombre: null };
  for (let c = 1; c <= (sheet.columnCount || 0); c += 1) {
    const normalizada = normalizarTexto(texto(row.getCell(c).value));
    if (!normalizada) continue;
    if (columnas.cedula === null && (normalizada === 'CEDULA' || normalizada.startsWith('CEDULA '))) {
      columnas.cedula = c;
    } else if (columnas.apellido === null && normalizada === 'APELLIDO') {
      columnas.apellido = c;
    } else if (
      columnas.nombre === null &&
      (normalizada === 'NOMBRE' || normalizada === 'NOMBRES')
    ) {
      columnas.nombre = c;
    }
  }
  return columnas;
}

function parsearActividades(sheet, filaEncabezados, cortes, hoja, errores) {
  const row = sheet.getRow(filaEncabezados);
  const resultado = [];

  for (let i = 0; i < cortes.length; i += 1) {
    const corte = cortes[i];
    const columnaFin =
      i + 1 < cortes.length ? cortes[i + 1].columna - 1 : sheet.columnCount || 0;
    const actividades = [];
    const titulosVistos = new Set();

    for (let c = corte.columna; c <= columnaFin; c += 1) {
      const nombreActividad = texto(row.getCell(c).value);
      const normalizada = normalizarTexto(nombreActividad);
      if (
        !nombreActividad ||
        normalizada.startsWith('ACUM') ||
        normalizada.startsWith('PTOS') ||
        normalizada.startsWith('NOTA')
      ) {
        continue;
      }

      const peso = numero(row.getCell(c + 1).value);
      if (peso === null || !Number.isFinite(peso) || peso <= 0) continue;

      const titulo = nombreActividad.trim();
      const claveTitulo = normalizarTitulo(titulo);
      if (titulosVistos.has(claveTitulo)) {
        errores.push({
          hoja,
          fila: filaEncabezados,
          columna: titulo,
          mensaje: `La actividad "${titulo}" está repetida en el corte ${corte.numero_corte}`,
        });
        c += 1;
        continue;
      }
      titulosVistos.add(claveTitulo);

      actividades.push({
        titulo,
        peso_final: peso,
        ponderacion_corte_pct: redondear((peso * 10000) / PONDERACION_CORTE_ACTA),
        columna_nota: c,
        notas: [],
      });
      c += 1;
    }

    const sumaPesos = redondear(
      actividades.reduce((total, actividad) => total + Number(actividad.peso_final), 0),
      4,
    );
    if (actividades.length === 0) {
      errores.push({
        hoja,
        fila: filaEncabezados,
        columna: `Corte ${corte.numero_corte}`,
        mensaje: `El corte ${corte.numero_corte} no tiene actividades con ponderación`,
      });
    } else if (Math.abs(sumaPesos - PESO_TOTAL_CORTE) > TOLERANCIA) {
      errores.push({
        hoja,
        fila: filaEncabezados,
        columna: `Corte ${corte.numero_corte}`,
        mensaje: `Las ponderaciones del corte ${corte.numero_corte} deben sumar 25% (actual: ${redondear(sumaPesos * 100)}%)`,
      });
    }

    resultado.push({
      numero_corte: corte.numero_corte,
      ponderacion_corte: PONDERACION_CORTE_ACTA,
      actividades,
    });
  }

  return resultado;
}

function elegirHoja(workbook) {
  for (const sheet of workbook.worksheets) {
    const cortes = detectarFilaCortes(sheet);
    if (cortes?.cortes.length === 4) return sheet;
  }
  return workbook.worksheets[0] ?? null;
}

function parsearWorkbook(workbook) {
  const sheet = elegirHoja(workbook);
  const errores = [];
  if (!sheet) {
    return {
      metadata: {},
      cortes: [],
      filas: [],
      errores: [{ hoja: '', fila: 1, columna: '', mensaje: 'El archivo no tiene hojas' }],
    };
  }

  const hoja = sheet.name;
  const metadata = extraerMetadata(sheet);
  const cortesDetectados = detectarFilaCortes(sheet);
  if (!cortesDetectados || cortesDetectados.cortes.length !== 4) {
    errores.push({
      hoja,
      fila: cortesDetectados?.fila ?? 1,
      columna: '',
      mensaje: 'No se encontraron los 4 cortes del acta de evaluación',
    });
    return { metadata, cortes: [], filas: [], errores };
  }

  const numeros = cortesDetectados.cortes.map((corte) => corte.numero_corte).sort((a, b) => a - b);
  if (numeros.join(',') !== '1,2,3,4') {
    errores.push({
      hoja,
      fila: cortesDetectados.fila,
      columna: '',
      mensaje: 'El acta debe contener los cortes 1, 2, 3 y 4',
    });
    return { metadata, cortes: [], filas: [], errores };
  }

  const filaEncabezados = detectarFilaEncabezados(sheet, cortesDetectados.fila);
  if (!filaEncabezados) {
    errores.push({
      hoja,
      fila: cortesDetectados.fila + 1,
      columna: '',
      mensaje: 'No se encontró la fila de encabezados con CEDULA, APELLIDO y NOMBRE',
    });
    return { metadata, cortes: [], filas: [], errores };
  }

  const columnas = columnasEstudiante(sheet, filaEncabezados);
  if (!columnas.cedula || (!columnas.apellido && !columnas.nombre)) {
    errores.push({
      hoja,
      fila: filaEncabezados,
      columna: '',
      mensaje: 'Faltan columnas obligatorias de estudiante (CEDULA, APELLIDO o NOMBRE)',
    });
    return { metadata, cortes: [], filas: [], errores };
  }

  const cortes = parsearActividades(
    sheet,
    filaEncabezados,
    cortesDetectados.cortes,
    hoja,
    errores,
  );
  const filas = [];
  const cedulasVistas = new Set();

  for (let r = filaEncabezados + 1; r <= (sheet.rowCount || 0); r += 1) {
    const row = sheet.getRow(r);
    const cedulaRaw = columnas.cedula ? texto(row.getCell(columnas.cedula).value) : '';
    const apellido = columnas.apellido ? texto(row.getCell(columnas.apellido).value) : '';
    const nombre = columnas.nombre ? texto(row.getCell(columnas.nombre).value) : '';
    const nombreCompleto = `${apellido} ${nombre}`.replace(/\s+/g, ' ').trim();
    const tieneNotas = cortes.some((corte) =>
      corte.actividades.some((actividad) => texto(row.getCell(actividad.columna_nota).value) !== ''),
    );

    if (!cedulaRaw && !apellido && !nombre && !tieneNotas) continue;

    if (!cedulaRaw) {
      errores.push({
        hoja,
        fila: r,
        columna: 'CEDULA',
        mensaje: 'La cédula del estudiante es obligatoria',
      });
      continue;
    }

    const cedula = normalizarCedula(cedulaRaw);
    const clave = claveCedula(cedula);
    if (!cedula || !clave) {
      errores.push({
        hoja,
        fila: r,
        columna: 'CEDULA',
        mensaje: `La cédula "${cedulaRaw}" no es válida`,
      });
      continue;
    }
    if (cedulasVistas.has(clave)) {
      errores.push({
        hoja,
        fila: r,
        columna: 'CEDULA',
        mensaje: `La cédula ${cedula} está duplicada en el archivo`,
      });
      continue;
    }
    cedulasVistas.add(clave);

    if (!nombreCompleto) {
      errores.push({
        hoja,
        fila: r,
        columna: 'NOMBRE',
        mensaje: 'El nombre del estudiante es obligatorio',
      });
      continue;
    }

    const notas = [];
    for (const corte of cortes) {
      for (const actividad of corte.actividades) {
        const valorCrudo = valorCelda(row.getCell(actividad.columna_nota));
        if (valorCrudo === '' || valorCrudo === null || valorCrudo === undefined) continue;
        const calificacion = numero(valorCrudo);
        if (!Number.isFinite(calificacion)) {
          errores.push({
            hoja,
            fila: r,
            columna: `${actividad.titulo} (corte ${corte.numero_corte})`,
            mensaje: `La calificación de "${actividad.titulo}" debe ser un número`,
          });
          continue;
        }
        if (calificacion < 0 || calificacion > NOTA_MAXIMA_ACTA) {
          errores.push({
            hoja,
            fila: r,
            columna: `${actividad.titulo} (corte ${corte.numero_corte})`,
            mensaje: `La calificación de "${actividad.titulo}" debe estar entre 0 y ${NOTA_MAXIMA_ACTA}`,
          });
          continue;
        }
        notas.push({
          numero_corte: corte.numero_corte,
          actividad: actividad.titulo,
          calificacion,
        });
        actividad.notas.push({
          fila: r,
          cedula,
          nombre: nombreCompleto,
          calificacion,
        });
      }
    }

    filas.push({
      fila: r,
      cedula,
      nombre: nombreCompleto,
      notas,
    });
  }

  if (filas.length === 0 && errores.length === 0) {
    errores.push({
      hoja,
      fila: filaEncabezados + 1,
      columna: '',
      mensaje: 'El archivo no contiene estudiantes',
    });
  }

  return { metadata, cortes, filas, errores };
}

const notasActaService = {
  async parsearActaProvisionalNotas(buffer) {
    if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
      throw new HttpError(400, 'ARCHIVO_INVALIDO', 'El archivo está vacío o es inválido');
    }
    const workbook = new ExcelJS.Workbook();
    try {
      await workbook.xlsx.load(buffer);
    } catch {
      throw new HttpError(400, 'ARCHIVO_INVALIDO', 'No se pudo leer el archivo .xlsx');
    }
    return parsearWorkbook(workbook);
  },
};

export { normalizarTitulo, parsearWorkbook };
export default notasActaService;
