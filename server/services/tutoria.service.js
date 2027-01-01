import db from '../config/db.js';
import tutoriasModel from '../models/tutorias.model.js';
import inscripcionesModel from '../models/inscripciones.model.js';
import materiasModel from '../models/materias.model.js';
import usuariosModel from '../models/usuarios.model.js';
import programacionModel from '../models/programacion.model.js';
import storageService from './storage.service.js';
import aiService from './ai.service.js';
import alertasModel from '../models/alertas.model.js';
import { HttpError } from '../utils/httpError.js';

export const LIMITE_MENSAJES_TUTORIA = 40;

const ORDEN_SEVERIDAD = { baja: 1, media: 2, alta: 3 };

export const DURACION_TUTORIA_MS = 7 * 24 * 60 * 60 * 1000;

export function calcularFechasTutoria(ahora = new Date()) {
  return {
    fecha_asignacion: ahora,
    fecha_limite: new Date(ahora.getTime() + DURACION_TUTORIA_MS),
  };
}

function esAdmin(user) {
  return user.rol === 'admin';
}

function esProfesorDueno(tutoria, user) {
  return user.rol === 'profesor' && Number(tutoria.profesor_id) === Number(user.id);
}

function esEstudianteDueno(tutoria, user) {
  return user.rol === 'estudiante' && Number(tutoria.estudiante_id) === Number(user.id);
}

function puedeVerTutoria(tutoria, user) {
  return esAdmin(user) || esProfesorDueno(tutoria, user) || esEstudianteDueno(tutoria, user);
}

function exigirProfesorDueno(tutoria, user) {
  if (!(esAdmin(user) || esProfesorDueno(tutoria, user))) {
    throw new HttpError(403, 'SIN_PERMISO', 'No tienes permisos sobre esta tutoría');
  }
}

async function validarTemasDeMateria(materiaId, temaIds) {
  const temas = await programacionModel.buscarTemasPorMateria(materiaId);
  const idsMateria = new Set(temas.map((tema) => Number(tema.id)));
  const invalidos = temaIds.filter((id) => !idsMateria.has(Number(id)));
  if (invalidos.length > 0) {
    throw new HttpError(
      400,
      'VALIDACION',
      'Los temas no pertenecen a la materia',
      invalidos.map((id) => ({
        path: 'tema_ids',
        message: `El tema ${id} no pertenece a la materia`,
      })),
    );
  }
  return [...new Set(temaIds.map(Number))];
}

