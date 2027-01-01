import ExcelJS from 'exceljs';
import { HttpError } from '../utils/httpError.js';
import { notaCorte } from '../utils/calculos.js';

const TOLERANCIA = 0.01;

function normalizarTexto(valor) {
  return String(valor ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function valorCelda(cell) {
  const valor = cell?.value;
  if (valor === null || valor === undefined) return '';
  if (valor instanceof Date) return valor;
  if (typeof valor === 'object') {
    if (Array.isArray(valor.richText)) {
      return valor.richText.map((parte) => parte.text ?? '').join('');
    }
    if (valor.result !== undefined) return valor.result;
    if (valor.text !== undefined) return valor.text;
    if (valor.hyperlink !== undefined) return valor.text ?? valor.hyperlink;
  }
  return valor;
}

function texto(valor) {
  const v = valorCelda({ value: valor });
  return String(v ?? '').trim();
}

/**
 * Limpia la cédula de la importación de asistencias dejando solo el número,
 * sin prefijo (V-, E-, ...), puntos ni espacios.
 */
function limpiarCedulaAsistencia(valor) {
  const limpio = texto(valor).toUpperCase().replace(/[.\s]/g, '');
  if (!limpio) return '';
  const sinPrefijo = limpio.replace(/^[A-Z]+[-_]?/, '');
  return /^\d+$/.test(sinPrefijo) ? sinPrefijo : limpio;
}

function numero(valor) {
  const v = valorCelda({ value: valor });
  if (v === '' || v === null || v === undefined) return null;
  if (typeof v === 'number') return v;
  const parsed = Number(String(v).trim().replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : NaN;
}

function filaVacia(row, columnas) {
  return columnas.every((col) => texto(row.getCell(col).value) === '');
}

function mapearEncabezados(sheet, requeridas, filaEncabezados = 1) {
  const encabezados = {};
  const row = sheet.getRow(filaEncabezados);
  row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
    const nombre = normalizarTexto(valorCelda(cell));
    if (nombre) encabezados[nombre] = colNumber;
  });

  const faltantes = requeridas.filter((col) => !encabezados[normalizarTexto(col)]);
  return { encabezados, faltantes };
}

function sumaCasiIgual(total, esperado) {
  return Math.abs(total - esperado) <= TOLERANCIA;
}

function agregarError(errores, hoja, fila, columna, mensaje) {
  errores.push({ hoja, fila, columna, mensaje });
}

function columnaALetra(numeroColumna) {
  let numero = numeroColumna;
  let letra = '';
  while (numero > 0) {
    const resto = (numero - 1) % 26;
    letra = String.fromCharCode(65 + resto) + letra;
    numero = Math.floor((numero - 1) / 26);
  }
  return letra;
}

function letraAColumna(letra) {
  const limpia = String(letra ?? '').trim().toUpperCase();
  if (!/^[A-Z]+$/.test(limpia)) return null;
  let numero = 0;
  for (const caracter of limpia) {
    numero = numero * 26 + (caracter.charCodeAt(0) - 64);
  }
  return numero;
}

function filaSinDatos(row, columnas) {
  return columnas.every((col) => texto(row.getCell(col).value) === '');
}

function esFechaValida(fecha) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return false;
  const [anio, mes, dia] = fecha.split('-').map(Number);
  const date = new Date(Date.UTC(anio, mes - 1, dia));
  return (
    date.getUTCFullYear() === anio &&
    date.getUTCMonth() === mes - 1 &&
    date.getUTCDate() === dia
  );
}

