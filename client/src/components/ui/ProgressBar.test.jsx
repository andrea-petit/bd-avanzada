import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ProgressBar } from './ProgressBar.jsx';

describe('ProgressBar', () => {
  it('expone role progressbar con valores y etiqueta accesible', () => {
    render(
      <ProgressBar
        valor={14}
        maximo={20}
        umbral={10}
        etiqueta="Promedio 14 de 20. Apruebas con 10."
      />,
    );
    const barra = screen.getByRole('progressbar');
    expect(barra).toHaveAttribute('aria-valuenow', '14');
    expect(barra).toHaveAttribute('aria-valuemin', '0');
    expect(barra).toHaveAttribute('aria-valuemax', '20');
    expect(barra).toHaveAttribute('aria-valuetext', 'Promedio 14 de 20. Apruebas con 10.');
  });

  it('limita el valor al máximo y genera texto por defecto', () => {
    render(<ProgressBar valor={30} maximo={20} />);
    const barra = screen.getByRole('progressbar');
    expect(barra).toHaveAttribute('aria-valuenow', '20');
    expect(barra).toHaveAttribute('aria-valuetext', '20 de 20');
  });
});
