import { HttpError } from '../utils/httpError.js';

function normalizarTexto(valor) {
  return String(valor ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
}

/**
 * Normaliza una cédula venezolana a su forma canónica (V-12345678 / E-12345678).
 * Si no trae prefijo V/E se conserva tal cual (sin puntos ni espacios) para no
 * alterar cédulas numéricas ya existentes.
 */
export function normalizarCedula(valor) {
  const limpio = String(valor ?? '')
    .trim()
    .toUpperCase()
    .replace(/[.\s]/g, '');
  if (!limpio) return '';
  const conPrefijo = /^([VE])[-_]?(\d+)$/.exec(limpio);
  if (conPrefijo) return `${conPrefijo[1]}-${conPrefijo[2]}`;
  const soloDigitos = /^(\d+)$/.exec(limpio);
  if (soloDigitos) return soloDigitos[1];
  return limpio;
}

/**
 * Clave de comparación de cédula: ignora prefijo V/E, guiones, puntos y espacios.
 * Se usa para detectar duplicados entre formatos equivalentes.
 */
export function claveCedula(valor) {
  return String(valor ?? '')
    .trim()
    .toUpperCase()
    .replace(/^[VE][-_\s]*/, '')
    .replace(/[.\s-]/g, '');
}

/**
 * Extrae la cédula embebida en una matrícula tipo:
 * 2-2021-3026D-V-28687693 -> V-28687693
 */
export function extraerCedulaDeMatricula(matricula) {
  const token = String(matricula ?? '').trim();
  if (!token) return null;
  const coincidencia = /([VE])\s*[-.]?\s*(\d[\d.]*)$/i.exec(token);
  if (coincidencia) {
    const digito = coincidencia[2].replace(/\./g, '');
    if (digito) return `${coincidencia[1].toUpperCase()}-${digito}`;
  }
  const soloDigitos = /(?:^|-)(\d{6,})$/.exec(token);
  if (soloDigitos) return soloDigitos[1];
  return null;
}

function extraerMetadata(lineas) {
  const metadata = {
    materia: null,
    profesor: null,
    seccion: null,
    fecha: null,
  };

  const indiceActa = lineas.findIndex((linea) => normalizarTexto(linea) === 'ACTA DE EVALUACION');
  if (indiceActa >= 0) {
    for (let i = indiceActa + 1; i < lineas.length; i += 1) {
      const linea = lineas[i].trim();
      if (!linea) continue;
      const normalizada = normalizarTexto(linea);
      if (/^MATERIA\s*:?/i.test(normalizada)) {
        metadata.materia = linea.replace(/^MATERIA\s*:?\s*/i, '').trim() || null;
        continue;
      }
      if (
        !metadata.materia &&
        !/^(PROFESOR|SECCION|FECHA|MATRICULA|NOMBRES)/i.test(normalizada)
      ) {
        metadata.materia = linea;
        continue;
      }
      if (/^PROFESOR/i.test(normalizada) || /^SECCION/i.test(normalizada)) break;
    }
  }

  for (const linea of lineas) {
    const limpia = linea.trim();
    if (!limpia) continue;
    const normalizada = normalizarTexto(limpia);
    if (!metadata.materia) {
      const materia = /^MATERIA\s*:\s*(.+)$/i.exec(limpia);
      if (materia) metadata.materia = materia[1].trim();
    }
    if (!metadata.profesor) {
      const profesor = /^PROFESOR(?:\(A\))?\s*:?\s*(.+)$/i.exec(limpia);
      if (profesor) metadata.profesor = profesor[1].trim();
    }
    if (!metadata.seccion) {
      const seccion = /^SECCI[OÓ]N\s*:?\s*(.+)$/i.exec(limpia);
      if (seccion) metadata.seccion = seccion[1].trim();
    }
    if (!metadata.fecha) {
      const fecha = /^FECHA\s*:?\s*(.+)$/i.exec(limpia);
      if (fecha) metadata.fecha = fecha[1].trim();
    }
    if (
      metadata.materia &&
      metadata.profesor &&
      metadata.seccion &&
      metadata.fecha
    ) {
      break;
    }
  }

  return metadata;
}

function esFinDeTabla(lineaNormalizada) {
  return (
    lineaNormalizada.startsWith('FIRMA') ||
    lineaNormalizada.startsWith('PAGINA') ||
    lineaNormalizada.startsWith('PAGINA ') ||
    lineaNormalizada.startsWith('FECHA ') ||
    lineaNormalizada.startsWith('-- ') ||
    /^FECHA\s*:/.test(lineaNormalizada)
  );
}

function parsearLineas(texto) {
  const lineas = String(texto ?? '')
    .split(/\r?\n/)
    .map((linea) => linea.replace(/\s+/g, ' ').trim());

  const metadata = extraerMetadata(lineas);
  const errores = [];
  const filas = [];

  const indiceEncabezado = lineas.findIndex((linea) => {
    const normalizada = normalizarTexto(linea);
    return normalizada.includes('MATRICULA') && normalizada.includes('NOMBRES Y APELLIDOS');
  });

  if (indiceEncabezado < 0) {
    errores.push({
      fila: 1,
      columna: '',
      mensaje: 'No se encontró la tabla de estudiantes en el PDF',
    });
    return { metadata, filas, errores };
  }

  const cedulasVistas = new Set();

  for (let i = indiceEncabezado + 1; i < lineas.length; i += 1) {
    const linea = lineas[i];
    const fila = i + 1;
    if (!linea) continue;
    const normalizada = normalizarTexto(linea);

    if (normalizada.includes('MATRICULA') && normalizada.includes('APELLIDOS')) continue;
    if (esFinDeTabla(normalizada)) break;

    const coincidencia = /^(\d+)\s+(\S+)(?:\s+(.+))?$/.exec(linea);
    if (!coincidencia) {
      if (/^\d+\s/.test(linea)) {
        errores.push({
          fila,
          columna: 'fila',
          mensaje: 'No se pudo interpretar la fila de inscripción',
        });
      }
      continue;
    }

    const numero = Number(coincidencia[1]);
    const matricula = coincidencia[2].trim();
    const nombre = (coincidencia[3] ?? '').replace(/\s+/g, ' ').trim();
    const cedula = extraerCedulaDeMatricula(matricula);

    let valida = true;
    if (!Number.isInteger(numero) || numero <= 0) {
      errores.push({
        fila,
        columna: 'numero',
        mensaje: 'El número de fila debe ser un entero positivo',
      });
      valida = false;
    }
    if (!cedula) {
      errores.push({
        fila,
        columna: 'matricula',
        mensaje: `No se pudo extraer la cédula de la matrícula "${matricula}"`,
      });
      valida = false;
    }
    if (!nombre) {
      errores.push({
        fila,
        columna: 'nombre',
        mensaje: 'El nombre del estudiante es obligatorio',
      });
      valida = false;
    }

    if (cedula) {
      const clave = claveCedula(cedula);
      if (cedulasVistas.has(clave)) {
        errores.push({
          fila,
          columna: 'cedula',
          mensaje: `La cédula ${cedula} está duplicada en el archivo`,
        });
        valida = false;
      } else {
        cedulasVistas.add(clave);
      }
    }

    if (valida) {
      filas.push({
        fila,
        numero,
        matricula,
        cedula,
        nombre,
        asistencia: null,
      });
    }
  }

  if (filas.length === 0 && errores.length === 0) {
    errores.push({
      fila: indiceEncabezado + 2,
      columna: 'fila',
      mensaje: 'El archivo no contiene estudiantes',
    });
  }

  return { metadata, filas, errores };
}

const inscripcionesPdfService = {
  async parsearListaInscripcionPdf(buffer) {
    if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
      throw new HttpError(400, 'ARCHIVO_INVALIDO', 'El archivo está vacío o es inválido');
    }

    let parser;
    let texto;
    try {
      const { PDFParse } = await import('pdf-parse');
      parser = new PDFParse({ data: buffer });
      const resultado = await parser.getText();
      texto = resultado?.text ?? '';
    } catch {
      throw new HttpError(400, 'ARCHIVO_INVALIDO', 'No se pudo leer el archivo PDF');
    } finally {
      try {
        await parser?.destroy();
      } catch {
        // Si falla la limpieza no se oculta el resultado del parseo.
      }
    }

    return parsearLineas(texto);
  },
};

export default inscripcionesPdfService;
