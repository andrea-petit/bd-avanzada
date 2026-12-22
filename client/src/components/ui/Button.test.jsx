import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Plus } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import { Button } from './Button.jsx';

describe('Button', () => {
  it('cargando deshabilita, marca aria-busy y no dispara clics', async () => {
    const onClick = vi.fn();
    render(
      <Button cargando onClick={onClick}>
        Guardar
      </Button>,
    );
    const boton = screen.getByRole('button', { name: /guardar/i });
    expect(boton).toBeDisabled();
    expect(boton).toHaveAttribute('aria-busy', 'true');
    await userEvent.click(boton);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('no dispara dos veces si se deshabilita tras el primer clic', async () => {
    const onClick = vi.fn();
    const { rerender } = render(<Button onClick={onClick}>Enviar</Button>);
    const boton = screen.getByRole('button', { name: /enviar/i });
    await userEvent.click(boton);
    expect(onClick).toHaveBeenCalledTimes(1);
    rerender(
      <Button cargando onClick={onClick}>
        Enviar
      </Button>,
    );
    await userEvent.click(boton);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('oculta los iconos decorativos a lectores de pantalla', () => {
    const { container } = render(
      <Button iconoIzquierda={Plus} iconoDerecha={Plus}>
        Crear
      </Button>,
    );
    const iconos = container.querySelectorAll('svg');
    expect(iconos).toHaveLength(2);
    iconos.forEach((icono) => expect(icono).toHaveAttribute('aria-hidden', 'true'));
  });
});
