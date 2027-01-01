import './helpers/testEnv.js';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ExcelJS from 'exceljs';
import notasActaService from '../services/notasActa.service.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixturePath = path.join(__dirname, 'fixtures', 'acta-notas-provisional-prueba.xlsx');

async function cargarFixture() {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(fs.readFileSync(fixturePath));
  return workbook;
}

async function bufferDe(workbook) {
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

describe('Parser del acta provisional de notas (4 cortes)', () => {
  it('extrae metadata, 4 cortes con actividades y notas del ejemplo', async () => {
    const resultado = await notasActaService.parsearActaProvisionalNotas(
      fs.readFileSync(fixturePath),
    );

    assert.deepEqual(resultado.errores, []);
    assert.deepEqual(resultado.metadata, {
      materia: 'DISENO DE SISTEMAS',
      periodo: '2-2025',
      docente: 'ING. HENDRIX ARRIETA',
      carrera: 'INGENIERIA DE SISTEMAS',
      semestre: '6',
      seccion: 'D3',
    });
    assert.equal(resultado.cortes.length, 4);
    assert.deepEqual(
      resultado.cortes.map((corte) => ({
        numero: corte.numero_corte,
        ponderacion: corte.ponderacion_corte,
        actividades: corte.actividades.map((actividad) => [
          actividad.titulo,
          actividad.peso_final,
          actividad.ponderacion_corte_pct,
        ]),
      })),
      [
        { numero: 1, ponderacion: 25, actividades: [['ICD', 0.05, 20], ['T', 0.05, 20], ['EE', 0.15, 60]] },
        { numero: 2, ponderacion: 25, actividades: [['EP', 0.15, 60], ['INF.', 0.1, 40]] },
        { numero: 3, ponderacion: 25, actividades: [['EE', 0.15, 60], ['INF', 0.1, 40]] },
        { numero: 4, ponderacion: 25, actividades: [['PTO', 0.15, 60], ['DFSA', 0.1, 40]] },
      ],
    );

    assert.equal(resultado.filas.length, 3);
    const primera = resultado.filas[0];
    assert.equal(primera.fila, 13);
    assert.equal(primera.cedula, 'V-30000001');
    assert.equal(primera.nombre, 'PEREZ GOMEZ JUAN CARLOS');
    assert.deepEqual(
      primera.notas.map((nota) => [nota.numero_corte, nota.actividad, nota.calificacion]),
      [
        [1, 'ICD', 17],
        [1, 'T', 16],
        [1, 'EE', 19.8],
        [2, 'EP', 0],
        [2, 'INF.', 18],
        [3, 'EE', 19],
        [3, 'INF', 0],
        [4, 'PTO', 20],
        [4, 'DFSA', 20],
      ],
    );
    assert.equal(resultado.filas[2].cedula, 'E-30000003');
    assert.equal(resultado.filas[2].notas.length, 6);
    assert.equal(resultado.cortes[0].actividades[0].notas.length, 3);
  });

  it('detecta actividades en columnas opcionales cuando tienen título y peso válidos', async () => {
    const workbook = await cargarFixture();
    const sheet = workbook.getWorksheet('MATERIA PRUEBA');
    sheet.getRow(12).getCell(10).value = 0.1;
    sheet.getRow(12).getCell(11).value = 'PARTICIPACION';
    sheet.getRow(12).getCell(12).value = 0.05;
    sheet.getRow(13).getCell(11).value = 15;
    const resultado = await notasActaService.parsearActaProvisionalNotas(
      await bufferDe(workbook),
    );

    assert.deepEqual(resultado.errores, []);
    const corte1 = resultado.cortes[0];
    assert.equal(corte1.actividades.length, 4);
    assert.equal(corte1.actividades[3].titulo, 'PARTICIPACION');
    assert.equal(corte1.actividades[3].peso_final, 0.05);
    assert.equal(corte1.actividades[3].ponderacion_corte_pct, 20);
    assert.equal(corte1.actividades[3].notas.length, 1);
    assert.ok(
      resultado.filas[0].notas.some(
        (nota) => nota.actividad === 'PARTICIPACION' && nota.calificacion === 15,
      ),
    );
  });

  it('reporta error si las ponderaciones activas del corte no suman 25%', async () => {
    const workbook = await cargarFixture();
    const sheet = workbook.getWorksheet('MATERIA PRUEBA');
    sheet.getRow(12).getCell(10).value = 0.1;
    const resultado = await notasActaService.parsearActaProvisionalNotas(
      await bufferDe(workbook),
    );

    assert.ok(
      resultado.errores.some((error) =>
        /corte 1 deben sumar 25%/i.test(error.mensaje),
      ),
    );
  });

  it('reporta calificaciones no numéricas o fuera de rango por fila/actividad', async () => {
    const workbook = await cargarFixture();
    const sheet = workbook.getWorksheet('MATERIA PRUEBA');
    sheet.getRow(13).getCell(5).value = 25;
    sheet.getRow(14).getCell(7).value = 'abc';
    const resultado = await notasActaService.parsearActaProvisionalNotas(
      await bufferDe(workbook),
    );

    assert.equal(resultado.errores.length, 2);
    assert.ok(
      resultado.errores.some(
        (error) => error.fila === 13 && /ICD/.test(error.columna) && /entre 0 y 20/.test(error.mensaje),
      ),
    );
    assert.ok(
      resultado.errores.some(
        (error) => error.fila === 14 && /T/.test(error.columna) && /número/.test(error.mensaje),
      ),
    );
  });

  it('reporta cédula duplicada y errores de estructura', async () => {
    const workbook = await cargarFixture();
    const sheet = workbook.getWorksheet('MATERIA PRUEBA');
    sheet.getRow(14).getCell(2).value = 'V-30000001';
    const resultadoDuplicado = await notasActaService.parsearActaProvisionalNotas(
      await bufferDe(workbook),
    );
    assert.ok(
      resultadoDuplicado.errores.some((error) => /duplicada/i.test(error.mensaje)),
    );

    const vacio = new ExcelJS.Workbook();
    vacio.addWorksheet('Sin estructura');
    const resultadoVacio = await notasActaService.parsearActaProvisionalNotas(
      await bufferDe(vacio),
    );
    assert.equal(resultadoVacio.filas.length, 0);
    assert.equal(resultadoVacio.cortes.length, 0);
    assert.ok(resultadoVacio.errores.length > 0);
  });

  it('rechaza archivos vacíos o que no son xlsx con ARCHIVO_INVALIDO', async () => {
    await assert.rejects(
      () => notasActaService.parsearActaProvisionalNotas(Buffer.alloc(0)),
      (error) => error.status === 400 && error.code === 'ARCHIVO_INVALIDO',
    );
    await assert.rejects(
      () => notasActaService.parsearActaProvisionalNotas(Buffer.from('no es xlsx')),
      (error) => error.status === 400 && error.code === 'ARCHIVO_INVALIDO',
    );
  });
});
