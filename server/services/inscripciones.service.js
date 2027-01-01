import db from '../config/db.js';
import usuariosModel from '../models/usuarios.model.js';
import inscripcionesModel from '../models/inscripciones.model.js';
import inscripcionesPdfService, { claveCedula } from './inscripcionesPdf.service.js';
import { obtenerMateriaGestionable } from './materias.service.js';
import { HttpError } from '../utils/httpError.js';

function normalizarComparacion(valor) {
  return String(valor ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

const inscripcionesService = {
  async crear(materiaId, payload, user) {
    await obtenerMateriaGestionable(materiaId, user);

    const client = await db.connect();
    try {
      await client.query('BEGIN');

      let estudiante;
      if (payload.estudiante_id !== undefined) {
        estudiante = await usuariosModel.buscarPorId(payload.estudiante_id, client);
        if (!estudiante) {
          throw new HttpError(404, 'ESTUDIANTE_NO_ENCONTRADO', 'Estudiante no encontrado');
        }
        if (estudiante.rol !== 'estudiante') {
          throw new HttpError(
            422,
            'ROL_INVALIDO',
            'Solo se pueden inscribir usuarios con rol estudiante',
          );
        }
      } else {
        estudiante = await usuariosModel.buscarPorCedula(payload.cedula, client);
        if (!estudiante) {
          estudiante = await usuariosModel.crear(
            {
              cedula: payload.cedula,
              nombre: payload.nombre,
              correo: null,
              password_hash: null,
              rol: 'estudiante',
              estado: 'pendiente',
            },
            client,
          );
        } else if (estudiante.rol !== 'estudiante') {
          throw new HttpError(
            422,
            'ROL_INVALIDO',
            'Solo se pueden inscribir usuarios con rol estudiante',
          );
        }
      }

      const existente = await inscripcionesModel.buscarPorMateriaYEstudiante(
        materiaId,
        estudiante.id,
        client,
      );
      if (existente) {
        throw new HttpError(
          409,
          'INSCRIPCION_DUPLICADA',
          'El estudiante ya está inscrito en esta materia',
        );
      }

      const inscripcion = await inscripcionesModel.crear(
        { materia_id: materiaId, estudiante_id: estudiante.id },
        client,
      );

      await client.query('COMMIT');
      return { inscripcion, estudiante };
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Si el ROLLBACK falla no se oculta el error original.
      }

      if (err instanceof HttpError) throw err;
      if (err?.code === '23505') {
        if (err.constraint === 'usuarios_cedula_key') {
          throw new HttpError(409, 'CEDULA_DUPLICADA', 'Ya existe un usuario con esa cédula');
        }
        throw new HttpError(
          409,
          'INSCRIPCION_DUPLICADA',
          'El estudiante ya está inscrito en esta materia',
        );
      }
      throw err;
    } finally {
      client.release();
    }
  },

  async listarEstudiantes(materiaId, user) {
    await obtenerMateriaGestionable(materiaId, user);
    return inscripcionesModel.listarNomina(materiaId);
  },

  async importarPdf(materiaId, archivo, user) {
    const materia = await obtenerMateriaGestionable(materiaId, user);
    if (!archivo) {
      throw new HttpError(
        400,
        'ARCHIVO_REQUERIDO',
        'Debes adjuntar un archivo .pdf en el campo "archivo"',
      );
    }

    const { metadata, filas, errores } =
      await inscripcionesPdfService.parsearListaInscripcionPdf(archivo.buffer);
    const erroresImportacion = [...errores];

    if (filas.length === 0 && erroresImportacion.length === 0) {
      erroresImportacion.push({
        fila: 1,
        columna: 'archivo',
        mensaje: 'El archivo no contiene estudiantes',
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
    let creados = 0;
    let inscritos = 0;
    let omitidos = 0;

    try {
      await client.query('BEGIN');

      const usuariosPorClave = new Map();
      const erroresNegocio = [];

      for (const fila of filas) {
        const clave = claveCedula(fila.cedula);
        if (usuariosPorClave.has(clave)) continue;
        const usuario = await usuariosModel.buscarPorCedulaNormalizada(fila.cedula, client);
        usuariosPorClave.set(clave, usuario);
        if (usuario && usuario.rol !== 'estudiante') {
          erroresNegocio.push({
            fila: fila.fila,
            columna: 'cedula',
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

      for (const fila of filas) {
        const clave = claveCedula(fila.cedula);
        let usuario = usuariosPorClave.get(clave) ?? null;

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
          creados += 1;
        }

        const existente = await inscripcionesModel.buscarPorMateriaYEstudiante(
          materiaId,
          usuario.id,
          client,
        );
        if (existente) {
          omitidos += 1;
          continue;
        }

        await inscripcionesModel.crear(
          { materia_id: materiaId, estudiante_id: usuario.id },
          client,
        );
        inscritos += 1;
      }

      await client.query('COMMIT');

      return {
        creados,
        inscritos,
        omitidos,
        errores: [],
        advertencias,
        metadata,
      };
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Si el ROLLBACK falla no se oculta el error original.
      }
      if (err instanceof HttpError) throw err;
      if (err?.code === '23505') {
        throw new HttpError(
          400,
          'IMPORTACION_INVALIDA',
          'El archivo contiene errores de validación',
          [
            {
              fila: 0,
              columna: 'cedula',
              mensaje: 'Ya existe un usuario o inscripción con esos datos',
            },
          ],
        );
      }
      throw err;
    } finally {
      client.release();
    }
  },
};

export default inscripcionesService;
