import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { CeldaNota } from './CeldaNota.jsx';

describe('CeldaNota', () => {
  it('es un valor controlado con inputMode decimal', async () => {
    const onCambiar = vi.fn();
    render(
      <CeldaNota valor="14,5" onCambiar={onCambiar} onBlur={() => {}} etiqueta="Nota de Ana" />,
    );
    const campo = screen.getByLabelText('Nota de Ana');
    expect(campo).toHaveValue('14,5');
    expect(campo).toHaveAttribute('inputmode', 'decimal');
    await userEvent.clear(campo);
    await userEvent.type(campo, '18');
    expect(onCambiar).toHaveBeenCalled();
  });

  it('muestra error con aria-invalid y aria-describedby', () => {
    render(
      <CeldaNota
        valor="25"
        onCambiar={() => {}}
        onBlur={() => {}}
        etiqueta="Nota de Ana"
        error="La calificación no puede superar 20."
      />,
    );
    const campo = screen.getByLabelText('Nota de Ana');
    expect(campo).toHaveAttribute('aria-invalid', 'true');
    const descripcionId = campo.getAttribute('aria-describedby');
    expect(descripcionId).toBeTruthy();
    expect(document.getElementById(descripcionId)).toHaveTextContent(
      'La calificación no puede superar 20.',
    );
  });

  it('sin error no marca aria-invalid', () => {
    render(
      <CeldaNota valor="" onCambiar={() => {}} onBlur={() => {}} etiqueta="Nota de Luis" />,
    );
    const campo = screen.getByLabelText('Nota de Luis');
    expect(campo).not.toHaveAttribute('aria-invalid');
    expect(campo).not.toHaveAttribute('aria-describedby');
  });
});
