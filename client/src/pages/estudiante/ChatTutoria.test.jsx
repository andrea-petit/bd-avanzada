import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderConRutas } from '../../test/render.jsx';
import { ApiError, api } from '../../services/api.js';
import { MENSAJES_ERROR } from '../../services/codigosError.js';
import { ChatTutoria } from './ChatTutoria.jsx';

const BASE = {
  id: 7,
  estado: 'asignada',
  materia_nombre: 'Cálculo I',
  materia_codigo: 'DEMO101',
  numero_corte: 1,
  nombre_corte: 'Primer corte',
  fecha_limite: '2026-05-17',
  mensajes: [],
};

const REPORTE = {
  id: 3,
  nivel_comprension: 'medio',
  resumen_ejecutivo: 'Repasó el concepto de derivada.',
  puntos_debiles: [{ tema: 'Regla de la cadena', detalle: 'Confunde la composición.' }],
  recomendaciones: 'Practica ejercicios de composición.',
  requiere_alerta: false,
  created_at: '2026-05-10T12:10:00Z',
  leido_por_profesor: false,
};

function renderizarChat() {
  return renderConRutas(<ChatTutoria />, {
    ruta: '/estudiante/tutorias/:id',
    rutaInicial: '/estudiante/tutorias/7',
    rutas: [{ path: '/estudiante/tutorias', element: <p>Mis tutorías</p> }],
  });
}

function mensaje(id, emisor, contenido) {
  return { id, emisor, contenido, created_at: '2026-05-10T12:00:00Z' };
}

