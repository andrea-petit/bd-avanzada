import env from '../config/env.js';
import { HttpError } from '../utils/httpError.js';

export const MAX_CARACTERES_MATERIAL = 12000;

export function truncarTexto(texto, max = MAX_CARACTERES_MATERIAL) {
  if (typeof texto !== 'string') return null;
  const limpio = texto.trim();
  if (!limpio) return null;
  return limpio.length > max ? limpio.slice(0, max) : limpio;
}

export function construirRutaMaterial(materiaId, tutoriaId, nombreOriginal) {
  const base = String(nombreOriginal || 'archivo').split(/[\\/]/).pop();
  const limpio =
    base
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, '_')
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .replace(/_+/g, '_')
      .slice(-120) || 'archivo';
  return `materia-${materiaId}/tutoria-${tutoriaId}/${limpio}`;
}

async function extraerTextoPdf(buffer) {
  const { PDFParse } = await import('pdf-parse');
  const parser = new PDFParse({ data: buffer });
  try {
    const resultado = await parser.getText();
    return resultado?.text ?? '';
  } finally {
    if (typeof parser.destroy === 'function') {
      try {
        await parser.destroy();
      } catch {
        // No ocultar el resultado de la extracción.
      }
    }
  }
}

const storageService = {
  async subirArchivo({ ruta, buffer, contentType = 'application/octet-stream' }) {
    if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
      throw new HttpError(
        503,
        'STORAGE_NO_CONFIGURADO',
        'El almacenamiento de archivos no está configurado',
      );
    }
    const baseUrl = env.SUPABASE_URL.replace(/\/+$/, '');
    const bucket = env.SUPABASE_BUCKET_MATERIALES || 'materiales';
    const rutaCodificada = ruta
      .split('/')
      .map((segmento) => encodeURIComponent(segmento))
      .join('/');

    const respuesta = await fetch(`${baseUrl}/storage/v1/object/${bucket}/${rutaCodificada}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
        apikey: env.SUPABASE_SERVICE_ROLE_KEY,
        'Content-Type': contentType,
        'x-upsert': 'true',
      },
      body: buffer,
    });

    if (!respuesta.ok) {
      throw new HttpError(
        502,
        'STORAGE_ERROR',
        `No se pudo subir el archivo al almacenamiento (estado ${respuesta.status})`,
      );
    }

    return {
      bucket,
      ruta,
      url: `${baseUrl}/storage/v1/object/public/${bucket}/${rutaCodificada}`,
    };
  },

  async extraerTextoArchivo({ buffer, nombre = '', mimetype = '' }) {
    const nombreMinusculas = String(nombre).toLowerCase();
    const tipo = String(mimetype).toLowerCase();

    let texto = null;
    if (nombreMinusculas.endsWith('.pdf') || tipo === 'application/pdf') {
      texto = await extraerTextoPdf(buffer);
    } else if (nombreMinusculas.endsWith('.txt') || tipo === 'text/plain') {
      texto = buffer.toString('utf8');
    }

    return truncarTexto(texto);
  },

  construirRutaMaterial,
  truncarTexto,
};

export default storageService;