function parsearCortes(sheet, errores) {
  const requeridas = ['numero_corte', 'nombre_corte', 'ponderacion_corte'];
  const { encabezados, faltantes } = mapearEncabezados(sheet, requeridas);
  if (faltantes.length > 0) {
    agregarError(
      errores,
      'Cortes',
      1,
      faltantes.join(', '),
      `Faltan columnas obligatorias: ${faltantes.join(', ')}`,
    );
    return [];
  }

  const cortes = [];
  const vistos = new Set();
  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;
    if (filaVacia(row, Object.values(encabezados))) return;

    const numeroCorte = numero(row.getCell(encabezados.numero_corte).value);
    const nombreCorte = texto(row.getCell(encabezados.nombre_corte).value);
    const ponderacion = numero(row.getCell(encabezados.ponderacion_corte).value);

    let valido = true;
    if (!Number.isInteger(numeroCorte) || numeroCorte < 1 || numeroCorte > 4) {
      agregarError(errores, 'Cortes', rowNumber, 'numero_corte', 'Debe ser un entero entre 1 y 4');
      valido = false;
    } else if (vistos.has(numeroCorte)) {
      agregarError(errores, 'Cortes', rowNumber, 'numero_corte', 'numero_corte repetido');
      valido = false;
    }
    if (!nombreCorte) {
      agregarError(errores, 'Cortes', rowNumber, 'nombre_corte', 'El nombre del corte es obligatorio');
      valido = false;
    }
    if (!Number.isFinite(ponderacion) || ponderacion <= 0 || ponderacion > 100) {
      agregarError(
        errores,
        'Cortes',
        rowNumber,
        'ponderacion_corte',
        'Debe ser un número mayor que 0 y menor o igual a 100',
      );
      valido = false;
    }

    if (Number.isInteger(numeroCorte)) vistos.add(numeroCorte);
    if (valido) {
      cortes.push({
        fila: rowNumber,
        numero_corte: numeroCorte,
        nombre_corte: nombreCorte,
        ponderacion_corte: ponderacion,
      });
    }
  });

  if (cortes.length !== 4) {
    agregarError(errores, 'Cortes', 1, 'numero_corte', 'Deben existir exactamente 4 cortes');
  }

  const suma = cortes.reduce((acc, corte) => acc + corte.ponderacion_corte, 0);
  if (cortes.length > 0 && !sumaCasiIgual(suma, 100)) {
    for (const corte of cortes) {
      agregarError(
        errores,
        'Cortes',
        corte.fila,
        'ponderacion_corte',
        `La suma de ponderaciones de cortes debe ser 100 (actual: ${suma})`,
      );
    }
  }

  return cortes;
}

function parsearTemas(sheet, cortes, errores) {
  const requeridas = ['numero_corte', 'titulo', 'descripcion', 'orden'];
  const { encabezados, faltantes } = mapearEncabezados(sheet, requeridas);
  if (faltantes.length > 0) {
    agregarError(
      errores,
      'Temas',
      1,
      faltantes.join(', '),
      `Faltan columnas obligatorias: ${faltantes.join(', ')}`,
    );
    return [];
  }

  const numerosCorte = new Set(cortes.map((corte) => corte.numero_corte));
  const temas = [];
  const ordenesPorCorte = new Map();

  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;
    if (filaVacia(row, Object.values(encabezados))) return;

    const numeroCorte = numero(row.getCell(encabezados.numero_corte).value);
    const titulo = texto(row.getCell(encabezados.titulo).value);
    const descripcion = texto(row.getCell(encabezados.descripcion).value);
    const orden = numero(row.getCell(encabezados.orden).value);

    let valido = true;
    if (!Number.isInteger(numeroCorte) || !numerosCorte.has(numeroCorte)) {
      agregarError(
        errores,
        'Temas',
        rowNumber,
        'numero_corte',
        'El corte indicado no existe en la hoja Cortes',
      );
      valido = false;
    }
    if (!titulo) {
      agregarError(errores, 'Temas', rowNumber, 'titulo', 'El título del tema es obligatorio');
      valido = false;
    }
    if (!Number.isInteger(orden) || orden <= 0) {
      agregarError(errores, 'Temas', rowNumber, 'orden', 'Debe ser un entero mayor que 0');
      valido = false;
    } else if (Number.isInteger(numeroCorte)) {
      if (!ordenesPorCorte.has(numeroCorte)) ordenesPorCorte.set(numeroCorte, new Set());
      const ordenes = ordenesPorCorte.get(numeroCorte);
      if (ordenes.has(orden)) {
        agregarError(
          errores,
          'Temas',
          rowNumber,
          'orden',
          `El orden ${orden} está repetido en el corte ${numeroCorte}`,
        );
        valido = false;
      } else {
        ordenes.add(orden);
      }
    }

    if (valido) {
      temas.push({
        fila: rowNumber,
        numero_corte: numeroCorte,
        titulo,
        descripcion: descripcion || null,
        orden,
      });
    }
  });

  return temas;
}

