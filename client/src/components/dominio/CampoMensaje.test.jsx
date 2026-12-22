import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { CampoMensaje } from './CampoMensaje.jsx';

function punteroFino(matches) {
  window.matchMedia = vi.fn().mockReturnValue({
    matches,
    addEventListener() {},
    removeEventListener() {},
  });
}

describe('CampoMensaje', () => {
  it('envía con Enter en puntero fino y limpia el campo', async () => {
    punteroFino(true);
    const onEnviar = vi.fn().mockResolvedValue(true);
    render(<CampoMensaje onEnviar={onEnviar} />);
    const campo = screen.getByLabelText(/escribe tu mensaje/i);
    await userEvent.type(campo, '¿Qué es una derivada?{Enter}');
    expect(onEnviar).toHaveBeenCalledWith('¿Qué es una derivada?');
    expect(campo).toHaveValue('');
  });

  it('con Shift+Enter agrega una línea y no envía', async () => {
    punteroFino(true);
    const onEnviar = vi.fn();
    render(<CampoMensaje onEnviar={onEnviar} />);
    const campo = screen.getByLabelText(/escribe tu mensaje/i);
    await userEvent.type(campo, 'Línea 1{Shift>}{Enter}{/Shift}Línea 2');
    expect(onEnviar).not.toHaveBeenCalled();
    expect(campo).toHaveValue('Línea 1\nLínea 2');
  });

  it('restaura el texto si onEnviar devuelve false', async () => {
    punteroFino(true);
    const onEnviar = vi.fn().mockResolvedValue(false);
    render(<CampoMensaje onEnviar={onEnviar} />);
    const campo = screen.getByLabelText(/escribe tu mensaje/i);
    await userEvent.type(campo, 'Hola{Enter}');
    expect(await screen.findByDisplayValue('Hola')).toBeInTheDocument();
    expect(campo).toHaveFocus();
  });

  it('en táctil Enter no envía', async () => {
    punteroFino(false);
    const onEnviar = vi.fn();
    render(<CampoMensaje onEnviar={onEnviar} />);
    await userEvent.type(screen.getByLabelText(/escribe tu mensaje/i), 'Hola{Enter}');
    expect(onEnviar).not.toHaveBeenCalled();
  });

  it('respeta el límite de 2000 caracteres', () => {
    punteroFino(true);
    const onEnviar = vi.fn();
    render(<CampoMensaje onEnviar={onEnviar} maximo={2000} />);
    const campo = screen.getByLabelText(/escribe tu mensaje/i);
    fireEvent.change(campo, { target: { value: 'a'.repeat(2500) } });
    expect(campo.value).toHaveLength(2000);
    expect(screen.getByText('2000/2000')).toBeInTheDocument();
  });
});
