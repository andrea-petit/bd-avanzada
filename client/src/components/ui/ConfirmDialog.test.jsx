import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Button } from './Button.jsx';
import { ConfirmDialog } from './ConfirmDialog.jsx';

function Ejemplo({ cargando = false, onConfirmar = () => {} }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <Button onClick={() => setAbierto(true)}>Abrir confirmación</Button>
      <ConfirmDialog
        abierto={abierto}
        titulo="¿Eliminar Cálculo I?"
        textoConfirmar="Eliminar materia"
        cargando={cargando}
        onConfirmar={onConfirmar}
        onCerrar={() => setAbierto(false)}
      >
        <p>Esta acción no se puede deshacer.</p>
      </ConfirmDialog>
    </>
  );
}

describe('ConfirmDialog', () => {
  it('enfoca Cancelar al abrir y confirma con el verbo exacto', async () => {
    const onConfirmar = vi.fn();
    const usuario = userEvent.setup();
    render(<Ejemplo onConfirmar={onConfirmar} />);
    await usuario.click(screen.getByRole('button', { name: 'Abrir confirmación' }));
    const cancelar = screen.getByRole('button', { name: 'Cancelar' });
    expect(cancelar).toHaveFocus();
    const confirmar = screen.getByRole('button', { name: 'Eliminar materia' });
    await usuario.click(confirmar);
    expect(onConfirmar).toHaveBeenCalledTimes(1);
  });

  it('no se cierra con Escape ni con Cancelar mientras está cargando', async () => {
    const usuario = userEvent.setup();
    render(<Ejemplo cargando />);
    await usuario.click(screen.getByRole('button', { name: 'Abrir confirmación' }));
    const dialogo = document.querySelector('dialog');
    expect(dialogo).toHaveAttribute('open');
    fireEvent(dialogo, new Event('cancel', { bubbles: true, cancelable: true }));
    expect(dialogo).toHaveAttribute('open');
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled();
  });

  it('al cerrar devuelve el foco al disparador', async () => {
    const usuario = userEvent.setup();
    render(<Ejemplo />);
    const disparador = screen.getByRole('button', { name: 'Abrir confirmación' });
    await usuario.click(disparador);
    await usuario.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(disparador).toHaveFocus();
  });
});