const tutoriaService = {
  async marcarVencidas(ahora = new Date()) {
    const client = await db.connect();
    let vencidas = 0;
    let alertasCreadas = 0;
    let alertasActualizadas = 0;
    try {
      await client.query('BEGIN');
      const candidatas = await tutoriasModel.listarVencibles(ahora, client);
      const referencia = new Date(ahora).getTime();
      for (const tutoria of candidatas) {
        if (tutoria.estado !== 'asignada' && tutoria.estado !== 'en_progreso') continue;
        if (!tutoria.fecha_limite || new Date(tutoria.fecha_limite).getTime() >= referencia) {
          continue;
        }
        const actualizada = await tutoriasModel.marcarVencida(tutoria.id, client);
        if (!actualizada) continue;
        vencidas += 1;

        const totalVencidas = await tutoriasModel.contarVencidasEstudianteMateria(
          tutoria.estudiante_id,
          tutoria.materia_id,
          client,
        );
        const severidad = totalVencidas >= 2 ? 'alta' : 'media';
        const filtroAlerta = {
          profesor_id: tutoria.profesor_id,
          estudiante_id: tutoria.estudiante_id,
          materia_id: tutoria.materia_id,
          corte_id: tutoria.corte_id ?? null,
          tipo: 'tutoria_vencida',
        };
        const mensaje = `Tutoría vencida en ${tutoria.materia_nombre ?? 'materia'} (${tutoria.materia_codigo ?? ''}): plazo ${tutoria.fecha_limite ? new Date(tutoria.fecha_limite).toISOString() : 'superado'}`;
        const existente = await alertasModel.buscarNoLeidaSimilar(filtroAlerta, client);
        if (!existente) {
          await alertasModel.crearAlerta(
            {
              ...filtroAlerta,
              tutoria_id: tutoria.id,
              severidad,
              mensaje,
            },
            client,
          );
          alertasCreadas += 1;
        } else if (ORDEN_SEVERIDAD[severidad] > ORDEN_SEVERIDAD[existente.severidad]) {
          await alertasModel.actualizarAlerta(
            existente.id,
            { severidad, mensaje, tutoria_id: tutoria.id },
            client,
          );
          alertasActualizadas += 1;
        }
      }
      await client.query('COMMIT');
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // No ocultar el error original.
      }
      throw err;
    } finally {
      client.release();
    }
    return { vencidas, alertasCreadas, alertasActualizadas };
  },

  async listar(user, filtros = {}) {
    await tutoriaService.marcarVencidas();
    const base = {
      estado: filtros.estado ?? null,
      materia_id: filtros.materia_id ?? null,
    };
    if (user.rol === 'admin') {
      return tutoriasModel.listar(base);
    }
    if (user.rol === 'profesor') {
      return tutoriasModel.listar({ ...base, profesor_id: user.id });
    }
    if (user.rol === 'estudiante') {
      return tutoriasModel.listar({ ...base, estudiante_id: user.id });
    }
    throw new HttpError(403, 'SIN_PERMISO', 'Rol no permitido');
  },

  async obtenerDetalle(id, user) {
    const tutoria = await tutoriasModel.buscarDetallePorId(id);
    if (!tutoria) {
      throw new HttpError(404, 'TUTORIA_NO_ENCONTRADA', 'Tutoría no encontrada');
    }
    if (!puedeVerTutoria(tutoria, user)) {
      throw new HttpError(403, 'SIN_PERMISO', 'No tienes permisos sobre esta tutoría');
    }
    const [temas, mensajes, reporte] = await Promise.all([
      tutoriasModel.listarTemas(id),
      tutoriasModel.listarMensajes(id),
      tutoriasModel.buscarReporte(id),
    ]);
    return { ...tutoria, temas, mensajes, reporte };
  },

  async crearManual(datos, user) {
    if (user.rol !== 'profesor' && user.rol !== 'admin') {
      throw new HttpError(403, 'SIN_PERMISO', 'No tienes permisos para crear tutorías');
    }

    const inscripcion = await inscripcionesModel.buscarPorId(datos.inscripcion_id);
    if (!inscripcion) {
      throw new HttpError(404, 'INSCRIPCION_NO_ENCONTRADA', 'Inscripción no encontrada');
    }

    const materia = await materiasModel.buscarPorId(inscripcion.materia_id);
    if (!materia) {
      throw new HttpError(404, 'MATERIA_NO_ENCONTRADA', 'Materia no encontrada');
    }
    if (!esAdmin(user) && Number(materia.profesor_id) !== Number(user.id)) {
      throw new HttpError(403, 'SIN_PERMISO', 'No tienes permisos sobre esta materia');
    }

    if (datos.corte_id !== undefined && datos.corte_id !== null) {
      const cortes = await programacionModel.buscarCortesPorMateria(materia.id);
      if (!cortes.some((corte) => Number(corte.id) === Number(datos.corte_id))) {
        throw new HttpError(400, 'VALIDACION', 'El corte no pertenece a la materia', [
          { path: 'corte_id', message: 'El corte no pertenece a la materia' },
        ]);
      }
    }

    const temaIds = datos.tema_ids ?? [];
    const temasValidados =
      temaIds.length > 0 ? await validarTemasDeMateria(materia.id, temaIds) : [];

    const fechas = calcularFechasTutoria();
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      const creada = await tutoriasModel.crearTutoria(
        {
          inscripcion_id: Number(datos.inscripcion_id),
          corte_id: datos.corte_id ?? null,
          evaluacion_id: null,
          origen: 'manual_docente',
          estado: 'asignada',
          motivo: datos.motivo?.trim() || 'Tutoría manual del docente',
          fecha_asignacion: fechas.fecha_asignacion,
          fecha_limite: fechas.fecha_limite,
        },
        client,
      );
      if (temasValidados.length > 0) {
        await tutoriasModel.agregarTemas(creada.id, temasValidados, client);
      }
      await client.query('COMMIT');
      return creada;
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // No ocultar el error original.
      }
      throw err;
    } finally {
      client.release();
    }
  },

  async solicitar(datos, user) {
    if (user.rol !== 'estudiante') {
      throw new HttpError(403, 'SIN_PERMISO', 'Solo los estudiantes pueden solicitar tutorías');
    }

    const inscripcion = await inscripcionesModel.buscarPorMateriaYEstudiante(
      datos.materia_id,
      user.id,
    );
    if (!inscripcion) {
      throw new HttpError(
        403,
        'NO_INSCRITO',
        'Debes estar inscrito en la materia para solicitar una tutoría',
      );
    }

    const estudiante = await usuariosModel.buscarPorId(user.id);
    if (!estudiante || estudiante.estado !== 'activo') {
      throw new HttpError(403, 'CUENTA_INACTIVA', 'Tu cuenta debe estar activa para solicitar tutorías');
    }

    const materia = await materiasModel.buscarPorId(datos.materia_id);
    if (!materia) {
      throw new HttpError(404, 'MATERIA_NO_ENCONTRADA', 'Materia no encontrada');
    }

    const temasMateria = await programacionModel.buscarTemasPorMateria(materia.id);
    const temasPorId = new Map(temasMateria.map((tema) => [Number(tema.id), tema]));
    const temaIdsSolicitados = [...new Set((datos.tema_ids ?? []).map(Number))];
    if (temaIdsSolicitados.length === 0) {
      throw new HttpError(400, 'VALIDACION', 'Debes seleccionar al menos un tema', [
        { path: 'tema_ids', message: 'Debes seleccionar al menos un tema' },
      ]);
    }
    const invalidos = temaIdsSolicitados.filter((id) => !temasPorId.has(id));
    if (invalidos.length > 0) {
      throw new HttpError(
        400,
        'VALIDACION',
        'Los temas no pertenecen a la materia',
        invalidos.map((id) => ({
          path: 'tema_ids',
          message: `El tema ${id} no pertenece a la materia`,
        })),
      );
    }

    const temasSeleccionados = temaIdsSolicitados.map((id) => temasPorId.get(id));
    const cortesUnicos = new Set(
      temasSeleccionados
        .map((tema) => tema.corte_id)
        .filter((id) => id !== null && id !== undefined)
        .map(Number),
    );
    const corteId = cortesUnicos.size === 1 ? [...cortesUnicos][0] : null;

    const solicitudActiva = await tutoriasModel.buscarSolicitudActiva(inscripcion.id);
    if (solicitudActiva) {
      throw new HttpError(
        409,
        'SOLICITUD_ACTIVA',
        'Ya tienes una solicitud de tutoría activa para esta materia',
      );
    }

    const motivo = datos.motivo?.trim() || 'Solicitud de tutoría del estudiante';
    const fechas = calcularFechasTutoria();
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      const creada = await tutoriasModel.crearTutoria(
        {
          inscripcion_id: Number(inscripcion.id),
          corte_id: corteId,
          evaluacion_id: null,
          origen: 'solicitud_estudiante',
          estado: 'asignada',
          motivo,
          fecha_asignacion: fechas.fecha_asignacion,
          fecha_limite: fechas.fecha_limite,
        },
        client,
      );
      await tutoriasModel.agregarTemas(creada.id, temaIdsSolicitados, client);
      await alertasModel.crearAlerta(
        {
          profesor_id: materia.profesor_id,
          estudiante_id: user.id,
          materia_id: materia.id,
          corte_id: corteId,
          tutoria_id: creada.id,
          tipo: 'solicitud_tutoria',
          severidad: 'baja',
          mensaje: `Solicitud de tutoría de ${estudiante.nombre}: ${motivo}`,
        },
        client,
      );
      await client.query('COMMIT');
      return creada;
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // No ocultar el error original.
      }
      throw err;
    } finally {
      client.release();
    }
  },

  async aprobar(id, datos, user) {
    const tutoria = await tutoriasModel.buscarDetallePorId(id);
    if (!tutoria) {
      throw new HttpError(404, 'TUTORIA_NO_ENCONTRADA', 'Tutoría no encontrada');
    }
    exigirProfesorDueno(tutoria, user);
    if (tutoria.estado !== 'sugerida') {
      throw new HttpError(
        409,
        'TRANSICION_INVALIDA',
        `No se puede aprobar una tutoría en estado "${tutoria.estado}"`,
      );
    }

    let temasValidados = null;
    if (datos.tema_ids !== undefined) {
      temasValidados = await validarTemasDeMateria(tutoria.materia_id, datos.tema_ids);
    }

    const fechas = calcularFechasTutoria();
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      const actualizada = await tutoriasModel.aprobarTutoria(
        id,
        {
          fecha_asignacion: fechas.fecha_asignacion,
          fecha_limite: fechas.fecha_limite,
          material_url: datos.material_url ?? null,
        },
        client,
      );
      if (temasValidados !== null) {
        await tutoriasModel.reemplazarTemas(id, temasValidados, client);
      }
      await client.query('COMMIT');
      return actualizada;
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // No ocultar el error original.
      }
      throw err;
    } finally {
      client.release();
    }
  },

  async subirMaterial(id, archivo, user) {
    if (!archivo) {
      throw new HttpError(400, 'ARCHIVO_REQUERIDO', 'Debes adjuntar un archivo de material');
    }
    const tutoria = await tutoriasModel.buscarDetallePorId(id);
    if (!tutoria) {
      throw new HttpError(404, 'TUTORIA_NO_ENCONTRADA', 'Tutoría no encontrada');
    }
    exigirProfesorDueno(tutoria, user);

    const ruta = storageService.construirRutaMaterial(
      tutoria.materia_id,
      tutoria.id,
      archivo.originalname,
    );
    const subida = await storageService.subirArchivo({
      ruta,
      buffer: archivo.buffer,
      contentType: archivo.mimetype || 'application/octet-stream',
    });

    let textoExtraido = null;
    try {
      textoExtraido = await storageService.extraerTextoArchivo({
        buffer: archivo.buffer,
        nombre: archivo.originalname,
        mimetype: archivo.mimetype,
      });
    } catch {
      textoExtraido = null;
    }

    const actualizada = await tutoriasModel.actualizarMaterial(id, {
      material_url: subida.url,
      material_texto_extraido: textoExtraido,
    });
    return actualizada ?? { ...tutoria, material_url: subida.url, material_texto_extraido: textoExtraido };
  },

  async enviarMensaje(id, contenido, user) {
    const tutoria = await tutoriasModel.buscarDetallePorId(id);
    if (!tutoria) {
      throw new HttpError(404, 'TUTORIA_NO_ENCONTRADA', 'Tutoría no encontrada');
    }
    if (!esEstudianteDueno(tutoria, user)) {
      throw new HttpError(
        403,
        'SIN_PERMISO',
        'Solo el estudiante dueño puede enviar mensajes en esta tutoría',
      );
    }
    if (tutoria.estado !== 'asignada' && tutoria.estado !== 'en_progreso') {
      throw new HttpError(
        409,
        'TRANSICION_INVALIDA',
        `No se pueden enviar mensajes en una tutoría en estado "${tutoria.estado}"`,
      );
    }

    const totalMensajes = await tutoriasModel.contarMensajes(id);
    if (totalMensajes >= LIMITE_MENSAJES_TUTORIA) {
      throw new HttpError(
        422,
        'LIMITE_MENSAJES',
        `Se alcanzó el límite de ${LIMITE_MENSAJES_TUTORIA} mensajes; debes cerrar la tutoría`,
      );
    }

    const client = await db.connect();
    let mensajeEstudiante;
    let estado = tutoria.estado;
    try {
      await client.query('BEGIN');
      mensajeEstudiante = await tutoriasModel.crearMensaje(
        {
          tutoria_id: id,
          emisor: 'estudiante',
          contenido,
        },
        client,
      );
      if (tutoria.estado === 'asignada') {
        await tutoriasModel.actualizarEstado(id, 'en_progreso', client);
        estado = 'en_progreso';
      }
      await client.query('COMMIT');
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // No ocultar el error original.
      }
      throw err;
    } finally {
      client.release();
    }

    const [historial, temas] = await Promise.all([
      tutoriasModel.listarMensajes(id),
      tutoriasModel.listarTemas(id),
    ]);

    // Decisión documentada: el mensaje del estudiante ya quedó guardado; si la IA
    // falla se responde 502 y el siguiente envío reutiliza el historial completo.
    const respuesta = await aiService.generarRespuestaTutoria({
      tutoria,
      materia: {
        nombre: tutoria.materia_nombre,
        codigo: tutoria.materia_codigo,
      },
      corte: tutoria.numero_corte
        ? {
            numero_corte: tutoria.numero_corte,
            nombre_corte: tutoria.nombre_corte,
          }
        : null,
      temas,
      mensajes: historial,
    });

    const mensajeIa = await tutoriasModel.crearMensaje({
      tutoria_id: id,
      emisor: 'ia',
      contenido: respuesta,
    });

    return { mensaje_estudiante: mensajeEstudiante, mensaje_ia: mensajeIa, estado };
  },

  async cerrar(id, user) {
    const tutoria = await tutoriasModel.buscarDetallePorId(id);
    if (!tutoria) {
      throw new HttpError(404, 'TUTORIA_NO_ENCONTRADA', 'Tutoría no encontrada');
    }
    if (!(esEstudianteDueno(tutoria, user) || esProfesorDueno(tutoria, user))) {
      throw new HttpError(403, 'SIN_PERMISO', 'No tienes permisos para cerrar esta tutoría');
    }
    if (tutoria.estado === 'asignada') {
      throw new HttpError(
        422,
        'MENSAJES_INSUFICIENTES',
        'Se requiere al menos un mensaje del estudiante antes de cerrar la tutoría',
      );
    }
    if (tutoria.estado !== 'en_progreso') {
      throw new HttpError(
        409,
        'TRANSICION_INVALIDA',
        `No se puede cerrar una tutoría en estado "${tutoria.estado}"`,
      );
    }

    const mensajes = await tutoriasModel.listarMensajes(id);
    const mensajesEstudiante = mensajes.filter((mensaje) => mensaje.emisor === 'estudiante');
    if (mensajesEstudiante.length === 0) {
      throw new HttpError(
        422,
        'MENSAJES_INSUFICIENTES',
        'Se requiere al menos un mensaje del estudiante antes de cerrar la tutoría',
      );
    }

    const reporteIA = await aiService.generarReporteTutoria({
      tutoria,
      materia: { nombre: tutoria.materia_nombre, codigo: tutoria.materia_codigo },
      mensajes,
    });

    const client = await db.connect();
    let tutoriaActualizada;
    let reporteGuardado;
    try {
      await client.query('BEGIN');
      reporteGuardado = await tutoriasModel.crearReporte(
        {
          tutoria_id: id,
          resumen_ejecutivo: reporteIA.resumen_ejecutivo,
          puntos_debiles: reporteIA.puntos_debiles,
          nivel_comprension: reporteIA.nivel_comprension,
          requiere_alerta: reporteIA.requiere_alerta,
          recomendaciones: reporteIA.recomendaciones,
        },
        client,
      );
      tutoriaActualizada = await tutoriasModel.marcarCompletada(id, new Date(), client);

      if (reporteIA.requiere_alerta) {
        const filtroAlerta = {
          profesor_id: tutoria.profesor_id,
          estudiante_id: tutoria.estudiante_id,
          materia_id: tutoria.materia_id,
          corte_id: tutoria.corte_id ?? null,
          tipo: 'bloqueo_critico',
        };
        const existente = await alertasModel.buscarNoLeidaSimilar(filtroAlerta, client);
        const mensajeAlerta = `Bloqueo crítico en tutoría: ${reporteIA.resumen_ejecutivo}`;
        if (!existente) {
          await alertasModel.crearAlerta(
            {
              ...filtroAlerta,
              tutoria_id: id,
              severidad: 'alta',
              mensaje: mensajeAlerta,
            },
            client,
          );
        } else if (ORDEN_SEVERIDAD.alta > ORDEN_SEVERIDAD[existente.severidad]) {
          await alertasModel.actualizarAlerta(
            existente.id,
            { severidad: 'alta', mensaje: mensajeAlerta, tutoria_id: id },
            client,
          );
        }
      }
      await client.query('COMMIT');
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // No ocultar el error original.
      }
      throw err;
    } finally {
      client.release();
    }

    return { tutoria: tutoriaActualizada, reporte: reporteGuardado };
  },

  async obtenerReporte(id, user) {
    const tutoria = await tutoriasModel.buscarDetallePorId(id);
    if (!tutoria) {
      throw new HttpError(404, 'TUTORIA_NO_ENCONTRADA', 'Tutoría no encontrada');
    }
    if (!puedeVerTutoria(tutoria, user)) {
      throw new HttpError(403, 'SIN_PERMISO', 'No tienes permisos sobre esta tutoría');
    }
    const reporte = await tutoriasModel.buscarReporte(id);
    if (!reporte) {
      throw new HttpError(404, 'REPORTE_NO_ENCONTRADO', 'La tutoría aún no tiene reporte');
    }
    return reporte;
  },

  async marcarReporteLeido(id, user) {
    const tutoria = await tutoriasModel.buscarDetallePorId(id);
    if (!tutoria) {
      throw new HttpError(404, 'TUTORIA_NO_ENCONTRADA', 'Tutoría no encontrada');
    }
    exigirProfesorDueno(tutoria, user);
    const reporte = await tutoriasModel.buscarReporte(id);
    if (!reporte) {
      throw new HttpError(404, 'REPORTE_NO_ENCONTRADO', 'La tutoría aún no tiene reporte');
    }
    if (reporte.leido_por_profesor) return reporte;
    return (await tutoriasModel.marcarReporteLeido(id)) ?? reporte;
  },

  async rechazar(id, user) {
    const tutoria = await tutoriasModel.buscarDetallePorId(id);
    if (!tutoria) {
      throw new HttpError(404, 'TUTORIA_NO_ENCONTRADA', 'Tutoría no encontrada');
    }
    const esProfesor = esAdmin(user) || esProfesorDueno(tutoria, user);
    const esEstudiante = esEstudianteDueno(tutoria, user);
    if (!esProfesor && !esEstudiante) {
      throw new HttpError(403, 'SIN_PERMISO', 'No tienes permisos sobre esta tutoría');
    }
    const estadosPermitidos = esProfesor ? ['sugerida'] : ['asignada', 'en_progreso'];
    if (!estadosPermitidos.includes(tutoria.estado)) {
      throw new HttpError(
        409,
        'TRANSICION_INVALIDA',
        `No se puede rechazar una tutoría en estado "${tutoria.estado}"`,
      );
    }
    return tutoriasModel.rechazarTutoria(id);
  },
};

export default tutoriaService;
