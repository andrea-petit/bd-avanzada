import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Button } from './Button.jsx';
import { Modal } from './Modal.jsx';

function Ejemplo() {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <Button onClick={() => setAbierto(true)}>Abrir ventana</Button>
      <Modal
        abierto={abierto}
        titulo="Editar materia"
        descripcion="Ajusta los datos."
        onCerrar={() => setAbierto(false)}
      >
        <p>Contenido de la ventana</p>
      </Modal>
    </>
  );
}

describe('Modal', () => {
  it('llama showModal al abrir y enfoca el diálogo', async () => {
    const showModal = vi.spyOn(HTMLDialogElement.prototype, 'showModal');
    const usuario = userEvent.setup();
    render(<Ejemplo />);
    const dialogo = document.querySelector('dialog');
    expect(dialogo).not.toHaveAttribute('open');
    await usuario.click(screen.getByRole('button', { name: 'Abrir ventana' }));
    expect(showModal).toHaveBeenCalledTimes(1);
    expect(dialogo).toHaveAttribute('open');
    expect(screen.getByText('Contenido de la ventana')).toBeInTheDocument();
  });

  it('Escape cierra y devuelve el foco al disparador', async () => {
    const usuario = userEvent.setup();
    render(<Ejemplo />);
    const disparador = screen.getByRole('button', { name: 'Abrir ventana' });
    await usuario.click(disparador);
    const dialogo = document.querySelector('dialog');
    expect(dialogo).toHaveAttribute('open');
    fireEvent(dialogo, new Event('cancel', { bubbles: true, cancelable: true }));
    expect(dialogo).not.toHaveAttribute('open');
    expect(disparador).toHaveFocus();
  });
});
