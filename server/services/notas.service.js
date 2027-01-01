import db from '../config/db.js';
import notasModel from '../models/notas.model.js';
import programacionModel from '../models/programacion.model.js';
import inscripcionesModel from '../models/inscripciones.model.js';
import materiasModel from '../models/materias.model.js';
import usuariosModel from '../models/usuarios.model.js';
import excelService from './excel.service.js';
import pdfNotasService from './pdfNotas.service.js';
import notasActaService, { normalizarTitulo } from './notasActa.service.js';
import { claveCedula } from './inscripcionesPdf.service.js';
import riesgoService from './riesgo.service.js';
import { obtenerMateriaGestionable } from './materias.service.js';
import { esRI, notaCorte, notaFinal } from '../utils/calculos.js';
import { HttpError } from '../utils/httpError.js';

function claveCalificacion(inscripcionId, evaluacionId) {
  return `${inscripcionId}:${evaluacionId}`;
}

function normalizarComparacion(valor) {
  return String(valor ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function redondear2(valor) {
  return Math.round((Number(valor) + Number.EPSILON) * 100) / 100;
}

const notasService = {
  async obtenerMatrizNotas(materiaId, corteId, user) {
    const materia = await obtenerMateriaGestionable(materiaId, user);
    const corte = await notasModel.buscarCortePorMateria(materiaId, corteId);
    if (!corte) {
      throw new HttpError(404, 'CORTE_NO_ENCONTRADO', 'Corte no encontrado en la materia');
    }

    const [evaluaciones, inscripciones, calificaciones] = await Promise.all([
      notasModel.buscarEvaluacionesPorCorte(corteId),
      notasModel.listarInscripcionesPorMateria(materiaId),
      notasModel.listarCalificacionesPorCorte(materiaId, corteId),
    ]);

    const calificacionesPorClave = new Map(
      calificaciones.map((cal) => [
        claveCalificacion(cal.inscripcion_id, cal.evaluacion_id),
        cal.calificacion_obtenida,
      ]),
    );

    const estudiantes = inscripciones.map((inscripcion) => {
      const evaluacionesEstudiante = evaluaciones.map((evaluacion) => ({
        evaluacion_id: evaluacion.id,
        titulo: evaluacion.titulo,
        ponderacion: evaluacion.ponderacion,
        nota_maxima: evaluacion.nota_maxima,
        calificacion_obtenida:
          calificacionesPorClave.get(
            claveCalificacion(inscripcion.inscripcion_id, evaluacion.id),
          ) ?? null,
      }));

      const calculo = notaCorte(
        evaluacionesEstudiante.map((ev) => ({
          calificacion_obtenida: ev.calificacion_obtenida,
          nota_maxima: ev.nota_maxima,
          ponderacion: ev.ponderacion,
        })),
        materia.escala_maxima,
      );

      return {
        inscripcion_id: inscripcion.inscripcion_id,
        estudiante_id: inscripcion.estudiante_id,
        cedula: inscripcion.cedula,
        nombre: inscripcion.nombre,
        estado: inscripcion.estado,
        evaluaciones: evaluacionesEstudiante,
        nota_corte: calculo.nota,
        completa: calculo.completa,
        evaluaciones_calificadas: calculo.evaluacionesCalificadas,
      };
    });

    return {
      materia: {
        id: materia.id,
        codigo: materia.codigo,
        nombre: materia.nombre,
        escala_maxima: materia.escala_maxima,
        nota_aprobatoria: materia.nota_aprobatoria,
      },
      corte,
      evaluaciones: evaluaciones.map((evaluacion) => ({
        id: evaluacion.id,
        corte_id: evaluacion.corte_id,
        titulo: evaluacion.titulo,
        ponderacion: evaluacion.ponderacion,
        nota_maxima: evaluacion.nota_maxima,
      })),
      estudiantes,
    };
  },

  async guardarNotas(materiaId, corteId, items, user) {
    await obtenerMateriaGestionable(materiaId, user);

    const client = await db.connect();
    try {
      await client.query('BEGIN');

      const corte = await notasModel.buscarCortePorMateria(materiaId, corteId, client);
      if (!corte) {
        throw new HttpError(404, 'CORTE_NO_ENCONTRADO', 'Corte no encontrado en la materia');
      }

      const [evaluaciones, inscripciones] = await Promise.all([
        notasModel.buscarEvaluacionesPorCorte(corteId, client),
        notasModel.listarInscripcionesPorMateria(materiaId, client),
      ]);

      const evaluacionesPorId = new Map(evaluaciones.map((ev) => [ev.id, ev]));
      const inscripcionesPorId = new Map(
        inscripciones.map((insc) => [insc.inscripcion_id, insc]),
      );

      const errores = [];
      items.forEach((item, indice) => {
        const evaluacion = evaluacionesPorId.get(Number(item.evaluacion_id));
        const esBorrado = item.calificacion_obtenida === null;
        if (!evaluacion) {
          errores.push({
            path: `items[${indice}].evaluacion_id`,
            message: 'La evaluación no pertenece al corte indicado',
          });
        } else if (
          !esBorrado &&
          (Number(item.calificacion_obtenida) < 0 ||
            Number(item.calificacion_obtenida) > Number(evaluacion.nota_maxima))
        ) {
          errores.push({
            path: `items[${indice}].calificacion_obtenida`,
            message: `La calificación debe estar entre 0 y ${evaluacion.nota_maxima}`,
          });
        }

        if (!inscripcionesPorId.has(Number(item.inscripcion_id))) {
          errores.push({
            path: `items[${indice}].inscripcion_id`,
            message: 'La inscripción no pertenece a la materia',
          });
        }
      });

      if (errores.length > 0) {
        throw new HttpError(400, 'VALIDACION', 'Notas inválidas', errores);
      }

      const guardadas = [];
      let eliminadas = 0;
      for (const item of items) {
        const inscripcionId = Number(item.inscripcion_id);
        const evaluacionId = Number(item.evaluacion_id);
        if (item.calificacion_obtenida === null) {
          const borradas = await notasModel.eliminarCalificacion(
            { inscripcion_id: inscripcionId, evaluacion_id: evaluacionId },
            client,
          );
          eliminadas += 1;
          guardadas.push({
            inscripcion_id: inscripcionId,
            evaluacion_id: evaluacionId,
            calificacion_obtenida: null,
            eliminada: borradas > 0,
          });
        } else {
          const guardada = await notasModel.upsertCalificacion(
            {
              inscripcion_id: inscripcionId,
              evaluacion_id: evaluacionId,
              calificacion_obtenida: Number(item.calificacion_obtenida),
            },
            client,
          );
          guardadas.push(guardada);
        }
      }

      await client.query('COMMIT');

      const inscripcionIds = [...new Set(items.map((item) => Number(item.inscripcion_id)))];
      const riesgo = await riesgoService.evaluarInscripciones(materiaId, inscripcionIds);

      return {
        actualizadas: guardadas.length,
        eliminadas,
        notas: guardadas,
        riesgo,
      };
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // No ocultar el error original.
      }
      if (err instanceof HttpError) throw err;
      throw err;
    } finally {
      client.release();
    }
  },

  async obtenerNotasEstudiante(materiaId, user) {
    const materia = await materiasModel.buscarPorId(materiaId);
    if (!materia) {
      throw new HttpError(404, 'MATERIA_NO_ENCONTRADA', 'Materia no encontrada');
    }

    const inscripcion = await inscripcionesModel.buscarPorMateriaYEstudiante(
      materiaId,
      user.id,
    );
    if (!inscripcion) {
      throw new HttpError(403, 'SIN_PERMISO', 'No tienes permisos sobre esta materia');
    }

    const [cortes, evaluaciones, calificaciones] = await Promise.all([
      programacionModel.buscarCortesPorMateria(materiaId),
      programacionModel.buscarEvaluacionesPorMateria(materiaId),
      notasModel.listarCalificacionesPorInscripcion(inscripcion.id),
    ]);

    const calificacionesPorEvaluacion = new Map(
      calificaciones.map((cal) => [cal.evaluacion_id, cal.calificacion_obtenida]),
    );

    const evaluacionesPorCorte = new Map();
    for (const evaluacion of evaluaciones) {
      if (!evaluacionesPorCorte.has(evaluacion.corte_id)) {
        evaluacionesPorCorte.set(evaluacion.corte_id, []);
      }
      evaluacionesPorCorte.get(evaluacion.corte_id).push(evaluacion);
    }

    const cortesResultado = cortes.map((corte) => {
      const evalsCorte = (evaluacionesPorCorte.get(corte.id) ?? []).map((evaluacion) => ({
        id: evaluacion.id,
        titulo: evaluacion.titulo,
        ponderacion: evaluacion.ponderacion,
        nota_maxima: evaluacion.nota_maxima,
        calificacion_obtenida: calificacionesPorEvaluacion.get(evaluacion.id) ?? null,
      }));

      const calculo = notaCorte(
        evalsCorte.map((ev) => ({
          calificacion_obtenida: ev.calificacion_obtenida,
          nota_maxima: ev.nota_maxima,
          ponderacion: ev.ponderacion,
        })),
        materia.escala_maxima,
      );

      return {
        id: corte.id,
        numero_corte: corte.numero_corte,
        nombre_corte: corte.nombre_corte,
        ponderacion_corte: corte.ponderacion_corte,
        evaluaciones: evalsCorte,
        nota_corte: calculo.nota,
        completa: calculo.completa,
        evaluaciones_calificadas: calculo.evaluacionesCalificadas,
      };
    });

    const final = notaFinal(
      cortesResultado.map((corte) => ({
        nota_corte: corte.nota_corte,
        ponderacion_corte: corte.ponderacion_corte,
      })),
    );
    const enRI = esRI(cortesResultado, materia.escala_maxima);

    return {
      materia: {
        id: materia.id,
        codigo: materia.codigo,
        nombre: materia.nombre,
        escala_maxima: materia.escala_maxima,
        nota_aprobatoria: materia.nota_aprobatoria,
      },
      inscripcion_id: inscripcion.id,
      cortes: cortesResultado,
      nota_final: final,
      estado_final: enRI ? 'RI' : null,
    };
  },

  async obtenerPlantillaNotas(materiaId, corteId, user) {
    const materia = await obtenerMateriaGestionable(materiaId, user);
    const corte = await notasModel.buscarCortePorMateria(materiaId, corteId);
    if (!corte) {
      throw new HttpError(404, 'CORTE_NO_ENCONTRADO', 'Corte no encontrado en la materia');
    }

    const [evaluaciones, estudiantes, calificaciones] = await Promise.all([
      notasModel.buscarEvaluacionesPorCorte(corteId),
      notasModel.listarInscripcionesPorMateria(materiaId),
      notasModel.listarCalificacionesPorCorte(materiaId, corteId),
    ]);

    return excelService.generarPlantillaNotas({
      evaluaciones,
      estudiantes,
      calificaciones,
      materia,
      corte,
    });
  },

  async obtenerPdfNotas(materiaId, corteId, user) {
    const materia = await obtenerMateriaGestionable(materiaId, user);
    const corte = await notasModel.buscarCortePorMateria(materiaId, corteId);
    if (!corte) {
      throw new HttpError(404, 'CORTE_NO_ENCONTRADO', 'Corte no encontrado en la materia');
    }

    const [evaluaciones, estudiantes, calificaciones] = await Promise.all([
      notasModel.buscarEvaluacionesPorCorte(corteId),
      notasModel.listarInscripcionesPorMateria(materiaId),
      notasModel.listarCalificacionesPorCorte(materiaId, corteId),
    ]);

    const buffer = pdfNotasService.generarPdfNotas({
      materia,
      corte,
      evaluaciones,
      estudiantes,
      calificaciones,
    });
    const codigo = String(materia.codigo ?? materiaId).replace(/[^a-zA-Z0-9_-]/g, '_');
    return {
      buffer,
      filename: `notas-${codigo}-corte-${corte.numero_corte}.pdf`,
    };
  },

  async importarNotasExcel(materiaId, corteId, archivo, user) {
    await obtenerMateriaGestionable(materiaId, user);
    if (!archivo) {
      throw new HttpError(
        400,
        'ARCHIVO_REQUERIDO',
        'Debes adjuntar un archivo .xlsx en el campo "archivo"',
      );
    }

    const corte = await notasModel.buscarCortePorMateria(materiaId, corteId);
    if (!corte) {
      throw new HttpError(404, 'CORTE_NO_ENCONTRADO', 'Corte no encontrado en la materia');
    }

    const evaluaciones = await notasModel.buscarEvaluacionesPorCorte(corteId);
    const evaluacionesPorId = new Map(evaluaciones.map((ev) => [ev.id, ev]));

    const { filas, errores: erroresParseo } = await excelService.parsearNotasExcel(
      archivo.buffer,
    );
    const errores = [...erroresParseo];

    if (filas.length === 0 && errores.length === 0) {
      errores.push({
        hoja: 'Notas',
        fila: 2,
        columna: 'cedula',
        mensaje: 'El archivo no contiene estudiantes',
      });
    }

    for (const fila of filas) {
      if (!fila.cedula) {
        errores.push({
          hoja: 'Notas',
          fila: fila.fila,
          columna: 'cedula',
          mensaje: 'La cédula es obligatoria',
        });
      }
      for (const nota of fila.notas) {
        const evaluacion = evaluacionesPorId.get(Number(nota.evaluacion_id));
        if (!evaluacion) {
          errores.push({
            hoja: 'Notas',
            fila: fila.fila,
            columna: nota.columna,
            mensaje: 'La evaluación no pertenece al corte indicado',
          });
          continue;
        }
        if (
          Number(nota.calificacion_obtenida) < 0 ||
          Number(nota.calificacion_obtenida) > Number(evaluacion.nota_maxima)
        ) {
          errores.push({
            hoja: 'Notas',
            fila: fila.fila,
            columna: nota.columna,
            mensaje: `La calificación debe estar entre 0 y ${evaluacion.nota_maxima}`,
          });
        }
      }
    }

    if (errores.length > 0) {
      throw new HttpError(
        400,
        'IMPORTACION_INVALIDA',
        'El archivo contiene errores de validación',
        errores,
      );
    }

    const client = await db.connect();
    try {
      await client.query('BEGIN');

      const usuariosPorCedula = new Map();
      for (const fila of filas) {
        if (!fila.cedula || usuariosPorCedula.has(fila.cedula)) continue;
        const usuario = await usuariosModel.buscarPorCedula(fila.cedula, client);
        usuariosPorCedula.set(fila.cedula, usuario);
      }

      const erroresNegocio = [];
      for (const fila of filas) {
        if (!fila.cedula) continue;
        const usuario = usuariosPorCedula.get(fila.cedula);
        if (!usuario) {
          if (!fila.nombre) {
            erroresNegocio.push({
              hoja: 'Notas',
              fila: fila.fila,
              columna: 'nombre',
              mensaje: 'La cédula no existe y falta el nombre para pre-cargar al estudiante',
            });
          }
        } else if (usuario.rol !== 'estudiante') {
          erroresNegocio.push({
            hoja: 'Notas',
            fila: fila.fila,
            columna: 'cedula',
            mensaje: 'La cédula pertenece a un usuario que no es estudiante',
          });
        }
      }

      if (erroresNegocio.length > 0) {
        throw new HttpError(
          400,
          'IMPORTACION_INVALIDA',
          'El archivo contiene errores de validación',
          erroresNegocio,
        );
      }

      const inscripcionesPorCedula = new Map();
      const inscripcionesAfectadas = new Set();
      let notasActualizadas = 0;
      let preCargados = 0;

      for (const fila of filas) {
        if (!fila.cedula) continue;
        let inscripcionId = inscripcionesPorCedula.get(fila.cedula);

        if (!inscripcionId) {
          let usuario = usuariosPorCedula.get(fila.cedula);
          if (!usuario) {
            usuario = await usuariosModel.crear(
              {
                cedula: fila.cedula,
                nombre: fila.nombre,
                correo: null,
                password_hash: null,
                rol: 'estudiante',
                estado: 'pendiente',
              },
              client,
            );
            usuariosPorCedula.set(fila.cedula, usuario);
            preCargados += 1;
          }

          const inscripcion = await inscripcionesModel.buscarPorMateriaYEstudiante(
            materiaId,
            usuario.id,
            client,
          );
          if (inscripcion) {
            inscripcionId = inscripcion.id;
          } else {
            const creada = await inscripcionesModel.crear(
              { materia_id: materiaId, estudiante_id: usuario.id },
              client,
            );
            inscripcionId = creada.id;
          }
          inscripcionesPorCedula.set(fila.cedula, inscripcionId);
        }

        inscripcionesAfectadas.add(inscripcionId);

        for (const nota of fila.notas) {
          await notasModel.upsertCalificacion(
            {
              inscripcion_id: inscripcionId,
              evaluacion_id: Number(nota.evaluacion_id),
              calificacion_obtenida: Number(nota.calificacion_obtenida),
            },
            client,
          );
          notasActualizadas += 1;
        }
      }

      await client.query('COMMIT');

      const riesgo = await riesgoService.evaluarInscripciones(materiaId, [
        ...inscripcionesAfectadas,
      ]);

      return {
        estudiantesProcesados: filas.length,
        preCargados,
        notasActualizadas,
        riesgo,
      };
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // No ocultar el error original.
      }
      if (err instanceof HttpError) throw err;
      throw err;
    } finally {
      client.release();
    }
  },

  async importarNotasActa(materiaId, archivo, user) {
    const materia = await obtenerMateriaGestionable(materiaId, user);
    if (!archivo) {
      throw new HttpError(
        400,
        'ARCHIVO_REQUERIDO',
        'Debes adjuntar un archivo .xlsx en el campo "archivo"',
      );
    }

    const { metadata, cortes: cortesActa, filas, errores } =
      await notasActaService.parsearActaProvisionalNotas(archivo.buffer);
    const erroresImportacion = [...errores];

    if (filas.length === 0 && erroresImportacion.length === 0) {
      erroresImportacion.push({
        hoja: 'Acta',
        fila: 2,
        columna: '',
        mensaje: 'El acta no contiene estudiantes',
      });
    }

    if (erroresImportacion.length > 0) {
      throw new HttpError(
        400,
        'IMPORTACION_INVALIDA',
        'El archivo contiene errores de validación',
        erroresImportacion,
      );
    }

    const advertencias = [];
    if (
      metadata.materia &&
      normalizarComparacion(metadata.materia) !== normalizarComparacion(materia.nombre)
    ) {
      advertencias.push(
        `La materia del encabezado ("${metadata.materia}") no coincide con la materia actual ("${materia.nombre}").`,
      );
    }

    const client = await db.connect();
    try {
      await client.query('BEGIN');

      const [cortesExistentes, evaluacionesExistentes] = await Promise.all([
        programacionModel.buscarCortesPorMateria(materiaId, client),
        programacionModel.buscarEvaluacionesPorMateria(materiaId, client),
      ]);
      const cortePorNumero = new Map(
        cortesExistentes.map((corte) => [Number(corte.numero_corte), corte]),
      );
      const evaluacionesPorCorte = new Map();
      for (const evaluacion of evaluacionesExistentes) {
        const corteId = Number(evaluacion.corte_id);
        if (!evaluacionesPorCorte.has(corteId)) evaluacionesPorCorte.set(corteId, []);
        evaluacionesPorCorte.get(corteId).push(evaluacion);
      }

      const mapaEvaluaciones = new Map();
      const porCorte = [];
      const erroresEstructura = [];

      for (const corteActa of cortesActa) {
        const numeroCorte = Number(corteActa.numero_corte);
        let corte = cortePorNumero.get(numeroCorte);
        if (!corte) {
          corte = await programacionModel.crearCorte(
            {
              materia_id: materiaId,
              numero_corte: numeroCorte,
              nombre_corte: `Corte ${numeroCorte}`,
              ponderacion_corte: Number(corteActa.ponderacion_corte || 25),
            },
            client,
          );
          cortePorNumero.set(numeroCorte, corte);
        }

        const ponderacionCorte = Number(corte.ponderacion_corte);
        if (!(ponderacionCorte > 0)) {
          erroresEstructura.push({
            hoja: 'Acta',
            fila: 0,
            columna: `Corte ${numeroCorte}`,
            mensaje: `La ponderación del corte ${numeroCorte} no es válida`,
          });
          continue;
        }

        const actividades = corteActa.actividades.map((actividad) => ({
          ...actividad,
          ponderacionSistema: redondear2(Number(actividad.peso_final) * 100),
        }));
        const suma = actividades.reduce(
          (total, actividad) => total + actividad.ponderacionSistema,
          0,
        );
        if (Math.abs(suma - ponderacionCorte) > 0.01) {
          erroresEstructura.push({
            hoja: 'Acta',
            fila: 0,
            columna: `Corte ${numeroCorte}`,
            mensaje: `Las actividades del corte ${numeroCorte} deben sumar ${ponderacionCorte}% de la nota final (actual: ${redondear2(suma)}%)`,
          });
          continue;
        }

        const existentes = evaluacionesPorCorte.get(Number(corte.id)) ?? [];
        if (existentes.length === 0) {
          for (const actividad of actividades) {
            const creada = await programacionModel.crearEvaluacion(
              {
                corte_id: Number(corte.id),
                titulo: actividad.titulo,
                ponderacion: actividad.ponderacionSistema,
                nota_maxima: 20,
              },
              client,
            );
            mapaEvaluaciones.set(
              `${numeroCorte}:${normalizarTitulo(actividad.titulo)}`,
              creada,
            );
          }
        } else {
          const usadas = new Set();
          for (const actividad of actividades) {
            const tituloNormalizado = normalizarTitulo(actividad.titulo);
            const candidata = existentes.find(
              (evaluacion) =>
                !usadas.has(evaluacion.id) &&
                normalizarTitulo(evaluacion.titulo) === tituloNormalizado,
            );
            if (!candidata) {
              erroresEstructura.push({
                hoja: 'Acta',
                fila: 0,
                columna: `${actividad.titulo} (corte ${numeroCorte})`,
                mensaje: `No existe la evaluación "${actividad.titulo}" en el corte ${numeroCorte} de la programación`,
              });
              continue;
            }
            usadas.add(candidata.id);
            if (
              Math.abs(Number(candidata.ponderacion) - actividad.ponderacionSistema) > 0.01
            ) {
              erroresEstructura.push({
                hoja: 'Acta',
                fila: 0,
                columna: `${actividad.titulo} (corte ${numeroCorte})`,
                mensaje: `La evaluación "${candidata.titulo}" tiene ponderación ${candidata.ponderacion}% y el acta indica ${actividad.ponderacionSistema}%`,
              });
              continue;
            }
            if (Math.abs(Number(candidata.nota_maxima) - 20) > 0.01) {
              erroresEstructura.push({
                hoja: 'Acta',
                fila: 0,
                columna: `${actividad.titulo} (corte ${numeroCorte})`,
                mensaje: `La evaluación "${candidata.titulo}" tiene nota máxima ${candidata.nota_maxima} y el acta usa escala de 20`,
              });
              continue;
            }
            mapaEvaluaciones.set(
              `${numeroCorte}:${tituloNormalizado}`,
              candidata,
            );
          }

          const sobrantes = existentes.filter((evaluacion) => !usadas.has(evaluacion.id));
          if (sobrantes.length > 0) {
            for (const evaluacion of sobrantes) {
              erroresEstructura.push({
                hoja: 'Acta',
                fila: 0,
                columna: `${evaluacion.titulo} (corte ${numeroCorte})`,
                mensaje: `La evaluación "${evaluacion.titulo}" existe en el corte ${numeroCorte} pero no está en el acta`,
              });
            }
          }
        }

        porCorte.push({
          numero_corte: numeroCorte,
          corte_id: Number(corte.id),
          actividades: actividades.map((actividad) => ({
            titulo: actividad.titulo,
            ponderacion: actividad.ponderacionSistema,
          })),
          notasImportadas: 0,
        });
      }

      if (erroresEstructura.length > 0) {
        throw new HttpError(
          400,
          'IMPORTACION_INVALIDA',
          'El acta no coincide con la programación de la materia',
          erroresEstructura,
        );
      }

      const usuariosPorClave = new Map();
      const erroresNegocio = [];
      for (const fila of filas) {
        const clave = claveCedula(fila.cedula);
        if (usuariosPorClave.has(clave)) continue;
        const usuario = await usuariosModel.buscarPorCedulaNormalizada(fila.cedula, client);
        usuariosPorClave.set(clave, usuario);
        if (usuario && usuario.rol !== 'estudiante') {
          erroresNegocio.push({
            hoja: 'Acta',
            fila: fila.fila,
            columna: 'CEDULA',
            mensaje: `La cédula ${fila.cedula} pertenece a un usuario que no es estudiante`,
          });
        }
      }
      if (erroresNegocio.length > 0) {
        throw new HttpError(
          400,
          'IMPORTACION_INVALIDA',
          'El archivo contiene errores de validación',
          erroresNegocio,
        );
      }

      let notasImportadas = 0;
      let estudiantesNuevos = 0;
      let inscripcionesCreadas = 0;
      const inscripcionesAfectadas = new Set();
      const inscripcionesPorClave = new Map();

      for (const fila of filas) {
        const clave = claveCedula(fila.cedula);
        let usuario = usuariosPorClave.get(clave);
        if (!usuario) {
          usuario = await usuariosModel.crear(
            {
              cedula: fila.cedula,
              nombre: fila.nombre,
              correo: null,
              password_hash: null,
              rol: 'estudiante',
              estado: 'pendiente',
            },
            client,
          );
          usuariosPorClave.set(clave, usuario);
          estudiantesNuevos += 1;
        }

        let inscripcionId = inscripcionesPorClave.get(clave);
        if (!inscripcionId) {
          const existente = await inscripcionesModel.buscarPorMateriaYEstudiante(
            materiaId,
            usuario.id,
            client,
          );
          if (existente) {
            inscripcionId = existente.id;
          } else {
            const creada = await inscripcionesModel.crear(
              { materia_id: materiaId, estudiante_id: usuario.id },
              client,
            );
            inscripcionId = creada.id;
            inscripcionesCreadas += 1;
          }
          inscripcionesPorClave.set(clave, inscripcionId);
        }

        if (fila.notas.length > 0) inscripcionesAfectadas.add(inscripcionId);

        for (const nota of fila.notas) {
          const evaluacion = mapaEvaluaciones.get(
            `${Number(nota.numero_corte)}:${normalizarTitulo(nota.actividad)}`,
          );
          if (!evaluacion) {
            erroresEstructura.push({
              hoja: 'Acta',
              fila: fila.fila,
              columna: `${nota.actividad} (corte ${nota.numero_corte})`,
              mensaje: 'No se encontró la evaluación correspondiente en la programación',
            });
            continue;
          }
          await notasModel.upsertCalificacion(
            {
              inscripcion_id: inscripcionId,
              evaluacion_id: Number(evaluacion.id),
              calificacion_obtenida: Number(nota.calificacion),
            },
            client,
          );
          notasImportadas += 1;
          const resumen = porCorte.find(
            (corte) => Number(corte.numero_corte) === Number(nota.numero_corte),
          );
          if (resumen) resumen.notasImportadas += 1;
        }
      }

      if (erroresEstructura.length > 0) {
        throw new HttpError(
          400,
          'IMPORTACION_INVALIDA',
          'El acta contiene notas sin evaluación correspondiente',
          erroresEstructura,
        );
      }

      await client.query('COMMIT');

      const idsAfectados = [...inscripcionesAfectadas];
      const riesgo =
        idsAfectados.length > 0
          ? await riesgoService.evaluarInscripciones(materiaId, idsAfectados)
          : { tutoriasCreadas: 0, alertasCreadas: 0 };

      return {
        notasImportadas,
        estudiantesNuevos,
        inscripcionesCreadas,
        porCorte,
        riesgo,
        errores: [],
        advertencias,
      };
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // No ocultar el error original.
      }
      if (err instanceof HttpError) throw err;
      throw err;
    } finally {
      client.release();
    }
  },
};

export default notasService;
