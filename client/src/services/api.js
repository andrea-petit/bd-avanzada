const BASE = (import.meta.env.VITE_API_URL ?? '/api').replace(/\/$/, '');
const CLAVE_TOKEN = 'tutoria.token';

export class ApiError extends Error {
  constructor({ status = 0, code = 'ERROR_INTERNO', message = 'No pudimos completar la solicitud.', details } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let alParExpirarSesion = null;

export function configurarExpiracionSesion(manejador) {
  alParExpirarSesion = manejador;
}

export function obtenerToken() {
  try {
    return localStorage.getItem(CLAVE_TOKEN);
  } catch {
    return null;
  }
}

export function guardarToken(token) {
  try {
    if (token) localStorage.setItem(CLAVE_TOKEN, token);
    else localStorage.removeItem(CLAVE_TOKEN);
  } catch {
    // Si el navegador bloquea el almacenamiento, la sesión dura lo que la pestaña.
  }
}

export function construirQuery(parametros = {}) {
  const busqueda = new URLSearchParams();
  for (const [clave, valor] of Object.entries(parametros)) {
    if (valor === undefined || valor === null || valor === '') continue;
    busqueda.set(clave, String(valor));
  }
  const texto = busqueda.toString();
  return texto ? `?${texto}` : '';
}

export async function solicitar(
  ruta,
  { metodo = 'GET', body, auth = true, signal, headers: cabeceras } = {},
) {
  const headers = new Headers(cabeceras);
  headers.set('Accept', 'application/json');
  if (auth) {
    const token = obtenerToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
  }

  let cuerpo;
  if (body instanceof FormData) {
    // El navegador agrega el boundary de multipart; no fijar Content-Type.
    cuerpo = body;
  } else if (body !== undefined) {
    headers.set('Content-Type', 'application/json');
    cuerpo = JSON.stringify(body);
  }

  let respuesta;
  try {
    respuesta = await fetch(`${BASE}${ruta}`, { method: metodo, headers, body: cuerpo, signal });
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw new ApiError({
      status: 0,
      code: 'SIN_CONEXION',
      message: 'No pudimos conectarnos con el servidor.',
    });
  }

  let payload = null;
  const tipo = respuesta.headers.get('content-type') ?? '';
  if (tipo.includes('application/json')) {
    try {
      payload = await respuesta.json();
    } catch {
      payload = null;
    }
  }

  if (respuesta.status === 401 && auth) {
    alParExpirarSesion?.();
  }

  if (!respuesta.ok || payload?.ok === false) {
    const error = payload?.error;
    let code = error?.code;
    if (!code && respuesta.status === 401) code = 'NO_AUTENTICADO';
    // Vercel corta el cuerpo de la función en ~4,5 MB antes de llegar a Express: 413 sin JSON.
    if (!code && respuesta.status === 413) code = 'ARCHIVO_INVALIDO';
    throw new ApiError({
      status: respuesta.status,
      code: code ?? 'ERROR_INTERNO',
      message: error?.message ?? 'No pudimos completar la solicitud.',
      details: error?.details,
    });
  }

  if (payload && typeof payload === 'object' && 'ok' in payload) return payload.data;
  return payload;
}

function nombreDesdeCabecera(cabecera, respaldo) {
  if (!cabecera) return respaldo;
  const coincidencia = /filename\*?=(?:UTF-8''|")?([^";]+)/i.exec(cabecera);
  if (!coincidencia) return respaldo;
  const nombre = coincidencia[1].replace(/"/g, '').trim();
  try {
    return decodeURIComponent(nombre);
  } catch {
    return nombre;
  }
}

export async function descargar(ruta, { signal } = {}) {
  const headers = new Headers({ Accept: 'application/octet-stream' });
  const token = obtenerToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);

  let respuesta;
  try {
    respuesta = await fetch(`${BASE}${ruta}`, { headers, signal });
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw new ApiError({ status: 0, code: 'SIN_CONEXION', message: 'No pudimos conectarnos con el servidor.' });
  }

  if (!respuesta.ok) {
    let payload = null;
    try {
      payload = await respuesta.json();
    } catch {
      payload = null;
    }
    if (respuesta.status === 401) alParExpirarSesion?.();
    throw new ApiError({
      status: respuesta.status,
      code: payload?.error?.code ?? 'ERROR_INTERNO',
      message: payload?.error?.message ?? 'No pudimos descargar el archivo.',
      details: payload?.error?.details,
    });
  }

  const blob = await respuesta.blob();
  const nombre = nombreDesdeCabecera(
    respuesta.headers.get('content-disposition'),
    'descarga.xlsx',
  );
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
  return nombre;
}

function archivoMultipart(archivo) {
  const formulario = new FormData();
  formulario.append('archivo', archivo);
  return formulario;
}

export const api = {
  auth: {
    login: (datos) => solicitar('/auth/login', { metodo: 'POST', body: datos, auth: false }),
    activar: (datos) => solicitar('/auth/activar', { metodo: 'POST', body: datos, auth: false }),
    me: (opciones) => solicitar('/auth/me', opciones),
  },
  usuarios: {
    listar: (filtros = {}, opciones = {}) => solicitar(`/usuarios${construirQuery(filtros)}`, opciones),
    crear: (datos) => solicitar('/usuarios', { metodo: 'POST', body: datos }),
    actualizar: (id, datos) => solicitar(`/usuarios/${id}`, { metodo: 'PATCH', body: datos }),
    eliminar: (id) => solicitar(`/usuarios/${id}`, { metodo: 'DELETE' }),
  },
  materias: {
    listar: (opciones) => solicitar('/materias', opciones),
    obtener: (id, opciones) => solicitar(`/materias/${id}`, opciones),
    crear: (datos) => solicitar('/materias', { metodo: 'POST', body: datos }),
    actualizar: (id, datos) => solicitar(`/materias/${id}`, { metodo: 'PATCH', body: datos }),
    eliminar: (id) => solicitar(`/materias/${id}`, { metodo: 'DELETE' }),
    estudiantes: (id, opciones) => solicitar(`/materias/${id}/estudiantes`, opciones),
    inscribir: (id, datos) => solicitar(`/materias/${id}/inscripciones`, { metodo: 'POST', body: datos }),
    importarInscripciones: (id, archivo) =>
      solicitar(`/materias/${id}/importar/inscripciones`, {
        metodo: 'POST',
        body: archivoMultipart(archivo),
      }),
    evaluarRiesgo: (id) => solicitar(`/materias/${id}/evaluar-riesgo`, { metodo: 'POST' }),
  },
  programacion: {
    obtener: (materiaId, opciones) => solicitar(`/materias/${materiaId}/programacion`, opciones),
    guardar: (materiaId, programacion) =>
      solicitar(`/materias/${materiaId}/programacion`, { metodo: 'PUT', body: programacion }),
    descargarPlantilla: (materiaId, opciones) =>
      descargar(`/materias/${materiaId}/plantillas/programacion`, opciones),
    importar: (materiaId, archivo) =>
      solicitar(`/materias/${materiaId}/importar/programacion`, {
        metodo: 'POST',
        body: archivoMultipart(archivo),
      }),
  },
  notas: {
    obtener: (materiaId, corteId, opciones) =>
      solicitar(`/materias/${materiaId}/cortes/${corteId}/notas`, opciones),
    guardar: (materiaId, corteId, items) =>
      solicitar(`/materias/${materiaId}/cortes/${corteId}/notas`, { metodo: 'PUT', body: { items } }),
    descargarPlantilla: (materiaId, corteId, opciones) =>
      descargar(`/materias/${materiaId}/cortes/${corteId}/plantilla-notas`, opciones),
    descargarPdf: (materiaId, corteId, opciones) =>
      descargar(`/materias/${materiaId}/cortes/${corteId}/notas.pdf`, opciones),
    importar: (materiaId, corteId, archivo) =>
      solicitar(`/materias/${materiaId}/cortes/${corteId}/importar/notas`, {
        metodo: 'POST',
        body: archivoMultipart(archivo),
      }),
    importarActa: (materiaId, archivo) =>
      solicitar(`/materias/${materiaId}/importar/notas-acta`, {
        metodo: 'POST',
        body: archivoMultipart(archivo),
      }),
  },
  asistencias: {
    listar: (materiaId, filtros = {}, opciones = {}) =>
      solicitar(`/materias/${materiaId}/asistencias${construirQuery(filtros)}`, opciones),
    guardar: (materiaId, items) =>
      solicitar(`/materias/${materiaId}/asistencias`, { metodo: 'PUT', body: { items } }),
    descargarPlantilla: (materiaId, opciones) =>
      descargar(`/materias/${materiaId}/plantilla-asistencia`, opciones),
    importar: (materiaId, archivo) =>
      solicitar(`/materias/${materiaId}/importar/asistencia`, {
        metodo: 'POST',
        body: archivoMultipart(archivo),
      }),
  },
  estudiante: {
    misNotas: (materiaId, opciones) =>
      solicitar(`/estudiante/materias/${materiaId}/notas`, opciones),
  },
  tutorias: {
    listar: (filtros = {}, opciones = {}) => solicitar(`/tutorias${construirQuery(filtros)}`, opciones),
    obtener: (id, opciones) => solicitar(`/tutorias/${id}`, opciones),
    crear: (datos) => solicitar('/tutorias', { metodo: 'POST', body: datos }),
    solicitar: (datos) => solicitar('/tutorias/solicitud', { metodo: 'POST', body: datos }),
    aprobar: (id, datos = {}) => solicitar(`/tutorias/${id}/aprobar`, { metodo: 'PATCH', body: datos }),
    rechazar: (id) => solicitar(`/tutorias/${id}/rechazar`, { metodo: 'PATCH' }),
    enviarMensaje: (id, contenido, { signal } = {}) =>
      solicitar(`/tutorias/${id}/mensajes`, { metodo: 'POST', body: { contenido }, signal }),
    cerrar: (id) => solicitar(`/tutorias/${id}/cerrar`, { metodo: 'POST' }),
    reporte: (id, opciones) => solicitar(`/tutorias/${id}/reporte`, opciones),
    marcarReporteLeido: (id) => solicitar(`/tutorias/${id}/reporte/leido`, { metodo: 'PATCH' }),
    subirMaterial: (id, archivo) =>
      solicitar(`/tutorias/${id}/material`, { metodo: 'POST', body: archivoMultipart(archivo) }),
  },
  alertas: {
    listar: (filtros = {}, opciones = {}) => solicitar(`/alertas${construirQuery(filtros)}`, opciones),
    marcarLeida: (id) => solicitar(`/alertas/${id}/leida`, { metodo: 'PATCH' }),
    marcarTodasLeidas: () => solicitar('/alertas/leer-todas', { metodo: 'PATCH' }),
  },
};
