import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { ControlAsistencia } from './ControlAsistencia.jsx';

function Ejemplo() {
  const [valor, setValor] = useState('presente');
  return <ControlAsistencia valor={valor} onCambiar={setValor} etiqueta="Ana Pérez" />;
}

describe('ControlAsistencia', () => {
  it('muestra un solo radio marcado y una leyenda accesible', () => {
    render(<Ejemplo />);
    const grupo = screen.getByRole('group', { name: 'Asistencia de Ana Pérez' });
    expect(grupo).toBeInTheDocument();
    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(3);
    expect(screen.getByRole('radio', { name: 'Presente' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Ausente' })).not.toBeChecked();
  });

  it('cambia con clic', async () => {
    const usuario = userEvent.setup();
    render(<Ejemplo />);
    await usuario.click(screen.getByRole('radio', { name: 'Ausente' }));
    expect(screen.getByRole('radio', { name: 'Ausente' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Presente' })).not.toBeChecked();
  });

  it('cambia con flechas del teclado', async () => {
    const usuario = userEvent.setup();
    render(<Ejemplo />);
    const presente = screen.getByRole('radio', { name: 'Presente' });
    presente.focus();
    await usuario.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: 'Ausente' })).toBeChecked();
    await usuario.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: 'Justificado' })).toBeChecked();
    await usuario.keyboard('{ArrowLeft}');
    expect(screen.getByRole('radio', { name: 'Ausente' })).toBeChecked();
  });
});
