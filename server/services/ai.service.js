import OpenAI from 'openai';
import { z } from 'zod';
import { HttpError } from '../utils/httpError.js';
import {
  construirMensajesTutoria,
  truncarMaterialParaPrompt,
} from './prompts/tutoria.prompt.js';
import {
  construirMensajesReporte,
  INSTRUCCION_REINTENTO_JSON,
} from './prompts/reporte.prompt.js';

export const reporteSchema = z.object({
  resumen_ejecutivo: z.string().trim().min(1, 'resumen_ejecutivo es obligatorio'),
  puntos_debiles: z.array(
    z.object({
      tema: z.string().trim().min(1, 'tema es obligatorio'),
      detalle: z.string().trim().min(1, 'detalle es obligatorio'),
    }),
  ),
  nivel_comprension: z.enum(['bajo', 'medio', 'alto']),
  requiere_alerta: z.boolean(),
  recomendaciones: z.string().trim().min(1, 'recomendaciones es obligatorio'),
});

function obtenerConfigIA() {
  const apiKey = process.env.OPENROUTER_API_KEY;
  const model = process.env.OPENROUTER_MODEL;
  const baseURL = process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1';

  if (!apiKey || !model) {
    throw new HttpError(
      503,
      'IA_NO_CONFIGURADA',
      'El servicio de IA no está configurado: faltan OPENROUTER_API_KEY y/o OPENROUTER_MODEL',
    );
  }
  return { apiKey, model, baseURL };
}

export function parsearReporteJson(texto) {
  if (typeof texto !== 'string') {
    throw new Error('Respuesta vacía de la IA');
  }
  let limpio = texto.trim();
  const bloque = limpio.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (bloque) limpio = bloque[1].trim();
  const json = JSON.parse(limpio);
  return reporteSchema.parse(json);
}

function contenidoRespuesta(completion) {
  const contenido = completion?.choices?.[0]?.message?.content;
  if (typeof contenido !== 'string' || contenido.trim().length === 0) {
    throw new HttpError(502, 'IA_ERROR', 'La IA devolvió una respuesta vacía');
  }
  return contenido.trim();
}

const aiService = {
  obtenerConfigIA,

  crearCliente() {
    const config = obtenerConfigIA();
    return new OpenAI({
      baseURL: config.baseURL,
      apiKey: config.apiKey,
    });
  },

  async generarRespuestaTutoria({ tutoria, materia, corte, temas, mensajes }) {
    const config = obtenerConfigIA();
    const cliente = this.crearCliente();
    const messages = construirMensajesTutoria({ tutoria, materia, corte, temas, mensajes });

    try {
      const completion = await cliente.chat.completions.create({
        model: config.model,
        messages,
        temperature: 0.4,
      });
      return contenidoRespuesta(completion);
    } catch (err) {
      if (err instanceof HttpError) throw err;
      throw new HttpError(502, 'IA_ERROR', 'No se pudo obtener respuesta del servicio de IA');
    }
  },

  async generarReporteTutoria({ tutoria, materia, mensajes }) {
    const config = obtenerConfigIA();
    const cliente = this.crearCliente();
    const baseMessages = construirMensajesReporte({ materia, mensajes });

    const solicitar = async (messages) =>
      cliente.chat.completions.create({
        model: config.model,
        messages,
        temperature: 0.1,
      });

    let primerTexto;
    try {
      const completion = await solicitar(baseMessages);
      primerTexto = contenidoRespuesta(completion);
    } catch (err) {
      if (err instanceof HttpError) throw err;
      throw new HttpError(502, 'IA_ERROR', 'No se pudo obtener el reporte del servicio de IA');
    }

    try {
      return parsearReporteJson(primerTexto);
    } catch {
      // Reintento único pidiendo solo JSON válido.
    }

    const mensajesReintento = [
      ...baseMessages,
      { role: 'assistant', content: primerTexto },
      { role: 'user', content: INSTRUCCION_REINTENTO_JSON },
    ];

    let segundoTexto;
    try {
      const completion = await solicitar(mensajesReintento);
      segundoTexto = contenidoRespuesta(completion);
    } catch (err) {
      if (err instanceof HttpError) throw err;
      throw new HttpError(502, 'IA_ERROR', 'No se pudo obtener el reporte del servicio de IA');
    }

    try {
      return parsearReporteJson(segundoTexto);
    } catch {
      throw new HttpError(
        502,
        'IA_REPORTE_INVALIDO',
        'La IA no devolvió un reporte válido después del reintento',
      );
    }
  },

  truncarMaterialParaPrompt,
};

export default aiService;
