export const ESTADO_TUTORIA = {
  sugerida: { texto: 'Sugerida', tono: 'aviso' },
  asignada: { texto: 'Asignada', tono: 'info' },
  en_progreso: { texto: 'En progreso', tono: 'ia' },
  completada: { texto: 'Completada', tono: 'ok' },
  vencida: { texto: 'Vencida', tono: 'peligro' },
  rechazada: { texto: 'Rechazada', tono: 'neutral' },
};

export const ORIGEN_TUTORIA = {
  automatica_sugerida: 'Sugerida por el sistema',
  manual_docente: 'Creada por el docente',
  solicitud_estudiante: 'Solicitud del estudiante',
};

export const SEVERIDAD_ALERTA = {
  baja: { texto: 'Severidad baja', tono: 'neutral' },
  media: { texto: 'Severidad media', tono: 'aviso' },
  alta: { texto: 'Severidad alta', tono: 'peligro' },
};

export const TIPO_ALERTA = {
  bajo_rendimiento: 'Bajo rendimiento',
  inasistencia: 'Inasistencia',
  tutoria_vencida: 'Tutoría vencida',
  bloqueo_critico: 'Bloqueo crítico',
  solicitud_tutoria: 'Solicitud de tutoría',
};

export const ESTADO_CUENTA = {
  activo: { texto: 'Activo', tono: 'ok' },
  pendiente: { texto: 'Pendiente de registro', tono: 'aviso' },
  inactivo: { texto: 'Inactivo', tono: 'neutral' },
};

export const NIVEL_COMPRENSION = {
  bajo: { texto: 'Comprensión baja', tono: 'peligro' },
  medio: { texto: 'Comprensión media', tono: 'aviso' },
  alto: { texto: 'Comprensión alta', tono: 'ok' },
};

export const ESTADO_ASISTENCIA = {
  presente: { texto: 'Presente', tono: 'ok' },
  ausente: { texto: 'Ausente', tono: 'peligro' },
  justificado: { texto: 'Justificado', tono: 'aviso' },
};

export const NOMBRE_ROL = {
  admin: 'Administrador',
  profesor: 'Profesor',
  estudiante: 'Estudiante',
};

export function etiquetaDe(mapa, clave, respaldo = 'Sin estado') {
  return mapa[clave] ?? { texto: respaldo, tono: 'neutral' };
}
