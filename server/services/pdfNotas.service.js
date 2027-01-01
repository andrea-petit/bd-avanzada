import { notaCorte } from '../utils/calculos.js';

function escaparTextoPdf(texto) {
  const bytes = Buffer.from(String(texto ?? '').normalize('NFC'), 'latin1');
  let resultado = '';
  for (const byte of bytes) {
    if (byte === 0x28 || byte === 0x29 || byte === 0x5c) {
      resultado += `\\${String.fromCharCode(byte)}`;
    } else if (byte < 32 || byte > 126) {
      resultado += `\\${byte.toString(8).padStart(3, '0')}`;
    } else {
      resultado += String.fromCharCode(byte);
    }
  }
  return resultado;
}

function recortar(texto, maximo) {
  const cadena = String(texto ?? '');
  if (cadena.length <= maximo) return cadena;
  return `${cadena.slice(0, Math.max(0, maximo - 1))}…`;
}

function formatearNumero(valor) {
  if (valor === null || valor === undefined || !Number.isFinite(Number(valor))) return '—';
  return Number(valor).toFixed(2).replace('.', ',');
}

function comandoTexto(x, y, texto, { negrita = false, tamanio = 9 } = {}) {
  const fuente = negrita ? '/F2' : '/F1';
  return `BT ${fuente} ${tamanio} Tf 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm (${escaparTextoPdf(texto)}) Tj ET\n`;
}

