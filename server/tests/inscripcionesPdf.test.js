import './helpers/testEnv.js';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import inscripcionesPdfService, {
  claveCedula,
  extraerCedulaDeMatricula,
  normalizarCedula,
} from '../services/inscripcionesPdf.service.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixturePath = path.join(__dirname, 'fixtures', 'lista-inscripcion-prueba.pdf');

function escaparPdf(texto) {
  return String(texto).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function crearPdf(lineas) {
  let contenido = 'BT\n/F1 10 Tf\n';
  let y = 760;
  for (const linea of lineas) {
    contenido += `1 0 0 1 36 ${y} Tm (${escaparPdf(linea)}) Tj\n`;
    y -= 16;
  }
  contenido += 'ET\n';
  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${Buffer.byteLength(contenido, 'latin1')} >>\nstream\n${contenido}endstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (let i = 0; i < objetos.length; i += 1) {
    offsets.push(Buffer.byteLength(pdf, 'latin1'));
    pdf += `${i + 1} 0 obj\n${objetos[i]}\nendobj\n`;
  }
  const inicioXref = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objetos.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${inicioXref}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}

const ENCABEZADO = [
  'ACTA DE EVALUACION',
  'DISENO DE SISTEMAS',
  'PROFESOR(A) ING. HENDRIX ARRIETA',
  'SECCION D3',
  'MATRICULA NOMBRES Y APELLIDOS ASISTENCIA',
];

describe('Parser de lista de inscripción PDF (Acta UNEFA)', () => {
  it('extrae metadata y estudiantes del PDF de ejemplo', async () => {
    const buffer = fs.readFileSync(fixturePath);
    const resultado = await inscripcionesPdfService.parsearListaInscripcionPdf(buffer);

    assert.deepEqual(resultado.errores, []);
    assert.deepEqual(resultado.metadata, {
      materia: 'SIMULACION Y MODELOS',
      profesor: 'GREGORY ALEXANDER CADETTO LAMPE',
      seccion: '07S-2630-D3',
      fecha: '14-03-2026 07:32:57',
    });
    assert.equal(resultado.filas.length, 5);
    assert.deepEqual(resultado.filas[0], {
      fila: 11,
      numero: 1,
      matricula: '2-2021-3026D-V-30111222',
      cedula: 'V-30111222',
      nombre: 'JUAN CARLOS PEREZ GOMEZ',
      asistencia: null,
    });
    assert.equal(resultado.filas[2].cedula, 'E-30333444');
    assert.equal(resultado.filas[4].nombre, 'LUIS FERNANDO CASTRO RUIZ');
  });

  it('normaliza cédulas y extrae la cédula embebida en la matrícula', () => {
    assert.equal(normalizarCedula(' v-27.096.063 '), 'V-27096063');
    assert.equal(normalizarCedula('E-12345678'), 'E-12345678');
    assert.equal(normalizarCedula('28687693'), '28687693');
    assert.equal(claveCedula('V-27.096.063'), '27096063');
    assert.equal(claveCedula('27096063'), '27096063');
    assert.equal(extraerCedulaDeMatricula('2-2021-3026D-V-28687693'), 'V-28687693');
    assert.equal(extraerCedulaDeMatricula('2-2022-3026D-E-12345678'), 'E-12345678');
    assert.equal(extraerCedulaDeMatricula('sin-cedula'), null);
  });

  it('reporta cédulas duplicadas e impide incluir la fila repetida', async () => {
    const buffer = crearPdf([
      ...ENCABEZADO,
      '1 2-2021-3026D-V-30111222 JUAN CARLOS PEREZ GOMEZ',
      '2 2-2022-3026D-V-30111222 JUAN CARLOS PEREZ GOMEZ',
    ]);
    const resultado = await inscripcionesPdfService.parsearListaInscripcionPdf(buffer);

    assert.equal(resultado.filas.length, 1);
    assert.equal(resultado.errores.length, 1);
    assert.equal(resultado.errores[0].columna, 'cedula');
    assert.match(resultado.errores[0].mensaje, /duplicada/i);
  });

  it('reporta filas con matrícula o nombre inválidos', async () => {
    const buffer = crearPdf([
      ...ENCABEZADO,
      '1 MATRICULA_RARA NOMBRE SIN CEDULA',
      '2 2-2021-3026D-V-30222333 ',
    ]);
    const resultado = await inscripcionesPdfService.parsearListaInscripcionPdf(buffer);

    assert.equal(resultado.filas.length, 0);
    assert.equal(resultado.errores.length, 2);
    assert.ok(resultado.errores.some((error) => error.columna === 'matricula'));
    assert.ok(resultado.errores.some((error) => error.columna === 'nombre'));
  });

  it('devuelve error si el PDF no tiene la tabla de estudiantes', async () => {
    const buffer = crearPdf(['ACTA DE EVALUACION', 'SIN TABLA']);
    const resultado = await inscripcionesPdfService.parsearListaInscripcionPdf(buffer);

    assert.equal(resultado.filas.length, 0);
    assert.equal(resultado.errores.length, 1);
    assert.match(resultado.errores[0].mensaje, /tabla de estudiantes/i);
  });

  it('rechaza archivos vacíos o que no son PDF con ARCHIVO_INVALIDO', async () => {
    await assert.rejects(
      () => inscripcionesPdfService.parsearListaInscripcionPdf(Buffer.alloc(0)),
      (error) => error.status === 400 && error.code === 'ARCHIVO_INVALIDO',
    );
    await assert.rejects(
      () =>
        inscripcionesPdfService.parsearListaInscripcionPdf(
          Buffer.from('esto no es un pdf', 'utf8'),
        ),
      (error) => error.status === 400 && error.code === 'ARCHIVO_INVALIDO',
    );
  });
});
