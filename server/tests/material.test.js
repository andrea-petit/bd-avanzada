import './helpers/testEnv.js';
import { describe, it, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { generarToken } from './helpers/authToken.js';

const { default: app } = await import('../app.js');
const { default: tutoriasModel } = await import('../models/tutorias.model.js');
const { default: storageService } = await import('../services/storage.service.js');
const { MAX_CARACTERES_MATERIAL } = await import('../services/storage.service.js');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pdfFixture = fs.readFileSync(path.join(__dirname, 'fixtures', 'material-prueba.pdf'));

const profesorToken = generarToken({ id: 2, rol: 'profesor', cedula: '2000' });
const otroProfesorToken = generarToken({ id: 9, rol: 'profesor', cedula: '9000' });
const estudianteToken = generarToken({ id: 3, rol: 'estudiante', cedula: '3000' });

const tutoriaBase = {
  id: 50,
  inscripcion_id: 20,
  corte_id: 11,
  origen: 'automatica_sugerida',
  estado: 'sugerida',
  materia_id: 1,
  estudiante_id: 3,
  profesor_id: 2,
  material_url: null,
};

describe('Material de apoyo de tutorías', () => {
  afterEach(() => {
    mock.restoreAll();
  });

  it('extrae texto de un PDF real de prueba', async () => {
    const texto = await storageService.extraerTextoArchivo({
      buffer: pdfFixture,
      nombre: 'material-prueba.pdf',
      mimetype: 'application/pdf',
    });
    assert.ok(texto);
    assert.match(texto, /Tutoria de prueba PDF/);
  });

  it('extrae texto plano de un TXT y trunca a 12 000 caracteres', async () => {
    const texto = await storageService.extraerTextoArchivo({
      buffer: Buffer.from('Guía de estudio de álgebra'),
      nombre: 'guia.txt',
      mimetype: 'text/plain',
    });
    assert.equal(texto, 'Guía de estudio de álgebra');

    const largo = 'x'.repeat(MAX_CARACTERES_MATERIAL + 500);
    const truncado = await storageService.extraerTextoArchivo({
      buffer: Buffer.from(largo),
      nombre: 'largo.txt',
      mimetype: 'text/plain',
    });
    assert.equal(truncado.length, MAX_CARACTERES_MATERIAL);
  });

  it('devuelve null para DOCX sin extracción soportada o texto vacío', async () => {
    const docx = await storageService.extraerTextoArchivo({
      buffer: Buffer.from('contenido binario'),
      nombre: 'guia.docx',
      mimetype: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
    assert.equal(docx, null);

    const vacio = await storageService.extraerTextoArchivo({
      buffer: Buffer.from('   '),
      nombre: 'vacio.txt',
      mimetype: 'text/plain',
    });
    assert.equal(vacio, null);
  });

  it('construye la ruta del material saneando el nombre', () => {
    assert.equal(
      storageService.construirRutaMaterial(1, 50, 'Guía de álgebra.pdf'),
      'materia-1/tutoria-50/Guia_de_algebra.pdf',
    );
    assert.equal(
      storageService.construirRutaMaterial(1, 50, '../../secreto.pdf'),
      'materia-1/tutoria-50/secreto.pdf',
    );
  });

  it('sube un PDF, guarda material_url y material_texto_extraido', async () => {
    mock.method(tutoriasModel, 'buscarDetallePorId', async () => tutoriaBase);
    const subirMock = mock.method(storageService, 'subirArchivo', async ({ ruta }) => ({
      url: `https://storage.ejemplo.com/materiales/${ruta}`,
      ruta,
    }));
    const actualizarMock = mock.method(
      tutoriasModel,
      'actualizarMaterial',
      async (id, datos) => ({
        ...tutoriaBase,
        id,
        ...datos,
      }),
    );

    const res = await request(app)
      .post('/api/tutorias/50/material')
      .set('Authorization', `Bearer ${profesorToken}`)
      .attach('archivo', pdfFixture, {
        filename: 'guia.pdf',
        contentType: 'application/pdf',
      });

    assert.equal(res.status, 200);
    assert.equal(subirMock.mock.callCount(), 1);
    assert.equal(subirMock.mock.calls[0].arguments[0].ruta, 'materia-1/tutoria-50/guia.pdf');
    assert.equal(
      res.body.data.material_url,
      'https://storage.ejemplo.com/materiales/materia-1/tutoria-50/guia.pdf',
    );
    assert.match(res.body.data.material_texto_extraido, /Tutoria de prueba PDF/);
    assert.equal(actualizarMock.mock.callCount(), 1);
  });

  it('si falla la extracción guarda igual el material_url con texto null', async () => {
    mock.method(tutoriasModel, 'buscarDetallePorId', async () => tutoriaBase);
    mock.method(storageService, 'subirArchivo', async ({ ruta }) => ({
      url: `https://storage.ejemplo.com/materiales/${ruta}`,
    }));
    mock.method(storageService, 'extraerTextoArchivo', async () => {
      throw new Error('PDF corrupto');
    });
    mock.method(tutoriasModel, 'actualizarMaterial', async (id, datos) => ({
      ...tutoriaBase,
      id,
      ...datos,
    }));

    const res = await request(app)
      .post('/api/tutorias/50/material')
      .set('Authorization', `Bearer ${profesorToken}`)
      .attach('archivo', Buffer.from('no es pdf'), {
        filename: 'roto.pdf',
        contentType: 'application/pdf',
      });

    assert.equal(res.status, 200);
    assert.ok(res.body.data.material_url);
    assert.equal(res.body.data.material_texto_extraido, null);
  });

  it('rechaza extensiones no permitidas con 400', async () => {
    const res = await request(app)
      .post('/api/tutorias/50/material')
      .set('Authorization', `Bearer ${profesorToken}`)
      .attach('archivo', Buffer.from('ejecutable'), {
        filename: 'virus.exe',
        contentType: 'application/octet-stream',
      });

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'ARCHIVO_INVALIDO');
  });

  it('rechaza archivos mayores a 5 MB con 400', async () => {
    const grande = Buffer.alloc(5 * 1024 * 1024 + 1024, 65);
    const res = await request(app)
      .post('/api/tutorias/50/material')
      .set('Authorization', `Bearer ${profesorToken}`)
      .attach('archivo', grande, {
        filename: 'enorme.txt',
        contentType: 'text/plain',
      });

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'ARCHIVO_INVALIDO');
    assert.match(res.body.error.message, /tamaño máximo/);
  });

  it('devuelve 403 a un profesor ajeno y a un estudiante', async () => {
    mock.method(tutoriasModel, 'buscarDetallePorId', async () => tutoriaBase);

    const resAjeno = await request(app)
      .post('/api/tutorias/50/material')
      .set('Authorization', `Bearer ${otroProfesorToken}`)
      .attach('archivo', Buffer.from('hola'), {
        filename: 'guia.txt',
        contentType: 'text/plain',
      });
    assert.equal(resAjeno.status, 403);

    const resEst = await request(app)
      .post('/api/tutorias/50/material')
      .set('Authorization', `Bearer ${estudianteToken}`)
      .attach('archivo', Buffer.from('hola'), {
        filename: 'guia.txt',
        contentType: 'text/plain',
      });
    assert.equal(resEst.status, 403);
  });

  it('devuelve 404 si la tutoría no existe', async () => {
    mock.method(tutoriasModel, 'buscarDetallePorId', async () => null);

    const res = await request(app)
      .post('/api/tutorias/999/material')
      .set('Authorization', `Bearer ${profesorToken}`)
      .attach('archivo', Buffer.from('hola'), {
        filename: 'guia.txt',
        contentType: 'text/plain',
      });

    assert.equal(res.status, 404);
  });
});
