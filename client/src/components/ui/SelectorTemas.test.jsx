import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { SelectorTemas } from './SelectorTemas.jsx';

const TEMAS = [
  { id: 1, titulo: 'Límites', numero_corte: 1, nombre_corte: 'Primer corte' },
  { id: 2, titulo: 'Derivadas', numero_corte: 1, nombre_corte: 'Primer corte' },
  { id: 3, titulo: 'Integrales', numero_corte: 2, nombre_corte: 'Segundo corte' },
];

function Ejemplo({ maximo = 50, disabled = false, onCambiar }) {
  const [seleccionados, setSeleccionados] = useState([]);
  return (
    <SelectorTemas
      temas={TEMAS}
      seleccionados={seleccionados}
      onCambiar={(nuevos) => {
        setSeleccionados(nuevos);
        onCambiar?.(nuevos);
      }}
      maximo={maximo}
      disabled={disabled}
    />
  );
}

describe('SelectorTemas', () => {
  it('agrupa por corte y actualiza el contador en vivo', async () => {
    const usuario = userEvent.setup();
    render(<Ejemplo />);
    expect(screen.getByText('Corte 1: Primer corte')).toBeInTheDocument();
    expect(screen.getByText('Corte 2: Segundo corte')).toBeInTheDocument();
    expect(screen.getByText('0 de 50 seleccionados')).toBeInTheDocument();
    await usuario.click(screen.getByRole('checkbox', { name: 'Límites' }));
    expect(screen.getByText('1 de 50 seleccionados')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Límites' })).toBeChecked();
  });

  it('no supera el máximo de temas seleccionados', async () => {
    const onCambiar = vi.fn();
    const usuario = userEvent.setup();
    render(<Ejemplo maximo={1} onCambiar={onCambiar} />);
    await usuario.click(screen.getByRole('checkbox', { name: 'Límites' }));
    await usuario.click(screen.getByRole('checkbox', { name: 'Derivadas' }));
    expect(screen.getByText('1 de 1 seleccionados')).toBeInTheDocument();
    expect(onCambiar).toHaveBeenCalledTimes(1);
  });

  it('se deshabilita por completo cuando disabled es verdadero', () => {
    render(<Ejemplo disabled />);
    for (const checkbox of screen.getAllByRole('checkbox')) {
      expect(checkbox).toBeDisabled();
    }
  });
});
