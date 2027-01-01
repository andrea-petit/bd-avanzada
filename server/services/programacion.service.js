import db from '../config/db.js';
import programacionModel from '../models/programacion.model.js';
import excelService from './excel.service.js';
import {
  obtenerMateriaGestionable,
  obtenerMateriaVisible,
} from './materias.service.js';
import { HttpError } from '../utils/httpError.js';

const TOLERANCIA = 0.01;
const OFFSET_ORDEN = 100000;

function sumaCasiIgual(total, esperado) {
  return Math.abs(total - esperado) <= TOLERANCIA;
}

function normalizarTitulo(titulo) {
  return String(titulo ?? '').trim().toLowerCase();
}

function validarProgramacion(programacion) {
  const errores = [];
  const cortes = programacion?.cortes ?? [];

  if (cortes.length !== 4) {
    errores.push({
      path: 'cortes',
      message: `Deben existir exactamente 4 cortes (recibidos: ${cortes.length})`,
    });
  }

  const numeros = cortes.map((corte) => Number(corte.numero_corte));
  const numerosUnicos = new Set(numeros);
  if (numerosUnicos.size !== numeros.length) {
    errores.push({ path: 'cortes', message: 'numero_corte no puede repetirse' });
  }
  if (numeros.some((numero) => !Number.isInteger(numero) || numero < 1 || numero > 4)) {
    errores.push({ path: 'cortes', message: 'numero_corte debe estar entre 1 y 4' });
  }

  const sumaCortes = cortes.reduce((acc, corte) => acc + Number(corte.ponderacion_corte || 0), 0);
  if (!sumaCasiIgual(sumaCortes, 100)) {
    errores.push({
      path: 'cortes.ponderacion_corte',
      message: `La suma de ponderacion_corte debe ser 100 (actual: ${sumaCortes})`,
    });
  }

  cortes.forEach((corte, indiceCorte) => {
    const temas = corte.temas ?? [];
    const ordenes = temas.map((tema) => Number(tema.orden));
    if (new Set(ordenes).size !== ordenes.length) {
      errores.push({
        path: `cortes[${indiceCorte}].temas`,
        message: `El corte ${corte.numero_corte} tiene órdenes de tema repetidos`,
      });
    }

    const ponderacionCorte = Number(corte.ponderacion_corte || 0);
    const evaluaciones = corte.evaluaciones ?? [];
    const sumaEvaluaciones = evaluaciones.reduce(
      (acc, evaluacion) => acc + Number(evaluacion.ponderacion || 0),
      0,
    );
    if (evaluaciones.length > 0 && !sumaCasiIgual(sumaEvaluaciones, ponderacionCorte)) {
      errores.push({
        path: `cortes[${indiceCorte}].evaluaciones.ponderacion`,
        message: `Las evaluaciones del corte ${corte.numero_corte} deben sumar ${ponderacionCorte} (actual: ${sumaEvaluaciones})`,
      });
    }

    evaluaciones.forEach((evaluacion, indiceEval) => {
      if (!(Number(evaluacion.nota_maxima) > 0)) {
        errores.push({
          path: `cortes[${indiceCorte}].evaluaciones[${indiceEval}].nota_maxima`,
          message: 'nota_maxima debe ser mayor que 0',
        });
      }
      if (!(Number(evaluacion.ponderacion) > 0)) {
        errores.push({
          path: `cortes[${indiceCorte}].evaluaciones[${indiceEval}].ponderacion`,
          message: 'ponderacion debe ser mayor que 0',
        });
      } else if (Number(evaluacion.ponderacion) > ponderacionCorte + TOLERANCIA) {
        errores.push({
          path: `cortes[${indiceCorte}].evaluaciones[${indiceEval}].ponderacion`,
          message: `Una evaluación no puede superar la ponderación del corte (${ponderacionCorte}%)`,
        });
      }
    });
  });

  if (errores.length > 0) {
    throw new HttpError(400, 'VALIDACION', 'Programación inválida', errores);
  }
}