function construirPdf(paginas) {
  const objetos = [];
  const kids = [];
  paginas.forEach((contenido, indice) => {
    const paginaNum = 5 + indice * 2;
    const contenidoNum = paginaNum + 1;
    kids.push(`${paginaNum} 0 R`);
    objetos[paginaNum] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] ` +
      `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contenidoNum} 0 R >>`;
    objetos[contenidoNum] =
      `<< /Length ${Buffer.byteLength(contenido, 'latin1')} >>\nstream\n${contenido}endstream`;
  });
  objetos[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objetos[2] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${paginas.length} >>`;
  objetos[3] =
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  objetos[4] =
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  const total = objetos.length - 1;
  for (let i = 1; i <= total; i += 1) {
    offsets[i] = Buffer.byteLength(pdf, 'latin1');
    pdf += `${i} 0 obj\n${objetos[i]}\nendobj\n`;
  }
  const inicioXref = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${total + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= total; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${total + 1} /Root 1 0 R >>\nstartxref\n${inicioXref}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}

export function generarPdfNotas({
  materia = {},
  corte = {},
  evaluaciones = [],
  estudiantes = [],
  calificaciones = [],
}) {
  const calificacionesPorClave = new Map(
    calificaciones.map((cal) => [`${cal.inscripcion_id}:${cal.evaluacion_id}`, cal.calificacion_obtenida]),
  );

  const filas = estudiantes.map((estudiante) => {
    const evalsEstudiante = evaluaciones.map((evaluacion) => {
      const calificacion =
        calificacionesPorClave.get(`${estudiante.inscripcion_id}:${evaluacion.id}`) ?? null;
      return {
        ...evaluacion,
        calificacion_obtenida: calificacion,
      };
    });
    const calculo = notaCorte(
      evalsEstudiante.map((ev) => ({
        calificacion_obtenida: ev.calificacion_obtenida,
        nota_maxima: ev.nota_maxima,
        ponderacion: ev.ponderacion,
      })),
      materia.escala_maxima ?? 20,
    );
    return {
      ...estudiante,
      evaluaciones: evalsEstudiante,
      nota_corte: calculo.nota,
    };
  });

  const margen = 30;
  const anchoPagina = 595;
  const anchoNombre = 160;
  const anchoCedula = 75;
  const anchoNota = 55;
  const anchoDisponibleEval = anchoPagina - margen * 2 - anchoNombre - anchoCedula - anchoNota;
  const anchoEval = Math.min(72, anchoDisponibleEval / Math.max(1, evaluaciones.length));
  const columnas = [
    { clave: 'nombre', titulo: 'Estudiante', ancho: anchoNombre, x: margen },
    { clave: 'cedula', titulo: 'Cédula', ancho: anchoCedula, x: margen + anchoNombre },
    ...evaluaciones.map((evaluacion, indice) => ({
      clave: `eval_${indice}`,
      titulo: recortar(evaluacion.titulo, Math.max(6, Math.floor(anchoEval / 5))),
      ancho: anchoEval,
      x: margen + anchoNombre + anchoCedula + indice * anchoEval,
    })),
    {
      clave: 'nota',
      titulo: 'Nota corte',
      ancho: anchoNota,
      x: margen + anchoNombre + anchoCedula + evaluaciones.length * anchoEval,
    },
  ];

  const filasPorPagina = 38;
  const paginasFilas = [];
  for (let inicio = 0; inicio < Math.max(filas.length, 1); inicio += filasPorPagina) {
    paginasFilas.push(filas.slice(inicio, inicio + filasPorPagina));
  }

  const titulo = `ACTA DE NOTAS — ${materia.nombre ?? 'Materia'} (${materia.codigo ?? ''})`;
  const subtituloPartes = [];
  if (materia.periodo) subtituloPartes.push(`Período: ${materia.periodo}`);
  if (corte.numero_corte != null) {
    subtituloPartes.push(
      `Corte ${corte.numero_corte}: ${corte.nombre_corte ?? ''} (${corte.ponderacion_corte ?? 0}%)`,
    );
  }
  if (materia.escala_maxima != null) subtituloPartes.push(`Escala: 0-${materia.escala_maxima}`);
  const subtitulo = subtituloPartes.join('  ·  ');

  const paginas = paginasFilas.map((filasPagina, indicePagina) => {
    let contenido = '';
    const esPrimera = indicePagina === 0;
    if (esPrimera) {
      contenido += comandoTexto(margen, 796, titulo, { negrita: true, tamanio: 14 });
      contenido += comandoTexto(margen, 778, subtitulo, { tamanio: 9 });
    } else {
      contenido += comandoTexto(margen, 800, titulo, { negrita: true, tamanio: 12 });
    }

    let yCabecera = esPrimera ? 748 : 770;
    contenido += '0.91 0.93 0.97 rg\n';
    contenido += `${margen} ${yCabecera - 18} ${anchoPagina - margen * 2} 18 re f\n`;
    contenido += '0 0 0 rg\n';

    for (const columna of columnas) {
      contenido += comandoTexto(columna.x + 4, yCabecera - 12, columna.titulo, {
        negrita: true,
        tamanio: 8,
      });
    }

    let y = yCabecera - 18;
    contenido += '0.7 G 0.5 w\n';
    contenido += `${margen} ${y} m ${anchoPagina - margen} ${y} l S\n`;
    contenido += '0 G\n';

    filasPagina.forEach((fila) => {
      const yTexto = y - 12;
      const valores = [
        recortar(fila.nombre, 28),
        fila.cedula ?? '',
        ...fila.evaluaciones.map((ev) => formatearNumero(ev.calificacion_obtenida)),
        formatearNumero(fila.nota_corte),
      ];
      columnas.forEach((columna, indiceColumna) => {
        contenido += comandoTexto(columna.x + 4, yTexto, valores[indiceColumna], {
          negrita: columna.clave === 'nota',
          tamanio: 8,
        });
      });
      y -= 16;
      contenido += '0.82 G 0.4 w\n';
      contenido += `${margen} ${y} m ${anchoPagina - margen} ${y} l S\n`;
      contenido += '0 G\n';
    });

    contenido += comandoTexto(
      margen,
      26,
      `Página ${indicePagina + 1} de ${paginasFilas.length} · Generado por el Sistema de Tutorías Académicas`,
      { tamanio: 7 },
    );
    return contenido;
  });

  return construirPdf(paginas);
}

export default { generarPdfNotas };
