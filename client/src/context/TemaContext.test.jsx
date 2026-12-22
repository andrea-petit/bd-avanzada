import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { BotonTema } from '../components/ui/BotonTema.jsx';
import { TemaProvider } from './TemaContext.jsx';

describe('TemaContext', () => {
  it('alterna entre claro y oscuro, actualiza el documento y guarda la preferencia', async () => {
    const usuario = userEvent.setup();
    render(
      <TemaProvider>
        <BotonTema mostrarTexto />
      </TemaProvider>,
    );

    const botonOscuro = screen.getByRole('button', { name: 'Activar modo oscuro' });
    expect(botonOscuro).toHaveAttribute('aria-pressed', 'false');
    expect(document.documentElement.dataset.tema).toBeUndefined();

    await usuario.click(botonOscuro);

    expect(document.documentElement.dataset.tema).toBe('oscuro');
    expect(localStorage.getItem('tutoria.tema')).toBe('oscuro');
    expect(screen.getByRole('button', { name: 'Activar modo claro' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await usuario.click(screen.getByRole('button', { name: 'Activar modo claro' }));

    expect(document.documentElement.dataset.tema).toBeUndefined();
    expect(localStorage.getItem('tutoria.tema')).toBe('claro');
  });

  it('lee la preferencia guardada al montar', () => {
    localStorage.setItem('tutoria.tema', 'oscuro');
    render(
      <TemaProvider>
        <BotonTema />
      </TemaProvider>,
    );

    expect(document.documentElement.dataset.tema).toBe('oscuro');
    expect(screen.getByRole('button', { name: 'Activar modo claro' })).toBeInTheDocument();
  });
});
