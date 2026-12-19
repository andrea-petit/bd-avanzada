import db from '../config/db.js';
import materiasModel from '../models/materias.model.js';
import notasModel from '../models/notas.model.js';
import programacionModel from '../models/programacion.model.js';
import asistenciasModel from '../models/asistencias.model.js';
import tutoriasModel from '../models/tutorias.model.js';
import alertasModel from '../models/alertas.model.js';
import { obtenerMateriaGestionable } from './materias.service.js';
import { evaluarRiesgo } from './riesgo.reglas.js';
import { notaCorte, notaEvalEscala, resumenAsistencia } from '../utils/calculos.js';
import { HttpError } from '../utils/httpError.js';

const ORDEN_SEVERIDAD = { baja: 1, media: 2, alta: 3 };

function agruparPor(items, claveFn) {
  const mapa = new Map();
  for (const item of items) {
    const clave = claveFn(item);
    if (!mapa.has(clave)) mapa.set(clave, []);
    mapa.get(clave).push(item);
  }
  return mapa;
}

function construirMotivo(corte, motivos) {
  const prefijo = corte ? `Corte ${corte.numero_corte}` : 'Asistencia';
  return `${prefijo}: ${motivos.map((motivo) => motivo.mensaje).join('; ')}`;
}

function agruparMotivosParaAlertas(motivos) {
  const mapa = new Map();
  for (const motivo of motivos) {
    const actual = mapa.get(motivo.tipo);
    if (!actual) {
      mapa.set(motivo.tipo, {
        severidad: motivo.severidad,
        mensajes: [motivo.mensaje],
      });
    } else {
      if (ORDEN_SEVERIDAD[motivo.severidad] > ORDEN_SEVERIDAD[actual.severidad]) {
        actual.severidad = motivo.severidad;
      }
      if (!actual.mensajes.includes(motivo.mensaje)) {
        actual.mensajes.push(motivo.mensaje);
      }
    }
  }
  return mapa;
}

function construirGruposCorte(cortes, evaluacionesPorCorte, asistenciasInscripcion) {
  const grupos = cortes.map((corte) => ({
    corte,
    evaluaciones: evaluacionesPorCorte.get(corte.id) ?? [],
    asistencias: asistenciasInscripcion.filter(
      (asistencia) =>
        asistencia.corte_id !== null &&
        asistencia.corte_id !== undefined &&
        Number(asistencia.corte_id) === Number(corte.id),
    ),
  }));

  const asistenciasSinCorte = asistenciasInscripcion.filter(
    (asistencia) => asistencia.corte_id === null || asistencia.corte_id === undefined,
  );
  if (asistenciasSinCorte.length > 0) {
    grupos.push({
      corte: null,
      evaluaciones: [],
      asistencias: asistenciasSinCorte,
    });
  }

  return grupos;
}

