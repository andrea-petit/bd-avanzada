import materiasModel from '../models/materias.model.js';
import usuariosModel from '../models/usuarios.model.js';
import inscripcionesModel from '../models/inscripciones.model.js';
import { HttpError } from '../utils/httpError.js';

const DEFAULTS = {
  escala_maxima: 20,
  nota_aprobatoria: 10,
  porcentaje_min_asistencia: 75,
  max_ausencias: 4,
};

const CAMPOS_EDITABLES_PROFESOR = new Set([
  'nombre',
  'escala_maxima',
  'nota_aprobatoria',
  'porcentaje_min_asistencia',
  'max_ausencias',
]);

function validarRangos(materia) {
  if (!(materia.escala_maxima > 0)) {
    throw new HttpError(400, 'VALIDACION', 'escala_maxima debe ser mayor que 0', [
      { path: 'escala_maxima', message: 'Debe ser mayor que 0' },
    ]);
  }
  if (!(materia.nota_aprobatoria > 0) || materia.nota_aprobatoria > materia.escala_maxima) {
    throw new HttpError(
      400,
      'VALIDACION',
      'nota_aprobatoria debe ser mayor que 0 y menor o igual a escala_maxima',
      [{ path: 'nota_aprobatoria', message: 'Debe ser > 0 y <= escala_maxima' }],
    );
  }
  if (materia.porcentaje_min_asistencia < 0 || materia.porcentaje_min_asistencia > 100) {
    throw new HttpError(400, 'VALIDACION', 'porcentaje_min_asistencia debe estar entre 0 y 100', [
      { path: 'porcentaje_min_asistencia', message: 'Debe estar entre 0 y 100' },
    ]);
  }
  if (!Number.isInteger(Number(materia.max_ausencias)) || materia.max_ausencias <= 0) {
    throw new HttpError(400, 'VALIDACION', 'max_ausencias debe ser un entero mayor que 0', [
      { path: 'max_ausencias', message: 'Debe ser un entero > 0' },
    ]);
  }
}

async function validarProfesor(profesorId) {
  const profesor = await usuariosModel.buscarPorId(profesorId);
  if (!profesor || profesor.rol !== 'profesor') {
    throw new HttpError(
      400,
      'PROFESOR_INVALIDO',
      'El profesor indicado no existe o no tiene rol profesor',
    );
  }
}

export async function obtenerMateriaGestionable(materiaId, user) {
  const materia = await materiasModel.buscarPorId(materiaId);
  if (!materia) {
    throw new HttpError(404, 'MATERIA_NO_ENCONTRADA', 'Materia no encontrada');
  }
  if (user.rol === 'admin') return materia;
  if (user.rol === 'profesor' && materia.profesor_id === user.id) return materia;
  throw new HttpError(403, 'SIN_PERMISO', 'No tienes permisos sobre esta materia');
}

export async function obtenerMateriaVisible(materiaId, user) {
  const materia = await materiasModel.buscarPorId(materiaId);
  if (!materia) {
    throw new HttpError(404, 'MATERIA_NO_ENCONTRADA', 'Materia no encontrada');
  }
  if (user.rol === 'admin') return materia;
  if (user.rol === 'profesor' && materia.profesor_id === user.id) return materia;
  if (user.rol === 'estudiante') {
    const inscripcion = await inscripcionesModel.buscarPorMateriaYEstudiante(
      materiaId,
      user.id,
    );
    if (inscripcion) return materia;
  }
  throw new HttpError(403, 'SIN_PERMISO', 'No tienes permisos sobre esta materia');
}

const materiasService = {
  async listar(user) {
    if (user.rol === 'admin') return materiasModel.listarParaAdmin();
    if (user.rol === 'profesor') return materiasModel.listarPorProfesor(user.id);
    if (user.rol === 'estudiante') return materiasModel.listarPorEstudiante(user.id);
    throw new HttpError(403, 'SIN_PERMISO', 'Rol no permitido');
  },

  async crear(datos) {
    const materia = {
      codigo: datos.codigo,
      nombre: datos.nombre,
      periodo: datos.periodo,
      profesor_id: datos.profesor_id,
      escala_maxima: datos.escala_maxima ?? DEFAULTS.escala_maxima,
      nota_aprobatoria: datos.nota_aprobatoria ?? DEFAULTS.nota_aprobatoria,
      porcentaje_min_asistencia:
        datos.porcentaje_min_asistencia ?? DEFAULTS.porcentaje_min_asistencia,
      max_ausencias: datos.max_ausencias ?? DEFAULTS.max_ausencias,
    };

    validarRangos(materia);
    await validarProfesor(materia.profesor_id);
    return materiasModel.crear(materia);
  },

  async obtenerPorId(id, user) {
    return obtenerMateriaVisible(id, user);
  },

  async actualizar(id, cambios, user) {
    const materia = await obtenerMateriaGestionable(id, user);

    if (user.rol === 'profesor') {
      const noPermitidos = Object.keys(cambios).filter(
        (campo) => !CAMPOS_EDITABLES_PROFESOR.has(campo),
      );
      if (noPermitidos.length > 0) {
        throw new HttpError(
          403,
          'CAMPO_NO_PERMITIDO',
          'El profesor solo puede editar el nombre y los umbrales de la materia',
          noPermitidos.map((campo) => ({ path: campo, message: 'Campo no permitido para profesor' })),
        );
      }
    }

    if (
      user.rol === 'admin' &&
      cambios.profesor_id !== undefined &&
      cambios.profesor_id !== materia.profesor_id
    ) {
      await validarProfesor(cambios.profesor_id);
    }

    const combinada = { ...materia, ...cambios };
    validarRangos(combinada);

    const actualizada = await materiasModel.actualizar(id, cambios);
    if (!actualizada) {
      throw new HttpError(404, 'MATERIA_NO_ENCONTRADA', 'Materia no encontrada');
    }
    return actualizada;
  },

  async eliminar(id) {
    const materia = await materiasModel.buscarPorId(id);
    if (!materia) {
      throw new HttpError(404, 'MATERIA_NO_ENCONTRADA', 'Materia no encontrada');
    }
    const eliminada = await materiasModel.eliminar(id);
    if (!eliminada) {
      throw new HttpError(404, 'MATERIA_NO_ENCONTRADA', 'Materia no encontrada');
    }
    return { id: eliminada.id };
  },

  obtenerMateriaGestionable,
};

export default materiasService;
