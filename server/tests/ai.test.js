import './helpers/testEnv.js';
import { describe, it, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';

process.env.OPENROUTER_API_KEY = 'test-openrouter-key';
process.env.OPENROUTER_MODEL = 'deepseek/deepseek-chat';

const { default: aiService } = await import('../services/ai.service.js');
const { construirPromptSistemaTutoria } = await import(
  '../services/prompts/tutoria.prompt.js'
);

const materia = { id: 1, nombre: 'Matemáticas', codigo: 'MAT101' };
const corte = { numero_corte: 1, nombre_corte: 'Corte 1' };
const temas = [{ id: 101, titulo: 'Límites' }, { id: 102, titulo: 'Derivadas' }];
const tutoria = {
  id: 50,
  motivo: 'Promedio del Corte 1: 8.50/20',
  material_texto_extraido: 'Guía de apoyo: repasar límites.',
};
const mensajes = [
  { emisor: 'estudiante', contenido: 'No entiendo los límites' },
  { emisor: 'ia', contenido: 'Empecemos con el concepto de límite.' },
  { emisor: 'sistema', contenido: 'Tutoría iniciada' },
];

const reporteValido = {
  resumen_ejecutivo: 'El estudiante comprende parcialmente el concepto de límite.',
  puntos_debiles: [{ tema: 'Límites', detalle: 'Confunde límites laterales.' }],
  nivel_comprension: 'medio',
  requiere_alerta: false,
  recomendaciones: 'Practicar ejercicios de límites laterales.',
};

function mockClienteIA(respuestas) {
  const llamadas = [];
  let indice = 0;
  const cliente = {
    chat: {
      completions: {
        create: async (args) => {
          llamadas.push(args);
          const contenido =
            typeof respuestas === 'function' ? respuestas(indice) : respuestas[indice];
          indice += 1;
          if (contenido instanceof Error) throw contenido;
          return { choices: [{ message: { content: contenido } }] };
        },
      },
    },
  };
  const crearMock = mock.method(aiService, 'crearCliente', () => cliente);
  return { llamadas, crearMock };
}

describe('Servicio de IA (OpenRouter mockeado)', () => {
  afterEach(() => {
    mock.restoreAll();
  });

  it('construye el prompt de sistema con materia, temas, motivo y material', () => {
    const prompt = construirPromptSistemaTutoria({ tutoria, materia, corte, temas });
    assert.match(prompt, /Eres un tutor académico de la materia Matemáticas \(MAT101\)\./);
    assert.match(prompt, /Corte: 1 — Corte 1/);
    assert.match(prompt, /Temas a reforzar: Límites, Derivadas/);
    assert.match(prompt, /Motivo de la tutoría: Promedio del Corte 1: 8\.50\/20/);
    assert.match(prompt, /<material>\nGuía de apoyo: repasar límites\.\n<\/material>/);
    assert.match(prompt, /Guía la sesión en 3 fases/);
  });

  it('trunca el material a 12 000 caracteres en el prompt', () => {
    const material = `INICIO-${'a'.repeat(13000)}-FINAL`;
    const prompt = construirPromptSistemaTutoria({
      tutoria: { ...tutoria, material_texto_extraido: material },
      materia,
      corte,
      temas,
    });
    assert.ok(prompt.includes('INICIO-'));
    assert.ok(!prompt.includes('-FINAL'));
    const bloque = prompt.match(/<material>\n([\s\S]*?)\n<\/material>/)[1];
    assert.equal(bloque.length, 12000);
  });

  it('generarRespuestaTutoria arma el historial y devuelve el texto de la IA', async () => {
    const { llamadas } = mockClienteIA(['Respuesta del tutor']);

    const texto = await aiService.generarRespuestaTutoria({
      tutoria,
      materia,
      corte,
      temas,
      mensajes,
    });

    assert.equal(texto, 'Respuesta del tutor');
    assert.equal(llamadas.length, 1);
    const { model, messages } = llamadas[0];
    assert.equal(model, 'deepseek/deepseek-chat');
    assert.equal(messages[0].role, 'system');
    assert.match(messages[0].content, /Matemáticas/);
    assert.deepEqual(
      messages.slice(1),
      [
        { role: 'user', content: 'No entiendo los límites' },
        { role: 'assistant', content: 'Empecemos con el concepto de límite.' },
      ],
    );
  });

  it('generarRespuestaTutoria propaga error 502 si la IA falla', async () => {
    mockClienteIA([new Error('timeout')]);
    await assert.rejects(
      () =>
        aiService.generarRespuestaTutoria({
          tutoria,
          materia,
          corte,
          temas,
          mensajes,
        }),
      (err) => err.status === 502 && err.code === 'IA_ERROR',
    );
  });

  it('generarReporteTutoria parsea y valida un JSON válido', async () => {
    const { llamadas } = mockClienteIA([JSON.stringify(reporteValido)]);

    const reporte = await aiService.generarReporteTutoria({ tutoria, materia, mensajes });

    assert.deepEqual(reporte, reporteValido);
    assert.equal(llamadas.length, 1);
    const { messages } = llamadas[0];
    assert.match(messages[0].content, /SOLO un JSON válido/);
    assert.match(messages[0].content, /evidencia es insuficiente/);
    assert.ok(messages.some((m) => m.content === 'No entiendo los límites'));
  });

  it('generarReporteTutoria reintenta una vez si el JSON es inválido', async () => {
    const { llamadas } = mockClienteIA([
      'esto no es json',
      JSON.stringify(reporteValido),
    ]);

    const reporte = await aiService.generarReporteTutoria({ tutoria, materia, mensajes });

    assert.equal(reporte.nivel_comprension, 'medio');
    assert.equal(llamadas.length, 2);
    const segundo = llamadas[1].messages;
    assert.equal(segundo.at(-2).role, 'assistant');
    assert.match(segundo.at(-1).content, /solo JSON válido/i);
  });

  it('generarReporteTutoria falla con 502 tras dos respuestas inválidas', async () => {
    const { llamadas } = mockClienteIA(['inválido 1', 'inválido 2']);

    await assert.rejects(
      () => aiService.generarReporteTutoria({ tutoria, materia, mensajes }),
      (err) => err.status === 502 && err.code === 'IA_REPORTE_INVALIDO',
    );
    assert.equal(llamadas.length, 2);
  });

  it('generarReporteTutoria rechaza un JSON con esquema inválido y reintenta', async () => {
    const { llamadas } = mockClienteIA([
      JSON.stringify({ ...reporteValido, nivel_comprension: 'excelente' }),
      JSON.stringify(reporteValido),
    ]);

    const reporte = await aiService.generarReporteTutoria({ tutoria, materia, mensajes });
    assert.equal(reporte.nivel_comprension, 'medio');
    assert.equal(llamadas.length, 2);
  });

  it('lanza IA_NO_CONFIGURADA si faltan variables de OpenRouter', async () => {
    const key = process.env.OPENROUTER_API_KEY;
    delete process.env.OPENROUTER_API_KEY;
    try {
      await assert.rejects(
        () =>
          aiService.generarRespuestaTutoria({ tutoria, materia, corte, temas, mensajes }),
        (err) => err.status === 503 && err.code === 'IA_NO_CONFIGURADA',
      );
    } finally {
      process.env.OPENROUTER_API_KEY = key;
    }
  });
});