describe('ChatTutoria', () => {
  it('envía un mensaje y pinta la burbuja del estudiante y la de la IA', async () => {
    vi.spyOn(api.tutorias, 'obtener').mockResolvedValue({ ...BASE, mensajes: [] });
    const enviar = vi.spyOn(api.tutorias, 'enviarMensaje').mockResolvedValue({
      estado: 'en_progreso',
      mensaje_estudiante: mensaje(11, 'estudiante', '¿Qué es una derivada?'),
      mensaje_ia: mensaje(12, 'ia', 'Una derivada mide el cambio instantáneo.'),
    });
    const usuario = userEvent.setup();
    renderizarChat();

    expect(await screen.findByRole('heading', { name: 'Tutoría de Cálculo I' })).toBeInTheDocument();
    const campo = screen.getByLabelText(/escribe tu mensaje/i);
    await usuario.type(campo, '¿Qué es una derivada?');
    await usuario.click(screen.getByRole('button', { name: 'Enviar' }));

    expect(await screen.findByText('Una derivada mide el cambio instantáneo.')).toBeInTheDocument();
    expect(screen.getByText('¿Qué es una derivada?')).toBeInTheDocument();
    expect(enviar).toHaveBeenCalledWith('7', '¿Qué es una derivada?');
    expect(campo).toHaveValue('');
    expect(await screen.findByRole('button', { name: 'Finalizar y generar informe' })).toBeInTheDocument();
  });

  it('con IA_ERROR recarga la tutoría y conserva el mensaje del estudiante', async () => {
    const obtener = vi
      .spyOn(api.tutorias, 'obtener')
      .mockResolvedValueOnce({ ...BASE, mensajes: [] })
      .mockResolvedValueOnce({
        ...BASE,
        mensajes: [mensaje(11, 'estudiante', 'Mi duda guardada')],
      });
    vi.spyOn(api.tutorias, 'enviarMensaje').mockRejectedValue(
      new ApiError({ status: 502, code: 'IA_ERROR' }),
    );
    const usuario = userEvent.setup();
    renderizarChat();

    const campo = await screen.findByLabelText(/escribe tu mensaje/i);
    await usuario.type(campo, 'Mi duda guardada');
    await usuario.click(screen.getByRole('button', { name: 'Enviar' }));

    expect(await screen.findByText(MENSAJES_ERROR.IA_ERROR)).toBeInTheDocument();
    expect(await screen.findByText('Mi duda guardada')).toBeInTheDocument();
    await waitFor(() => expect(obtener).toHaveBeenCalledTimes(2));
  });

  it('al finalizar muestra el informe de la tutoría', async () => {
    vi.spyOn(api.tutorias, 'obtener').mockResolvedValue({
      ...BASE,
      estado: 'en_progreso',
      mensajes: [mensaje(11, 'estudiante', 'Hola'), mensaje(12, 'ia', 'Hola, ¿en qué te ayudo?')],
    });
    const cerrar = vi.spyOn(api.tutorias, 'cerrar').mockResolvedValue({
      tutoria: { ...BASE, estado: 'completada' },
      reporte: REPORTE,
    });
    const usuario = userEvent.setup();
    renderizarChat();

    await usuario.click(
      await screen.findByRole('button', { name: 'Finalizar y generar informe' }),
    );
    const dialogo = document.querySelector('dialog');
    expect(dialogo).toHaveAttribute('open');
    await usuario.click(
      within(dialogo).getByRole('button', { name: 'Finalizar y generar informe' }),
    );

    expect(await screen.findByText('Resumen de la conversación')).toBeInTheDocument();
    expect(screen.getByText('Repasó el concepto de derivada.')).toBeInTheDocument();
    expect(screen.getByText('Regla de la cadena')).toBeInTheDocument();
    expect(screen.getByText('Comprensión media')).toBeInTheDocument();
    expect(cerrar).toHaveBeenCalledWith('7');
    expect(screen.queryByLabelText(/escribe tu mensaje/i)).not.toBeInTheDocument();
  });

  it('con 40 mensajes deshabilita el compositor y explica el límite', async () => {
    const mensajes = Array.from({ length: 40 }, (_, indice) =>
      mensaje(indice + 1, indice % 2 === 0 ? 'estudiante' : 'ia', `Mensaje ${indice + 1}`),
    );
    vi.spyOn(api.tutorias, 'obtener').mockResolvedValue({
      ...BASE,
      estado: 'en_progreso',
      mensajes,
    });
    renderizarChat();

    expect(await screen.findByText('Llegaste al límite de 40 mensajes.')).toBeInTheDocument();
    expect(screen.queryByLabelText(/escribe tu mensaje/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Finalizar y generar informe' })).toBeInTheDocument();
  });

  it('rechaza una tutoría asignada y muestra el estado rechazada', async () => {
    vi.spyOn(api.tutorias, 'obtener').mockResolvedValue({ ...BASE, estado: 'asignada', mensajes: [] });
    const rechazar = vi.spyOn(api.tutorias, 'rechazar').mockResolvedValue({
      ...BASE,
      estado: 'rechazada',
    });
    const usuario = userEvent.setup();
    renderizarChat();

    await usuario.click(await screen.findByRole('button', { name: 'Rechazar tutoría' }));
    const dialogo = [...document.querySelectorAll('dialog')].find((item) => item.hasAttribute('open'));
    expect(dialogo).toBeTruthy();
    expect(within(dialogo).getByText('¿Rechazar la tutoría?')).toBeInTheDocument();
    await usuario.click(within(dialogo).getByRole('button', { name: 'Rechazar tutoría' }));

    await waitFor(() => expect(rechazar).toHaveBeenCalledWith('7'));
    expect(await screen.findByText('Tutoría rechazada.')).toBeInTheDocument();
    expect(await screen.findByText('Esta tutoría fue rechazada.')).toBeInTheDocument();
    expect(screen.getByText('Rechazada', { exact: true })).toBeInTheDocument();
    expect(screen.queryByLabelText(/escribe tu mensaje/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Rechazar tutoría' })).not.toBeInTheDocument();
  });

  it('muestra el error si no se puede rechazar la tutoría', async () => {
    vi.spyOn(api.tutorias, 'obtener').mockResolvedValue({ ...BASE, estado: 'asignada', mensajes: [] });
    vi.spyOn(api.tutorias, 'rechazar').mockRejectedValue(
      new ApiError({ status: 409, code: 'TRANSICION_INVALIDA' }),
    );
    const usuario = userEvent.setup();
    renderizarChat();

    await usuario.click(await screen.findByRole('button', { name: 'Rechazar tutoría' }));
    const dialogo = [...document.querySelectorAll('dialog')].find((item) => item.hasAttribute('open'));
    await usuario.click(within(dialogo).getByRole('button', { name: 'Rechazar tutoría' }));

    expect(
      await within(dialogo).findByText('No pudimos rechazar la tutoría.'),
    ).toBeInTheDocument();
    expect(within(dialogo).getByText(MENSAJES_ERROR.TRANSICION_INVALIDA)).toBeInTheDocument();
    expect(dialogo).toHaveAttribute('open');
  });

  it('muestra el error de carga con opción de reintentar', async () => {
    const obtener = vi
      .spyOn(api.tutorias, 'obtener')
      .mockRejectedValueOnce(new ApiError({ status: 404, code: 'TUTORIA_NO_ENCONTRADA' }))
      .mockResolvedValueOnce({ ...BASE, mensajes: [] });
    const usuario = userEvent.setup();
    renderizarChat();

    expect(
      await screen.findByText('No pudimos abrir esta tutoría.'),
    ).toBeInTheDocument();
    expect(screen.getByText(MENSAJES_ERROR.TUTORIA_NO_ENCONTRADA)).toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('heading', { name: 'Tutoría de Cálculo I' })).toBeInTheDocument();
    expect(obtener).toHaveBeenCalledTimes(2);
  });
});
