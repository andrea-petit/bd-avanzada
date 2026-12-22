import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PlazoTexto } from './PlazoTexto.jsx';

describe('PlazoTexto', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 4, 10, 12, 0, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('muestra Vence hoy, mañana y en N días', () => {
    const { rerender } = render(
      <PlazoTexto fechaLimite="2026-05-10" estado="asignada" />,
    );
    expect(screen.getByText('Vence hoy')).toBeInTheDocument();
    rerender(<PlazoTexto fechaLimite="2026-05-11" estado="en_progreso" />);
    expect(screen.getByText('Vence mañana')).toBeInTheDocument();
    rerender(<PlazoTexto fechaLimite="2026-05-14" estado="en_progreso" />);
    expect(screen.getByText('Vence en 4 días')).toBeInTheDocument();
  });

  it('muestra Venció hace N días', () => {
    const { rerender } = render(
      <PlazoTexto fechaLimite="2026-05-09" estado="asignada" />,
    );
    expect(screen.getByText('Venció hace 1 día')).toBeInTheDocument();
    rerender(<PlazoTexto fechaLimite="2026-05-07" estado="asignada" />);
    expect(screen.getByText('Venció hace 3 días')).toBeInTheDocument();
  });

  it('no renderiza nada en estados cerrados ni sin fecha', () => {
    const { container, rerender } = render(
      <PlazoTexto fechaLimite="2026-05-12" estado="completada" />,
    );
    expect(container).toBeEmptyDOMElement();
    rerender(<PlazoTexto fechaLimite="2026-05-12" estado="vencida" />);
    expect(container).toBeEmptyDOMElement();
    rerender(<PlazoTexto fechaLimite={null} estado="asignada" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('solo aplica el marcador cuando resaltar es verdadero y el plazo es urgente', () => {
    const { container, rerender } = render(
      <PlazoTexto fechaLimite="2026-05-11" estado="asignada" resaltar />,
    );
    expect(container.firstChild).toHaveClass('marcador');
    rerender(<PlazoTexto fechaLimite="2026-05-11" estado="asignada" resaltar={false} />);
    expect(container.firstChild).not.toHaveClass('marcador');
    rerender(<PlazoTexto fechaLimite="2026-05-15" estado="asignada" resaltar />);
    expect(container.firstChild).not.toHaveClass('marcador');
  });
});