const programacionService = {
  async obtenerProgramacion(materiaId, user) {
    await obtenerMateriaVisible(materiaId, user);

    const [cortes, temas, evaluaciones, evaluacionTemas] = await Promise.all([
      programacionModel.buscarCortesPorMateria(materiaId),
      programacionModel.buscarTemasPorMateria(materiaId),
      programacionModel.buscarEvaluacionesPorMateria(materiaId),
      programacionModel.buscarEvaluacionTemasPorMateria(materiaId),
    ]);

    const temasPorCorte = new Map();
    for (const tema of temas) {
      if (!temasPorCorte.has(tema.corte_id)) temasPorCorte.set(tema.corte_id, []);
      temasPorCorte.get(tema.corte_id).push({
        id: tema.id,
        titulo: tema.titulo,
        descripcion: tema.descripcion,
        orden: tema.orden,
      });
    }

    const temasPorEvaluacion = new Map();
    for (const enlace of evaluacionTemas) {
      if (!temasPorEvaluacion.has(enlace.evaluacion_id)) {
        temasPorEvaluacion.set(enlace.evaluacion_id, []);
      }
      temasPorEvaluacion.get(enlace.evaluacion_id).push(enlace.tema_id);
    }

    const evaluacionesPorCorte = new Map();
    for (const evaluacion of evaluaciones) {
      if (!evaluacionesPorCorte.has(evaluacion.corte_id)) {
        evaluacionesPorCorte.set(evaluacion.corte_id, []);
      }
      evaluacionesPorCorte.get(evaluacion.corte_id).push({
        id: evaluacion.id,
        titulo: evaluacion.titulo,
        ponderacion: evaluacion.ponderacion,
        nota_maxima: evaluacion.nota_maxima,
        tema_ids: temasPorEvaluacion.get(evaluacion.id) ?? [],
      });
    }

    return {
      cortes: cortes.map((corte) => ({
        id: corte.id,
        numero_corte: corte.numero_corte,
        nombre_corte: corte.nombre_corte,
        ponderacion_corte: corte.ponderacion_corte,
        temas: temasPorCorte.get(corte.id) ?? [],
        evaluaciones: evaluacionesPorCorte.get(corte.id) ?? [],
      })),
    };
  },

  async guardarProgramacion(materiaId, programacion, user) {
    await obtenerMateriaGestionable(materiaId, user);
    validarProgramacion(programacion);

    const client = await db.connect();
    try {
      await client.query('BEGIN');

      const [cortesExistentes, temasExistentes, evaluacionesExistentes] = await Promise.all([
        programacionModel.buscarCortesPorMateria(materiaId, client),
        programacionModel.buscarTemasPorMateria(materiaId, client),
        programacionModel.buscarEvaluacionesPorMateria(materiaId, client),
      ]);

      const cortePorId = new Map(cortesExistentes.map((corte) => [corte.id, corte]));
      const temaPorId = new Map(temasExistentes.map((tema) => [tema.id, tema]));
      const evaluacionPorId = new Map(
        evaluacionesExistentes.map((evaluacion) => [evaluacion.id, evaluacion]),
      );

      const cortesEntrada = programacion.cortes;
      const idsCortesEntrada = new Set(
        cortesEntrada.filter((corte) => corte.id != null).map((corte) => Number(corte.id)),
      );

      // Validar pertenencia de IDs antes de modificar datos.
      cortesEntrada.forEach((corte, indiceCorte) => {
        const corteExistente = corte.id != null ? cortePorId.get(Number(corte.id)) : null;
        if (corte.id != null && !corteExistente) {
          throw new HttpError(400, 'VALIDACION', 'Programación inválida', [
            {
              path: `cortes[${indiceCorte}].id`,
              message: 'El corte no pertenece a la materia',
            },
          ]);
        }

        (corte.temas ?? []).forEach((tema, indiceTema) => {
          if (tema.id == null) return;
          const temaExistente = temaPorId.get(Number(tema.id));
          if (!temaExistente || !corteExistente || temaExistente.corte_id !== corteExistente.id) {
            throw new HttpError(400, 'VALIDACION', 'Programación inválida', [
              {
                path: `cortes[${indiceCorte}].temas[${indiceTema}].id`,
                message: 'El tema no pertenece al corte indicado',
              },
            ]);
          }
        });

        (corte.evaluaciones ?? []).forEach((evaluacion, indiceEval) => {
          if (evaluacion.id != null) {
            const evaluacionExistente = evaluacionPorId.get(Number(evaluacion.id));
            if (
              !evaluacionExistente ||
              !corteExistente ||
              evaluacionExistente.corte_id !== corteExistente.id
            ) {
              throw new HttpError(400, 'VALIDACION', 'Programación inválida', [
                {
                  path: `cortes[${indiceCorte}].evaluaciones[${indiceEval}].id`,
                  message: 'La evaluación no pertenece al corte indicado',
                },
              ]);
            }
          }

          for (const temaId of evaluacion.tema_ids ?? []) {
            const tema = temaPorId.get(Number(temaId));
            if (!tema || !corteExistente || tema.corte_id !== corteExistente.id) {
              throw new HttpError(400, 'VALIDACION', 'Programación inválida', [
                {
                  path: `cortes[${indiceCorte}].evaluaciones[${indiceEval}].tema_ids`,
                  message: 'Los tema_ids deben pertenecer al mismo corte',
                },
              ]);
            }
          }
        });
      });

      // Eliminar cortes omitidos primero (libera números de corte para nuevos).
      const cortesOmitidos = cortesExistentes.filter((corte) => !idsCortesEntrada.has(corte.id));
      for (const corte of cortesOmitidos) {
        const dependencias = await programacionModel.contarDependenciasCorte(corte.id, client);
        if (dependencias.calificaciones > 0 || dependencias.asistencias > 0) {
          throw new HttpError(
            409,
            'CORTE_CON_DEPENDENCIAS',
            'No se puede eliminar un corte con calificaciones o asistencias asociadas',
            [{ tipo: 'corte', id: corte.id, ...dependencias }],
          );
        }
        await programacionModel.eliminarCorte(corte.id, client);
      }

      const cortesResultado = [];

      for (const corteEntrada of cortesEntrada) {
        let corteId;
        if (corteEntrada.id != null) {
          corteId = Number(corteEntrada.id);
          await programacionModel.actualizarCorte(
            corteId,
            {
              numero_corte: corteEntrada.numero_corte,
              nombre_corte: corteEntrada.nombre_corte,
              ponderacion_corte: corteEntrada.ponderacion_corte,
            },
            client,
          );
        } else {
          const creado = await programacionModel.crearCorte(
            {
              materia_id: materiaId,
              numero_corte: corteEntrada.numero_corte,
              nombre_corte: corteEntrada.nombre_corte,
              ponderacion_corte: corteEntrada.ponderacion_corte,
            },
            client,
          );
          corteId = creado.id;
        }

        const temasExistentesCorte = temasExistentes.filter((tema) => tema.corte_id === corteId);
        if (temasExistentesCorte.length > 0) {
          await programacionModel.desplazarOrdenesTemas(corteId, OFFSET_ORDEN, client);
        }
        const temasMantenidos = new Set();
        const temasPorTitulo = new Map();
        const temasPersistidosCorte = new Set();
        const temasResultado = [];

        for (const temaEntrada of corteEntrada.temas ?? []) {
          let temaId;
          if (temaEntrada.id != null) {
            temaId = Number(temaEntrada.id);
            await programacionModel.actualizarTema(
              temaId,
              {
                titulo: temaEntrada.titulo,
                descripcion: temaEntrada.descripcion ?? null,
                orden: temaEntrada.orden,
              },
              client,
            );
          } else {
            const creado = await programacionModel.crearTema(
              {
                corte_id: corteId,
                titulo: temaEntrada.titulo,
                descripcion: temaEntrada.descripcion ?? null,
                orden: temaEntrada.orden,
              },
              client,
            );
            temaId = creado.id;
          }
          temasMantenidos.add(temaId);
          temasPersistidosCorte.add(temaId);
          temasPorTitulo.set(normalizarTitulo(temaEntrada.titulo), temaId);
          temasResultado.push({
            id: temaId,
            titulo: temaEntrada.titulo,
            descripcion: temaEntrada.descripcion ?? null,
            orden: temaEntrada.orden,
          });
        }

        for (const tema of temasExistentesCorte) {
          if (!temasMantenidos.has(tema.id)) {
            await programacionModel.eliminarTema(tema.id, client);
          }
        }

        const evaluacionesExistentesCorte = evaluacionesExistentes.filter(
          (evaluacion) => evaluacion.corte_id === corteId,
        );
        const evaluacionesMantenidas = new Set();
        const evaluacionesResultado = [];

        for (const evaluacionEntrada of corteEntrada.evaluaciones ?? []) {
          let evaluacionId;
          const datosEval = {
            titulo: evaluacionEntrada.titulo,
            ponderacion: evaluacionEntrada.ponderacion,
            nota_maxima: evaluacionEntrada.nota_maxima ?? 20,
          };

          if (evaluacionEntrada.id != null) {
            evaluacionId = Number(evaluacionEntrada.id);
            await programacionModel.actualizarEvaluacion(evaluacionId, datosEval, client);
          } else {
            const creada = await programacionModel.crearEvaluacion(
              { ...datosEval, corte_id: corteId },
              client,
            );
            evaluacionId = creada.id;
          }
          evaluacionesMantenidas.add(evaluacionId);

          const idsTemas = new Set((evaluacionEntrada.tema_ids ?? []).map(Number));
          for (const titulo of evaluacionEntrada.tema_titulos ?? []) {
            const temaId = temasPorTitulo.get(normalizarTitulo(titulo));
            if (!temaId) {
              throw new HttpError(400, 'VALIDACION', 'Programación inválida', [
                {
                  path: 'evaluaciones.temas',
                  message: `El tema "${titulo}" no existe en el corte ${corteEntrada.numero_corte}`,
                },
              ]);
            }
            idsTemas.add(temaId);
          }

          for (const temaId of idsTemas) {
            if (!temasPersistidosCorte.has(temaId)) {
              throw new HttpError(400, 'VALIDACION', 'Programación inválida', [
                {
                  path: 'evaluaciones.tema_ids',
                  message: 'Los tema_ids deben pertenecer al mismo corte',
                },
              ]);
            }
          }

          const temaIdsFinal = [...idsTemas];
          await programacionModel.reemplazarTemasEvaluacion(evaluacionId, temaIdsFinal, client);
          evaluacionesResultado.push({
            id: evaluacionId,
            ...datosEval,
            tema_ids: temaIdsFinal,
          });

        }

        for (const evaluacion of evaluacionesExistentesCorte) {
          if (evaluacionesMantenidas.has(evaluacion.id)) continue;
          const calificaciones = await programacionModel.contarCalificacionesEvaluacion(
            evaluacion.id,
            client,
          );
          if (calificaciones > 0) {
            throw new HttpError(
              409,
              'EVALUACION_CON_CALIFICACIONES',
              'No se puede eliminar una evaluación con calificaciones asociadas',
              [{ tipo: 'evaluacion', id: evaluacion.id, calificaciones }],
            );
          }
          await programacionModel.eliminarEvaluacion(evaluacion.id, client);
        }

        cortesResultado.push({
          id: corteId,
          numero_corte: corteEntrada.numero_corte,
          nombre_corte: corteEntrada.nombre_corte,
          ponderacion_corte: corteEntrada.ponderacion_corte,
          temas: temasResultado,
          evaluaciones: evaluacionesResultado,
        });
      }

      await client.query('COMMIT');
      return { cortes: cortesResultado };
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // no ocultar error original
      }
      if (err instanceof HttpError) throw err;
      if (err?.code === '23505') {
        throw new HttpError(409, 'CONFLICTO', 'La programación entra en conflicto con datos existentes');
      }
      throw err;
    } finally {
      client.release();
    }
  },

  async obtenerPlantilla(materiaId, user) {
    await obtenerMateriaGestionable(materiaId, user);
    return excelService.generarPlantillaProgramacion();
  },

  async importarExcel(materiaId, archivo, user) {
    await obtenerMateriaGestionable(materiaId, user);
    if (!archivo) {
      throw new HttpError(400, 'ARCHIVO_REQUERIDO', 'Debes adjuntar un archivo .xlsx en el campo "archivo"');
    }

    const { programacion, errores } = await excelService.parsearProgramacionExcel(archivo.buffer);
    if (errores.length > 0) {
      throw new HttpError(
        400,
        'IMPORTACION_INVALIDA',
        'El archivo contiene errores de validación',
        errores,
      );
    }

    try {
      return await programacionService.guardarProgramacion(materiaId, programacion, user);
    } catch (err) {
      if (err instanceof HttpError && err.status === 400) {
        const detalles = Array.isArray(err.details)
          ? err.details.map((detalle) => ({
              hoja: 'Programacion',
              fila: 0,
              columna: detalle.path ?? '',
              mensaje: detalle.message ?? err.message,
            }))
          : [];
        throw new HttpError(400, 'IMPORTACION_INVALIDA', err.message, detalles);
      }
      throw err;
    }
  },
};

export default programacionService;
