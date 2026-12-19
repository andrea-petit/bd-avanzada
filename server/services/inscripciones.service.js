import db from '../config/db.js';
import usuariosModel from '../models/usuarios.model.js';
import inscripcionesModel from '../models/inscripciones.model.js';
import { obtenerMateriaGestionable } from './materias.service.js';
import { HttpError } from '../utils/httpError.js';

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
};

export default inscripcionesService;
