import db from '../config/db.js';
import asistenciasModel from '../models/asistencias.model.js';
import notasModel from '../models/notas.model.js';
import programacionModel from '../models/programacion.model.js';
import usuariosModel from '../models/usuarios.model.js';
import inscripcionesModel from '../models/inscripciones.model.js';
import excelService from './excel.service.js';
import riesgoService from './riesgo.service.js';
import { obtenerMateriaGestionable } from './materias.service.js';
import { HttpError } from '../utils/httpError.js';

const asistenciasService = {
  async listar(materiaId, filtros, user) {
    await obtenerMateriaGestionable(materiaId, user);
    return asistenciasModel.listarPorMateria(materiaId, filtros);
  },

  async guardar(materiaId, items, user) {
    await obtenerMateriaGestionable(materiaId, user);

    const client = await db.connect();
    try {
      await client.query('BEGIN');

      const [inscripciones, cortes] = await Promise.all([
        notasModel.listarInscripcionesPorMateria(materiaId, client),
        programacionModel.buscarCortesPorMateria(materiaId, client),
      ]);

      const inscripcionesPorId = new Map(
        inscripciones.map((insc) => [insc.inscripcion_id, insc]),
      );
      const cortesPorId = new Map(cortes.map((corte) => [corte.id, corte]));

      const errores = [];
      items.forEach((item, indice) => {
        if (!inscripcionesPorId.has(Number(item.inscripcion_id))) {
          errores.push({
            path: `items[${indice}].inscripcion_id`,
            message: 'La inscripción no pertenece a la materia',
          });
        }
        if (item.corte_id !== undefined && item.corte_id !== null) {
          if (!cortesPorId.has(Number(item.corte_id))) {
            errores.push({
              path: `items[${indice}].corte_id`,
              message: 'El corte no pertenece a la materia',
            });
          }
        }
      });

      if (errores.length > 0) {
        throw new HttpError(400, 'VALIDACION', 'Asistencias inválidas', errores);
      }

      const guardadas = [];
      for (const item of items) {
        const guardada = await asistenciasModel.upsertAsistencia(
          {
            inscripcion_id: Number(item.inscripcion_id),
            corte_id:
              item.corte_id === undefined || item.corte_id === null
                ? null
                : Number(item.corte_id),
            fecha: item.fecha,
            estado: item.estado,
            alerta_manual_asistencia: Boolean(item.alerta_manual_asistencia),
          },
          client,
        );
        guardadas.push(guardada);
      }

      await client.query('COMMIT');

      // Solo se recalcula el riesgo de estudiantes con una falta, justificación o
      // alerta manual. Los estudiantes que quedan en el estado por defecto
      // (presente) no deben disparar alertas al guardar la asistencia del día.
      const inscripcionIds = [
        ...new Set(
          items
            .filter(
              (item) =>
                item.estado !== 'presente' || Boolean(item.alerta_manual_asistencia),
            )
            .map((item) => Number(item.inscripcion_id)),
        ),
      ];
      const riesgo =
        inscripcionIds.length > 0
          ? await riesgoService.evaluarInscripciones(materiaId, inscripcionIds)
          : { tutoriasCreadas: 0, alertasCreadas: 0 };

      return {
        actualizadas: guardadas.length,
        asistencias: guardadas,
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

  async obtenerPlantilla(materiaId, user) {
    await obtenerMateriaGestionable(materiaId, user);
    return excelService.generarPlantillaAsistencia();
  },

  async importarExcel(materiaId, archivo, user) {
    await obtenerMateriaGestionable(materiaId, user);
    if (!archivo) {
      throw new HttpError(
        400,
        'ARCHIVO_REQUERIDO',
        'Debes adjuntar un archivo .xlsx en el campo "archivo"',
      );
    }

    const cortes = await programacionModel.buscarCortesPorMateria(materiaId);
    const cortesPorNumero = new Map(cortes.map((corte) => [corte.numero_corte, corte]));

    const { filas, errores: erroresParseo } = await excelService.parsearAsistenciaExcel(
      archivo.buffer,
    );
    const errores = [...erroresParseo];

    if (filas.length === 0 && errores.length === 0) {
      errores.push({
        hoja: 'Asistencia',
        fila: 2,
        columna: 'cedula',
        mensaje: 'El archivo no contiene asistencias',
      });
    }

    for (const fila of filas) {
      if (!fila.cedula) {
        errores.push({
          hoja: 'Asistencia',
          fila: fila.fila,
          columna: 'cedula',
          mensaje: 'La cédula es obligatoria',
        });
      }
      if (fila.numero_corte !== null && fila.numero_corte !== undefined) {
        if (!cortesPorNumero.has(fila.numero_corte)) {
          errores.push({
            hoja: 'Asistencia',
            fila: fila.fila,
            columna: 'numero_corte',
            mensaje: 'El corte indicado no existe en la materia',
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
        // Se busca en formato normalizado para emparejar cédulas guardadas
        // como "V-12345678" con las cédulas limpias ("12345678") del archivo.
        const usuario = await usuariosModel.buscarPorCedulaNormalizada(fila.cedula, client);
        usuariosPorCedula.set(fila.cedula, usuario);
      }

      const erroresNegocio = [];
      for (const fila of filas) {
        if (!fila.cedula) continue;
        const usuario = usuariosPorCedula.get(fila.cedula);
        if (!usuario) {
          if (!fila.nombre) {
            erroresNegocio.push({
              hoja: 'Asistencia',
              fila: fila.fila,
              columna: 'nombre',
              mensaje: 'La cédula no existe y falta el nombre para pre-cargar al estudiante',
            });
          }
        } else if (usuario.rol !== 'estudiante') {
          erroresNegocio.push({
            hoja: 'Asistencia',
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
      let asistenciasActualizadas = 0;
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

        if (fila.estado !== 'presente' || Boolean(fila.alerta_manual_asistencia)) {
          inscripcionesAfectadas.add(inscripcionId);
        }

        const corte =
          fila.numero_corte !== null && fila.numero_corte !== undefined
            ? cortesPorNumero.get(fila.numero_corte)
            : null;

        await asistenciasModel.upsertAsistencia(
          {
            inscripcion_id: inscripcionId,
            corte_id: corte ? corte.id : null,
            fecha: fila.fecha,
            estado: fila.estado,
            alerta_manual_asistencia: Boolean(fila.alerta_manual_asistencia),
          },
          client,
        );
        asistenciasActualizadas += 1;
      }

      await client.query('COMMIT');

      const idsAfectados = [...inscripcionesAfectadas];
      const riesgo =
        idsAfectados.length > 0
          ? await riesgoService.evaluarInscripciones(materiaId, idsAfectados)
          : { tutoriasCreadas: 0, alertasCreadas: 0 };

      return {
        filasProcesadas: filas.length,
        preCargados,
        asistenciasActualizadas,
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
};

export default asistenciasService;
