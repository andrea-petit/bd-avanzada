export const MENSAJES_ERROR = {
  // Sesión y autenticación
  CREDENCIALES_INVALIDAS: 'La cédula, el correo o la contraseña no son correctos.',
  NO_AUTENTICADO: 'Tu sesión expiró. Inicia sesión de nuevo.',
  TOKEN_INVALIDO: 'Tu sesión expiró. Inicia sesión de nuevo.',
  NO_AUTORIZADO: 'La solicitud no está autorizada.',
  DEMASIADAS_SOLICITUDES: 'Hiciste demasiados intentos. Espera unos minutos antes de volver a intentar.',

  // Activación de cuenta
  NO_EN_NOMINA: 'No encontramos tu cédula en la nómina. Pide a tu profesor que te inscriba antes de activar la cuenta.',
  CUENTA_ACTIVA: 'Esta cuenta ya está activa. Inicia sesión con tu correo y contraseña.',
  CORREO_NO_COINCIDE: 'El correo no coincide con el que registró tu profesor. Usa el mismo correo o pídele que lo corrija.',
  CORREO_EN_USO: 'Ese correo ya está registrado en otra cuenta. Usa otro correo.',
  CUENTA_INACTIVA: 'Tu cuenta aún no está activa. Actívala con tu cédula y correo.',

  // Permisos y reglas generales
  SIN_PERMISO: 'No tienes permiso para hacer esta acción.',
  CAMPO_NO_PERMITIDO: 'No puedes cambiar ese campo.',
  NO_INSCRITO: 'No estás inscrito en esta materia.',
  ROL_INVALIDO: 'El rol seleccionado no es válido.',
  VALIDACION: 'Revisa los datos marcados. Hay campos vacíos o con formato incorrecto.',
  JSON_INVALIDO: 'No pudimos leer los datos enviados. Recarga la página e inténtalo de nuevo.',

  // Materias, inscripciones y programación
  MATERIA_NO_ENCONTRADA: 'No encontramos esta materia. Puede haber sido eliminada.',
  CORTE_NO_ENCONTRADO: 'No encontramos este corte en la materia.',
  INSCRIPCION_DUPLICADA: 'Ese estudiante ya está inscrito en la materia.',
  INSCRIPCION_NO_ENCONTRADA: 'No encontramos la inscripción del estudiante en esta materia.',
  CEDULA_DUPLICADA: 'Ya existe una cuenta con esa cédula.',
  PROFESOR_INVALIDO: 'El docente seleccionado no es válido.',
  CORTE_CON_DEPENDENCIAS: 'No puedes eliminar este corte porque tiene notas, asistencias o tutorías asociadas.',
  EVALUACION_CON_CALIFICACIONES: 'No puedes eliminar esta evaluación porque ya tiene calificaciones.',

  // Notas, asistencia e importaciones
  ARCHIVO_REQUERIDO: 'Selecciona un archivo antes de continuar.',
  ARCHIVO_INVALIDO: 'El archivo no es válido o supera el tamaño permitido.',
  IMPORTACION_INVALIDA: 'El archivo tiene errores. Corrige las filas señaladas y vuelve a importarlo.',
  STORAGE_ERROR: 'No pudimos guardar el archivo. Inténtalo de nuevo en unos minutos.',
  STORAGE_NO_CONFIGURADO: 'El almacenamiento de archivos no está configurado. Avisa al administrador.',

  // Tutorías e IA
  TUTORIA_NO_ENCONTRADA: 'No encontramos esta tutoría o no tienes acceso a ella.',
  SOLICITUD_ACTIVA: 'Ya tienes una solicitud abierta para esta materia. Continúa la conversación en Mis tutorías.',
  TRANSICION_INVALIDA: 'La tutoría cambió de estado. Recarga la página para ver su estado actual.',
  LIMITE_MENSAJES: 'Esta tutoría llegó al límite de 40 mensajes. Finalízala para recibir tu informe.',
  MENSAJES_INSUFICIENTES: 'Primero conversa con la tutora: envía al menos un mensaje antes de finalizar.',
  IA_ERROR: 'La tutora no pudo responder en este momento. Tu mensaje quedó guardado; escríbele de nuevo para reintentar.',
  IA_REPORTE_INVALIDO: 'No pudimos generar un informe válido. La tutoría sigue abierta; vuelve a intentar finalizarla.',
  IA_NO_CONFIGURADA: 'La tutora IA no está configurada en este entorno. Avisa al administrador.',
  REPORTE_NO_ENCONTRADO: 'La tutoría aún no tiene informe.',

  // Alertas y usuarios
  ALERTA_NO_ENCONTRADA: 'No encontramos esta alerta.',
  USUARIO_NO_ENCONTRADO: 'No encontramos este usuario.',
  ESTUDIANTE_NO_ENCONTRADO: 'No encontramos este estudiante.',
  NO_PUEDE_INACTIVARSE: 'No puedes inactivar tu propia cuenta.',
  ULTIMO_ADMIN: 'No puedes inactivar ni cambiar de rol al último administrador activo.',
  PROFESOR_CON_MATERIAS: 'Reasigna las materias de este profesor antes de cambiarlo a estudiante.',

  // Conflictos e integridad
  CONFLICTO: 'Ya existe un registro con esos datos.',
  REFERENCIA_INVALIDA: 'El registro está en uso o ya no existe. Recarga la página.',

  // Infraestructura y red
  RUTA_NO_ENCONTRADA: 'La dirección solicitada no existe.',
  ERROR_INTERNO: 'Tuvimos un problema en el servidor. Inténtalo de nuevo en unos minutos.',
  SIN_CONEXION: 'No pudimos conectarnos con el servidor. Revisa tu conexión e inténtalo de nuevo.',
};