async function evaluarEnCliente(materiaId, inscripcionIds, client) {
  if (Array.isArray(inscripcionIds) && inscripcionIds.length === 0) {
    return { tutoriasCreadas: 0, alertasCreadas: 0 };
  }

  const materia = await materiasModel.buscarPorId(materiaId, client);
  if (!materia) {
    throw new HttpError(404, 'MATERIA_NO_ENCONTRADA', 'Materia no encontrada');
  }

  const [
    inscripcionesTodas,
    cortes,
    temas,
    evaluaciones,
    evaluacionTemas,
    calificaciones,
    asistencias,
  ] = await Promise.all([
    notasModel.listarInscripcionesPorMateria(materiaId, client),
    programacionModel.buscarCortesPorMateria(materiaId, client),
    programacionModel.buscarTemasPorMateria(materiaId, client),
    programacionModel.buscarEvaluacionesPorMateria(materiaId, client),
    programacionModel.buscarEvaluacionTemasPorMateria(materiaId, client),
    notasModel.listarCalificacionesPorMateria(materiaId, client),
    asistenciasModel.listarPorMateria(materiaId, {}, client),
  ]);

  const filtrar = Array.isArray(inscripcionIds);
  const idsPermitidos = filtrar ? new Set(inscripcionIds.map(Number)) : null;
  const inscripciones = filtrar
    ? inscripcionesTodas.filter((inscripcion) =>
        idsPermitidos.has(Number(inscripcion.inscripcion_id)),
      )
    : inscripcionesTodas;

  const temasPorCorte = agruparPor(temas, (tema) => Number(tema.corte_id));
  const evaluacionesPorCorte = agruparPor(evaluaciones, (ev) => Number(ev.corte_id));
  const temasPorEvaluacion = new Map();
  for (const relacion of evaluacionTemas) {
    const evaluacionId = Number(relacion.evaluacion_id);
    if (!temasPorEvaluacion.has(evaluacionId)) temasPorEvaluacion.set(evaluacionId, []);
    temasPorEvaluacion.get(evaluacionId).push(Number(relacion.tema_id));
  }

  const calificacionesPorInscripcion = new Map();
  for (const calificacion of calificaciones) {
    const inscripcionId = Number(calificacion.inscripcion_id);
    if (!calificacionesPorInscripcion.has(inscripcionId)) {
      calificacionesPorInscripcion.set(inscripcionId, new Map());
    }
    calificacionesPorInscripcion
      .get(inscripcionId)
      .set(Number(calificacion.evaluacion_id), Number(calificacion.calificacion_obtenida));
  }

  const asistenciasPorInscripcion = agruparPor(asistencias, (asistencia) =>
    Number(asistencia.inscripcion_id),
  );

  let tutoriasCreadas = 0;
  let alertasCreadas = 0;

  for (const inscripcion of inscripciones) {
    const inscripcionId = Number(inscripcion.inscripcion_id);
    const calificacionesInscripcion = calificacionesPorInscripcion.get(inscripcionId) ?? new Map();
    const asistenciasInscripcion = asistenciasPorInscripcion.get(inscripcionId) ?? [];
    const grupos = construirGruposCorte(cortes, evaluacionesPorCorte, asistenciasInscripcion);

    for (const grupo of grupos) {
      const evalsCalificadas = grupo.evaluaciones
        .map((evaluacion) => {
          const calificacion = calificacionesInscripcion.get(Number(evaluacion.id));
          if (calificacion === undefined) return null;
          return {
            evaluacion_id: Number(evaluacion.id),
            titulo: evaluacion.titulo,
            ponderacion: Number(evaluacion.ponderacion),
            nota_maxima: Number(evaluacion.nota_maxima),
            calificacion_obtenida: calificacion,
            nota_eval_20: notaEvalEscala(
              calificacion,
              evaluacion.nota_maxima,
              materia.escala_maxima,
            ),
            tema_ids: temasPorEvaluacion.get(Number(evaluacion.id)) ?? [],
          };
        })
        .filter(Boolean);

      if (evalsCalificadas.length === 0 && grupo.asistencias.length === 0) {
        continue;
      }

      const calculo = notaCorte(
        evalsCalificadas.map((ev) => ({
          calificacion_obtenida: ev.calificacion_obtenida,
          nota_maxima: ev.nota_maxima,
          ponderacion: ev.ponderacion,
        })),
        materia.escala_maxima,
      );
      const resumen = resumenAsistencia(grupo.asistencias);
      const temasCorteIds = grupo.corte
        ? (temasPorCorte.get(Number(grupo.corte.id)) ?? []).map((tema) => Number(tema.id))
        : [];

      const resultado = evaluarRiesgo({
        notaCorte: calculo.nota,
        evaluaciones: evalsCalificadas.map((ev) => ({
          evaluacion_id: ev.evaluacion_id,
          nota_eval_20: ev.nota_eval_20,
          tema_ids: ev.tema_ids,
        })),
        ausencias: resumen.ausencias,
        porcentajeAsistencia: resumen.porcentaje,
        hayAlertaManual: grupo.asistencias.some(
          (asistencia) => asistencia.alerta_manual_asistencia === true,
        ),
        materia,
        temasCorteIds,
      });

      if (!resultado.requiereTutoria) continue;

      const corteId = grupo.corte ? Number(grupo.corte.id) : null;
      let tutoriaId = null;
      const tutoriaExistente = await tutoriasModel.buscarSugeridaActiva(
        inscripcionId,
        corteId,
        client,
      );

      if (tutoriaExistente) {
        tutoriaId = tutoriaExistente.id;
      } else {
        const motivosBajoRendimiento = resultado.motivos.filter(
          (motivo) => motivo.tipo === 'bajo_rendimiento',
        );
        const evalsBajas = evalsCalificadas.filter(
          (ev) => ev.nota_eval_20 !== null && ev.nota_eval_20 < Number(materia.nota_aprobatoria),
        );
        const disparoPorEvaluacionConcreta =
          motivosBajoRendimiento.some((motivo) => motivo.regla === 'R2') && evalsBajas.length > 0;

        let evaluacionId = null;
        if (disparoPorEvaluacionConcreta) {
          const masBaja = [...evalsBajas].sort((a, b) => a.nota_eval_20 - b.nota_eval_20)[0];
          evaluacionId = masBaja.evaluacion_id;
        }

        const tutoria = await tutoriasModel.crearTutoria(
          {
            inscripcion_id: inscripcionId,
            corte_id: corteId,
            evaluacion_id: evaluacionId,
            origen: 'automatica_sugerida',
            estado: 'sugerida',
            motivo: construirMotivo(grupo.corte, resultado.motivos),
          },
          client,
        );
        tutoriaId = tutoria.id;
        await tutoriasModel.agregarTemas(tutoriaId, resultado.temasSugeridosIds, client);
        tutoriasCreadas += 1;
      }

      const alertasPorTipo = agruparMotivosParaAlertas(resultado.motivos);
      for (const [tipo, info] of alertasPorTipo.entries()) {
        const mensaje = `${inscripcion.nombre ?? 'Estudiante'}: ${info.mensajes.join('; ')}`;
        const alertaExistente = await alertasModel.buscarNoLeidaSimilar(
          {
            profesor_id: materia.profesor_id,
            estudiante_id: inscripcion.estudiante_id,
            materia_id: materia.id,
            corte_id: corteId,
            tipo,
          },
          client,
        );

        if (!alertaExistente) {
          await alertasModel.crearAlerta(
            {
              profesor_id: materia.profesor_id,
              estudiante_id: inscripcion.estudiante_id,
              materia_id: materia.id,
              corte_id: corteId,
              tutoria_id: tutoriaId,
              tipo,
              severidad: info.severidad,
              mensaje,
            },
            client,
          );
          alertasCreadas += 1;
        } else if (
          ORDEN_SEVERIDAD[info.severidad] > ORDEN_SEVERIDAD[alertaExistente.severidad]
        ) {
          await alertasModel.actualizarAlerta(
            alertaExistente.id,
            {
              severidad: info.severidad,
              mensaje,
              tutoria_id: tutoriaId,
            },
            client,
          );
        }
      }
    }
  }

  return { tutoriasCreadas, alertasCreadas };
}

async function evaluarEnTransaccion(materiaId, inscripcionIds) {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const resultado = await evaluarEnCliente(materiaId, inscripcionIds, client);
    await client.query('COMMIT');
    return resultado;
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
}

const riesgoService = {
  async evaluarInscripciones(materiaId, inscripcionIds) {
    return evaluarEnTransaccion(materiaId, inscripcionIds);
  },

  async evaluarMateria(materiaId, user) {
    await obtenerMateriaGestionable(materiaId, user);
    return evaluarEnTransaccion(materiaId, null);
  },
};

export default riesgoService;
