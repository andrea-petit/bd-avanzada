import alertasModel from '../models/alertas.model.js';
import { HttpError } from '../utils/httpError.js';

const alertasService = {
  async listar(user, filtros = {}) {
    if (user.rol !== 'profesor' && user.rol !== 'admin') {
      throw new HttpError(403, 'SIN_PERMISO', 'No tienes permisos para ver alertas');
    }
    const profesorId = user.rol === 'admin' ? null : user.id;
    const leida = filtros.leida === undefined ? null : filtros.leida;
    return alertasModel.listar({ profesor_id: profesorId, leida });
  },

  async marcarLeida(id, user) {
    const alerta = await alertasModel.buscarPorId(id);
    if (!alerta) {
      throw new HttpError(404, 'ALERTA_NO_ENCONTRADA', 'Alerta no encontrada');
    }
    if (user.rol !== 'admin' && Number(alerta.profesor_id) !== Number(user.id)) {
      throw new HttpError(403, 'SIN_PERMISO', 'No tienes permisos sobre esta alerta');
    }
    if (alerta.leida) return alerta;
    const actualizada = await alertasModel.marcarLeida(id);
    return actualizada ?? alerta;
  },

  async marcarTodasLeidas(user) {
    if (user.rol !== 'profesor' && user.rol !== 'admin') {
      throw new HttpError(403, 'SIN_PERMISO', 'No tienes permisos para actualizar alertas');
    }
    const profesorId = user.rol === 'admin' ? null : user.id;
    const actualizadas = await alertasModel.marcarTodasLeidas(profesorId);
    return { actualizadas };
  },
};

export default alertasService;