const MENSAJE_GENERICO = 'No pudimos completar la acción. Inténtalo de nuevo en unos minutos.';

export function mensajeDeError(error) {
  if (!error) return MENSAJE_GENERICO;
  if (error.name === 'AbortError') return '';
  if (error.code && MENSAJES_ERROR[error.code]) return MENSAJES_ERROR[error.code];
  if (error.status === 0) return MENSAJES_ERROR.SIN_CONEXION;
  return MENSAJE_GENERICO;
}

/**
 * Normaliza los dos formatos de `details` del backend:
 * - validación zod: { path: 'campo.sub', message }
 * - importación xlsx: { hoja, fila, columna, mensaje }
 */
export function detallesDeError(error) {
  const detalles = Array.isArray(error?.details) ? error.details : [];
  return detalles.map((detalle) => {
    if (detalle && typeof detalle === 'object' && 'mensaje' in detalle) {
      return {
        tipo: 'archivo',
        hoja: String(detalle.hoja ?? ''),
        fila: Number(detalle.fila) || 0,
        columna: String(detalle.columna ?? ''),
        mensaje: String(detalle.mensaje ?? ''),
      };
    }
    const ruta = String(detalle?.path ?? '');
    return {
      tipo: 'campo',
      campo: ruta.split('.')[0] || 'general',
      ruta,
      mensaje: String(detalle?.message ?? ''),
    };
  });
}

export function erroresDeCampos(error) {
  const mapa = {};
  for (const detalle of detallesDeError(error)) {
    if (detalle.tipo !== 'campo') continue;
    const clave = detalle.ruta || detalle.campo;
    if (!mapa[clave]) mapa[clave] = detalle.mensaje;
  }
  return mapa;
}

export function mensajeDeCampo(error, campo) {
  const detalle = detallesDeError(error).find(
    (item) => item.tipo === 'campo' && (item.ruta === campo || item.campo === campo),
  );
  return detalle?.mensaje ?? null;
}

export function esErrorDeCampo(error, campo) {
  return Boolean(mensajeDeCampo(error, campo));
}

export function describirDetalleArchivo(detalle) {
  const partes = [];
  if (detalle.hoja) partes.push(`Hoja ${detalle.hoja}`);
  if (detalle.fila > 0) partes.push(`fila ${detalle.fila}`);
  if (detalle.columna) partes.push(`columna ${detalle.columna}`);
  const ubicacion = partes.join(', ');
  return ubicacion ? `${ubicacion}: ${detalle.mensaje}` : detalle.mensaje;
}