function parsearEvaluaciones(sheet, cortes, temas, errores) {
  const requeridas = ['numero_corte', 'titulo', 'ponderacion', 'nota_maxima', 'temas'];
  const { encabezados, faltantes } = mapearEncabezados(sheet, requeridas);
  if (faltantes.length > 0) {
    agregarError(
      errores,
      'Evaluaciones',
      1,
      faltantes.join(', '),
      `Faltan columnas obligatorias: ${faltantes.join(', ')}`,
    );
    return [];
  }

  const numerosCorte = new Set(cortes.map((corte) => corte.numero_corte));
  const ponderacionPorCorte = new Map(
    cortes.map((corte) => [corte.numero_corte, Number(corte.ponderacion_corte)]),
  );
  const temasPorCorte = new Map();
  for (const tema of temas) {
    if (!temasPorCorte.has(tema.numero_corte)) temasPorCorte.set(tema.numero_corte, new Set());
    temasPorCorte.get(tema.numero_corte).add(normalizarTexto(tema.titulo));
  }

  const evaluaciones = [];
  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;
    if (filaVacia(row, Object.values(encabezados))) return;

    const numeroCorte = numero(row.getCell(encabezados.numero_corte).value);
    const titulo = texto(row.getCell(encabezados.titulo).value);
    const ponderacion = numero(row.getCell(encabezados.ponderacion).value);
    const notaMaximaCruda = row.getCell(encabezados.nota_maxima).value;
    const notaMaxima =
      texto(notaMaximaCruda) === '' ? 20 : numero(notaMaximaCruda);
    const temasTexto = texto(row.getCell(encabezados.temas).value);

    let valido = true;
    if (!Number.isInteger(numeroCorte) || !numerosCorte.has(numeroCorte)) {
      agregarError(
        errores,
        'Evaluaciones',
        rowNumber,
        'numero_corte',
        'El corte indicado no existe en la hoja Cortes',
      );
      valido = false;
    }
    if (!titulo) {
      agregarError(
        errores,
        'Evaluaciones',
        rowNumber,
        'titulo',
        'El título de la evaluación es obligatorio',
      );
      valido = false;
    }
    const ponderacionCorte = ponderacionPorCorte.get(numeroCorte);
    if (!Number.isFinite(ponderacion) || ponderacion <= 0) {
      agregarError(
        errores,
        'Evaluaciones',
        rowNumber,
        'ponderacion',
        'Debe ser un número mayor que 0',
      );
      valido = false;
    } else if (Number.isFinite(ponderacionCorte) && ponderacion > ponderacionCorte + TOLERANCIA) {
      agregarError(
        errores,
        'Evaluaciones',
        rowNumber,
        'ponderacion',
        `No puede superar la ponderación del corte ${numeroCorte} (${ponderacionCorte}%)`,
      );
      valido = false;
    }
    if (!Number.isFinite(notaMaxima) || notaMaxima <= 0) {
      agregarError(
        errores,
        'Evaluaciones',
        rowNumber,
        'nota_maxima',
        'Debe ser un número mayor que 0',
      );
      valido = false;
    }

    const temaTitulos = temasTexto
      ? temasTexto
          .split(';')
          .map((t) => t.trim())
          .filter(Boolean)
      : [];

    if (Number.isInteger(numeroCorte) && temaTitulos.length > 0) {
      const disponibles = temasPorCorte.get(numeroCorte) ?? new Set();
      for (const tituloTema of temaTitulos) {
        if (!disponibles.has(normalizarTexto(tituloTema))) {
          agregarError(
            errores,
            'Evaluaciones',
            rowNumber,
            'temas',
            `El tema "${tituloTema}" no existe en el corte ${numeroCorte}`,
          );
          valido = false;
        }
      }
    }

    if (valido) {
      evaluaciones.push({
        fila: rowNumber,
        numero_corte: numeroCorte,
        titulo,
        ponderacion,
        nota_maxima: notaMaxima,
        tema_titulos: temaTitulos,
      });
    }
  });

  for (const corte of cortes) {
    const delCorte = evaluaciones.filter((ev) => ev.numero_corte === corte.numero_corte);
    const suma = delCorte.reduce((acc, ev) => acc + ev.ponderacion, 0);
    const esperada = Number(corte.ponderacion_corte);
    if (delCorte.length === 0) {
      agregarError(
        errores,
        'Evaluaciones',
        2,
        'ponderacion',
        `El corte ${corte.numero_corte} debe tener evaluaciones que sumen ${esperada}`,
      );
    } else if (!sumaCasiIgual(suma, esperada)) {
      for (const ev of delCorte) {
        agregarError(
          errores,
          'Evaluaciones',
          ev.fila,
          'ponderacion',
          `Las evaluaciones del corte ${corte.numero_corte} deben sumar ${esperada} (actual: ${suma})`,
        );
      }
    }
  }

  return evaluaciones;
}

