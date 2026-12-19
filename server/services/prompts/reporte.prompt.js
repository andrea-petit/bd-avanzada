export const PROMPT_REPORTE = `Analiza la conversación de tutoría y devuelve SOLO un JSON válido con este esquema:
{
  "resumen_ejecutivo": "string (2-4 oraciones)",
  "puntos_debiles": [{ "tema": "string", "detalle": "string" }],
  "nivel_comprension": "bajo" | "medio" | "alto",
  "requiere_alerta": true | false,
  "recomendaciones": "string"
}
No incluyas texto fuera del JSON.`;

export const INSTRUCCION_EVIDENCIA_INSUFICIENTE =
  'Si la sesión tiene muy pocos mensajes del estudiante (menos de 3), indica explícitamente en "resumen_ejecutivo" que la evidencia es insuficiente.';

export const INSTRUCCION_REINTENTO_JSON =
  'Tu respuesta anterior no era un JSON válido. Devuelve solo JSON válido, sin texto adicional ni bloques de código.';

export function construirMensajesReporte({ materia = {}, mensajes = [] } = {}) {
  const sistema = {
    role: 'system',
    content: `${PROMPT_REPORTE}\n\n${INSTRUCCION_EVIDENCIA_INSUFICIENTE}`,
  };
  const historial = (Array.isArray(mensajes) ? mensajes : [])
    .filter((mensaje) => mensaje.emisor === 'estudiante' || mensaje.emisor === 'ia')
    .map((mensaje) => ({
      role: mensaje.emisor === 'estudiante' ? 'user' : 'assistant',
      content: mensaje.contenido,
    }));

  const contexto = materia.nombre
    ? `Materia: ${materia.nombre} (${materia.codigo ?? ''}). Analiza la conversación anterior y devuelve SOLO el JSON válido solicitado.`
    : 'Analiza la conversación anterior y devuelve SOLO el JSON válido solicitado.';

  return [sistema, ...historial, { role: 'user', content: contexto }];
}
