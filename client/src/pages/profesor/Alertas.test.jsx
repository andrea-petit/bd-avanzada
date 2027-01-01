import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderConRutas } from '../../test/render.jsx';
import { ApiError, api } from '../../services/api.js';
import { MENSAJES_ERROR } from '../../services/codigosError.js';
import { Alertas } from './Alertas.jsx';

const ALERTA = {
  id: 1,
  profesor_id: 2,
  estudiante_id: 3,
  materia_id: 10,
  corte_id: 11,
  tutoria_id: null,
  tipo: 'bajo_rendimiento',
  severidad: 'alta',
  mensaje: 'Ana Torres tiene bajo rendimiento en Cálculo Diferencial.',
  leida: false,
  leida_en: null,
  created_at: '2026-05-10T12:00:00Z',
};

function renderizarAlertas() {
  return renderConRutas(<Alertas />, {
    ruta: '/profesor/alertas',
    rutaInicial: '/profesor/alertas',
  });
}

describe('Alertas (profesor)', () => {
  it('marca todas las alertas como leídas y recarga la lista', async () => {
    const listar = vi
      .spyOn(api.alertas, 'listar')
      .mockResolvedValueOnce([ALERTA])
      .mockResolvedValue([]);
    const marcarTodas = vi
      .spyOn(api.alertas, 'marcarTodasLeidas')
      .mockResolvedValue({ actualizadas: 1 });
    const usuario = userEvent.setup();
    renderizarAlertas();

    expect(await screen.findByText(ALERTA.mensaje)).toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: 'Marcar todas como leídas' }));

    await waitFor(() => expect(marcarTodas).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Se marcó 1 alerta como leída.')).toBeInTheDocument();
    expect(
      await screen.findByText('No tienes alertas sin leer. Todo está al día.'),
    ).toBeInTheDocument();
    await waitFor(() => expect(listar).toHaveBeenCalledTimes(2));
  });

  it('muestra error si no se pueden marcar todas como leídas', async () => {
    vi.spyOn(api.alertas, 'listar').mockResolvedValue([ALERTA]);
    vi.spyOn(api.alertas, 'marcarTodasLeidas').mockRejectedValue(
      new ApiError({ status: 500, code: 'ERROR_INTERNO' }),
    );
    const usuario = userEvent.setup();
    renderizarAlertas();

    await screen.findByText(ALERTA.mensaje);
    await usuario.click(screen.getByRole('button', { name: 'Marcar todas como leídas' }));

    expect(
      await screen.findByText('No pudimos marcar todas las alertas como leídas.'),
    ).toBeInTheDocument();
    expect(screen.getByText(MENSAJES_ERROR.ERROR_INTERNO)).toBeInTheDocument();
    expect(screen.getByText(ALERTA.mensaje)).toBeInTheDocument();
  });
});