const excelService = {
  async generarPlantillaProgramacion() {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Sistema de Tutorías Académicas';
    workbook.created = new Date();

    const cortes = workbook.addWorksheet('Cortes');
    cortes.columns = [
      { header: 'numero_corte', key: 'numero_corte', width: 16 },
      { header: 'nombre_corte', key: 'nombre_corte', width: 28 },
      { header: 'ponderacion_corte', key: 'ponderacion_corte', width: 22 },
    ];
    for (let i = 1; i <= 4; i += 1) {
      cortes.addRow({ numero_corte: i, nombre_corte: `Corte ${i}`, ponderacion_corte: 25 });
    }

    const temas = workbook.addWorksheet('Temas');
    temas.columns = [
      { header: 'numero_corte', key: 'numero_corte', width: 16 },
      { header: 'titulo', key: 'titulo', width: 32 },
      { header: 'descripcion', key: 'descripcion', width: 40 },
      { header: 'orden', key: 'orden', width: 10 },
    ];

    const evaluaciones = workbook.addWorksheet('Evaluaciones');
    evaluaciones.columns = [
      { header: 'numero_corte', key: 'numero_corte', width: 16 },
      { header: 'titulo', key: 'titulo', width: 32 },
      { header: 'ponderacion', key: 'ponderacion', width: 14 },
      { header: 'nota_maxima', key: 'nota_maxima', width: 14 },
      { header: 'temas', key: 'temas', width: 40 },
    ];
    for (let i = 1; i <= 4; i += 1) {
      evaluaciones.addRow({
        numero_corte: i,
        titulo: `Evaluación 1`,
        ponderacion: 25,
        nota_maxima: 20,
        temas: '',
      });
    }

    for (const sheet of [cortes, temas, evaluaciones]) {
      const header = sheet.getRow(1);
      header.font = { bold: true };
    }

    const buffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(buffer);
  },

  async parsearProgramacionExcel(buffer) {
    if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
      throw new HttpError(400, 'ARCHIVO_INVALIDO', 'El archivo está vacío o es inválido');
    }

    const workbook = new ExcelJS.Workbook();
    try {
      await workbook.xlsx.load(buffer);
    } catch {
      throw new HttpError(400, 'ARCHIVO_INVALIDO', 'No se pudo leer el archivo .xlsx');
    }

    const errores = [];
    const hojasRequeridas = ['Cortes', 'Temas', 'Evaluaciones'];
    const hojas = {};
    for (const nombre of hojasRequeridas) {
      const sheet = workbook.getWorksheet(nombre);
      if (!sheet) {
        agregarError(errores, nombre, 1, '', `Falta la hoja "${nombre}"`);
      }
      hojas[nombre] = sheet;
    }

    if (errores.length > 0) {
      return { programacion: { cortes: [] }, errores };
    }

    const cortes = parsearCortes(hojas.Cortes, errores);
    const temas = parsearTemas(hojas.Temas, cortes, errores);
    const evaluaciones = parsearEvaluaciones(hojas.Evaluaciones, cortes, temas, errores);

    const cortesProgramacion = cortes
      .slice()
      .sort((a, b) => a.numero_corte - b.numero_corte)
      .map((corte) => ({
        numero_corte: corte.numero_corte,
        nombre_corte: corte.nombre_corte,
        ponderacion_corte: corte.ponderacion_corte,
        temas: temas
          .filter((tema) => tema.numero_corte === corte.numero_corte)
          .sort((a, b) => a.orden - b.orden)
          .map((tema) => ({
            titulo: tema.titulo,
            descripcion: tema.descripcion,
            orden: tema.orden,
          })),
        evaluaciones: evaluaciones
          .filter((ev) => ev.numero_corte === corte.numero_corte)
          .map((ev) => ({
            titulo: ev.titulo,
            ponderacion: ev.ponderacion,
            nota_maxima: ev.nota_maxima,
            tema_titulos: ev.tema_titulos,
          })),
      }));

    return { programacion: { cortes: cortesProgramacion }, errores };
  },

  async generarPlantillaNotas({
    evaluaciones = [],
    estudiantes = [],
    calificaciones = [],
    materia = null,
    corte = null,
  }) {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Sistema de Tutorías Académicas';
    workbook.created = new Date();

    const notas = workbook.addWorksheet('Notas');
    const totalColumnas = 3 + evaluaciones.length;
    const ultimaColumna = totalColumnas; // cedula, nombre, evaluaciones..., nota del corte

    const titulo = materia
      ? `ACTA DE NOTAS — ${materia.nombre} (${materia.codigo})`
      : 'ACTA DE NOTAS';
    notas.mergeCells(1, 1, 1, ultimaColumna);
    const celdaTitulo = notas.getCell(1, 1);
    celdaTitulo.value = titulo;
    celdaTitulo.font = { bold: true, size: 15, color: { argb: 'FFFFFFFF' } };
    celdaTitulo.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF6D5BA6' } };
    celdaTitulo.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    notas.getRow(1).height = 26;

    const partesMeta = [];
    if (materia?.periodo) partesMeta.push(`Período: ${materia.periodo}`);
    if (corte) {
      partesMeta.push(
        `Corte ${corte.numero_corte}: ${corte.nombre_corte} (${corte.ponderacion_corte}%)`,
      );
    }
    if (materia?.escala_maxima != null) {
      partesMeta.push(`Escala: 0–${materia.escala_maxima}`);
    }
    notas.mergeCells(2, 1, 2, ultimaColumna);
    const celdaMeta = notas.getCell(2, 1);
    celdaMeta.value = partesMeta.join('  ·  ');
    celdaMeta.font = { size: 10, color: { argb: 'FF564F6B' } };
    celdaMeta.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    notas.getRow(2).height = 20;

    const filaEncabezados = 4;
    const encabezados = ['cedula', 'nombre', ...evaluaciones.map((ev) => ev.titulo), 'Nota del corte'];
    const rowEncabezados = notas.getRow(filaEncabezados);
    encabezados.forEach((valor, indice) => {
      const celda = rowEncabezados.getCell(indice + 1);
      celda.value = valor;
      celda.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
      celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4E7DA8' } };
      celda.alignment = {
        vertical: 'middle',
        horizontal: indice >= 2 ? 'center' : 'left',
        wrapText: true,
      };
      celda.border = {
        top: { style: 'thin', color: { argb: 'FFB8C4D9' } },
        bottom: { style: 'thin', color: { argb: 'FFB8C4D9' } },
        left: { style: 'thin', color: { argb: 'FFB8C4D9' } },
        right: { style: 'thin', color: { argb: 'FFB8C4D9' } },
      };
    });
    rowEncabezados.height = 28;

    const anchos = [18, 34, ...evaluaciones.map(() => 14), 14];
    anchos.forEach((ancho, indice) => {
      notas.getColumn(indice + 1).width = ancho;
    });
    notas.views = [{ state: 'frozen', ySplit: filaEncabezados }];
    notas.autoFilter = {
      from: { row: filaEncabezados, column: 1 },
      to: { row: filaEncabezados, column: ultimaColumna },
    };

    const calificacionesPorClave = new Map(
      calificaciones.map((cal) => [
        `${cal.inscripcion_id}:${cal.evaluacion_id}`,
        cal.calificacion_obtenida,
      ]),
    );
    const bordeDato = {
      top: { style: 'thin', color: { argb: 'FFD7DEEA' } },
      bottom: { style: 'thin', color: { argb: 'FFD7DEEA' } },
      left: { style: 'thin', color: { argb: 'FFD7DEEA' } },
      right: { style: 'thin', color: { argb: 'FFD7DEEA' } },
    };

    estudiantes.forEach((estudiante, indice) => {
      const rowNumber = filaEncabezados + 1 + indice;
      const row = notas.getRow(rowNumber);
      row.getCell(1).value = estudiante.cedula;
      row.getCell(2).value = estudiante.nombre;
      const evaluacionesEstudiante = [];
      evaluaciones.forEach((evaluacion, indiceEval) => {
        const calificacion =
          calificacionesPorClave.get(
            `${estudiante.inscripcion_id}:${evaluacion.id}`,
          ) ?? null;
        const celda = row.getCell(3 + indiceEval);
        celda.value = calificacion;
        celda.numFmt = '0.00';
        celda.alignment = { horizontal: 'center' };
        evaluacionesEstudiante.push({
          calificacion_obtenida: calificacion,
          nota_maxima: evaluacion.nota_maxima,
          ponderacion: evaluacion.ponderacion,
        });
      });
      const calculo = notaCorte(evaluacionesEstudiante, materia?.escala_maxima ?? 20);
      const celdaNota = row.getCell(3 + evaluaciones.length);
      celdaNota.value = calculo.nota;
      celdaNota.numFmt = '0.00';
      celdaNota.font = { bold: true };
      celdaNota.alignment = { horizontal: 'center' };

      for (let col = 1; col <= ultimaColumna; col += 1) {
        const celda = row.getCell(col);
        celda.border = bordeDato;
        if (indice % 2 === 1) {
          celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF6F8FC' } };
        }
      }
    });

    const mapa = workbook.addWorksheet('Mapa');
    mapa.columns = [
      { header: 'columna', key: 'columna', width: 10 },
      { header: 'evaluacion_id', key: 'evaluacion_id', width: 16 },
    ];
    evaluaciones.forEach((evaluacion, indice) => {
      const columna = columnaALetra(3 + indice);
      mapa.addRow({ columna, evaluacion_id: evaluacion.id });
    });
    mapa.state = 'hidden';
    mapa.getRow(1).font = { bold: true };

    const buffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(buffer);
  },

  async parsearNotasExcel(buffer) {
    if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
      throw new HttpError(400, 'ARCHIVO_INVALIDO', 'El archivo está vacío o es inválido');
    }

    const workbook = new ExcelJS.Workbook();
    try {
      await workbook.xlsx.load(buffer);
    } catch {
      throw new HttpError(400, 'ARCHIVO_INVALIDO', 'No se pudo leer el archivo .xlsx');
    }

    const errores = [];
    const sheetNotas = workbook.getWorksheet('Notas');
    const sheetMapa = workbook.getWorksheet('Mapa');

    if (!sheetNotas) agregarError(errores, 'Notas', 1, '', 'Falta la hoja "Notas"');
    if (!sheetMapa) agregarError(errores, 'Mapa', 1, '', 'Falta la hoja "Mapa"');
    if (errores.length > 0) return { filas: [], errores };

    const { encabezados: encMapa, faltantes: faltanMapa } = mapearEncabezados(sheetMapa, [
      'columna',
      'evaluacion_id',
    ]);
    if (faltanMapa.length > 0) {
      agregarError(
        errores,
        'Mapa',
        1,
        faltanMapa.join(', '),
        `Faltan columnas obligatorias: ${faltanMapa.join(', ')}`,
      );
    }

    const mapa = new Map();
    if (faltanMapa.length === 0) {
      sheetMapa.eachRow({ includeEmpty: false }, (row, rowNumber) => {
        if (rowNumber === 1) return;
        const letra = texto(row.getCell(encMapa.columna).value);
        const evaluacionId = numero(row.getCell(encMapa.evaluacion_id).value);
        const columna = letraAColumna(letra);
        if (!columna || !Number.isInteger(evaluacionId) || evaluacionId <= 0) {
          agregarError(
            errores,
            'Mapa',
            rowNumber,
            'columna',
            'Fila inválida en la hoja Mapa (columna y evaluacion_id)',
          );
          return;
        }
        mapa.set(columna, evaluacionId);
      });
      if (mapa.size === 0) {
        agregarError(errores, 'Mapa', 2, 'evaluacion_id', 'La hoja Mapa no contiene evaluaciones');
      }
    }

    let filaEncabezadosNotas = null;
    for (let r = 1; r <= Math.min(sheetNotas.rowCount || 0, 20); r += 1) {
      const row = sheetNotas.getRow(r);
      let tieneCedula = false;
      let tieneNombre = false;
      row.eachCell({ includeEmpty: false }, (cell) => {
        const normalizado = normalizarTexto(valorCelda(cell));
        if (normalizado === 'cedula') tieneCedula = true;
        if (normalizado === 'nombre') tieneNombre = true;
      });
      if (tieneCedula && tieneNombre) {
        filaEncabezadosNotas = r;
        break;
      }
    }
    if (!filaEncabezadosNotas) {
      agregarError(
        errores,
        'Notas',
        1,
        'cedula, nombre',
        'No se encontró la fila de encabezados con cedula y nombre',
      );
    }

    const { encabezados: encNotas, faltantes: faltanNotas } =
      filaEncabezadosNotas
        ? mapearEncabezados(sheetNotas, ['cedula', 'nombre'], filaEncabezadosNotas)
        : { encabezados: {}, faltantes: [] };
    if (faltanNotas.length > 0) {
      agregarError(
        errores,
        'Notas',
        filaEncabezadosNotas ?? 1,
        faltanNotas.join(', '),
        `Faltan columnas obligatorias: ${faltanNotas.join(', ')}`,
      );
    }

    if (errores.length > 0) return { filas: [], errores };

    const filas = [];
    const columnasConDatos = [
      encNotas.cedula,
      encNotas.nombre,
      ...mapa.keys(),
    ];

    sheetNotas.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber <= filaEncabezadosNotas) return;
      if (filaSinDatos(row, columnasConDatos)) return;

      const cedula = texto(row.getCell(encNotas.cedula).value);
      const nombre = texto(row.getCell(encNotas.nombre).value);
      const notas = [];

      for (const [columnaNumero, evaluacionId] of mapa.entries()) {
        const celda = row.getCell(columnaNumero);
        const valorCrudo = valorCelda(celda);
        if (valorCrudo === '' || valorCrudo === null || valorCrudo === undefined) continue;
        const valor = numero(valorCrudo);
        const encabezado = texto(
          sheetNotas.getRow(filaEncabezadosNotas).getCell(columnaNumero).value,
        );
        if (!Number.isFinite(valor)) {
          agregarError(
            errores,
            'Notas',
            rowNumber,
            encabezado || columnaALetra(columnaNumero),
            'La calificación debe ser un número',
          );
          continue;
        }
        notas.push({
          evaluacion_id: evaluacionId,
          calificacion_obtenida: valor,
          columna: encabezado || columnaALetra(columnaNumero),
        });
      }

      filas.push({ fila: rowNumber, cedula, nombre, notas });
    });

    return { filas, errores };
  },

  async generarPlantillaAsistencia() {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Sistema de Tutorías Académicas';
    workbook.created = new Date();

    const sheet = workbook.addWorksheet('Asistencia');
    sheet.columns = [
      { header: 'cedula', key: 'cedula', width: 20 },
      { header: 'nombre', key: 'nombre', width: 32 },
      { header: 'fecha', key: 'fecha', width: 14 },
      { header: 'estado', key: 'estado', width: 16 },
      { header: 'numero_corte', key: 'numero_corte', width: 16 },
      { header: 'alerta_manual_asistencia', key: 'alerta_manual_asistencia', width: 26 },
    ];
    sheet.getRow(1).font = { bold: true };

    const buffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(buffer);
  },

  async parsearAsistenciaExcel(buffer) {
    if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
      throw new HttpError(400, 'ARCHIVO_INVALIDO', 'El archivo está vacío o es inválido');
    }

    const workbook = new ExcelJS.Workbook();
    try {
      await workbook.xlsx.load(buffer);
    } catch {
      throw new HttpError(400, 'ARCHIVO_INVALIDO', 'No se pudo leer el archivo .xlsx');
    }

    const errores = [];
    const sheet = workbook.getWorksheet('Asistencia');
    if (!sheet) {
      agregarError(errores, 'Asistencia', 1, '', 'Falta la hoja "Asistencia"');
      return { filas: [], errores };
    }

    const { encabezados, faltantes } = mapearEncabezados(sheet, ['cedula', 'fecha', 'estado']);
    if (faltantes.length > 0) {
      agregarError(
        errores,
        'Asistencia',
        1,
        faltantes.join(', '),
        `Faltan columnas obligatorias: ${faltantes.join(', ')}`,
      );
      return { filas: [], errores };
    }

    const colNombre = encabezados.nombre;
    const colCorte = encabezados.numero_corte;
    const colAlerta = encabezados.alerta_manual_asistencia;
    const columnasConDatos = Object.values(encabezados);
    const estadosValidos = new Set(['presente', 'ausente', 'justificado']);
    const filas = [];

    sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber === 1) return;
      if (filaSinDatos(row, columnasConDatos)) return;

      const cedula = limpiarCedulaAsistencia(row.getCell(encabezados.cedula).value);
      const nombre = colNombre ? texto(row.getCell(colNombre).value) : '';

      const fechaCruda = valorCelda(row.getCell(encabezados.fecha));
      let fecha = '';
      if (fechaCruda instanceof Date) {
        const anio = fechaCruda.getUTCFullYear();
        const mes = String(fechaCruda.getUTCMonth() + 1).padStart(2, '0');
        const dia = String(fechaCruda.getUTCDate()).padStart(2, '0');
        fecha = `${anio}-${mes}-${dia}`;
      } else {
        fecha = String(fechaCruda ?? '').trim();
      }

      const estado = texto(row.getCell(encabezados.estado).value).toLowerCase();

      let valido = true;
      if (!esFechaValida(fecha)) {
        agregarError(
          errores,
          'Asistencia',
          rowNumber,
          'fecha',
          'fecha debe tener formato YYYY-MM-DD',
        );
        valido = false;
      }
      if (!estadosValidos.has(estado)) {
        agregarError(
          errores,
          'Asistencia',
          rowNumber,
          'estado',
          'estado debe ser presente, ausente o justificado',
        );
        valido = false;
      }

      let numeroCorte = null;
      if (colCorte) {
        const valorCorte = valorCelda(row.getCell(colCorte));
        if (valorCorte !== '' && valorCorte !== null && valorCorte !== undefined) {
          const corteNum = numero(valorCorte);
          if (!Number.isInteger(corteNum) || corteNum < 1 || corteNum > 4) {
            agregarError(
              errores,
              'Asistencia',
              rowNumber,
              'numero_corte',
              'numero_corte debe ser un entero entre 1 y 4',
            );
            valido = false;
          } else {
            numeroCorte = corteNum;
          }
        }
      }

      let alertaManual = false;
      if (colAlerta) {
        const valorAlerta = valorCelda(row.getCell(colAlerta));
        if (valorAlerta !== '' && valorAlerta !== null && valorAlerta !== undefined) {
          if (typeof valorAlerta === 'boolean') {
            alertaManual = valorAlerta;
          } else {
            const normalizado = normalizarTexto(valorAlerta);
            if (normalizado === 'si' || normalizado === 'true' || normalizado === '1') {
              alertaManual = true;
            } else if (
              normalizado === 'no' ||
              normalizado === 'false' ||
              normalizado === '0'
            ) {
              alertaManual = false;
            } else {
              agregarError(
                errores,
                'Asistencia',
                rowNumber,
                'alerta_manual_asistencia',
                'alerta_manual_asistencia debe ser SI o NO',
              );
              valido = false;
            }
          }
        }
      }

      if (valido) {
        filas.push({
          fila: rowNumber,
          cedula,
          nombre,
          fecha,
          estado,
          numero_corte: numeroCorte,
          alerta_manual_asistencia: alertaManual,
        });
      }
    });

    return { filas, errores };
  },
};

export default excelService;
