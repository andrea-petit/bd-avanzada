import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { FileDropzone } from './FileDropzone.jsx';

function Ejemplo({ onArchivo, maxMB = 5 }) {
  const [archivo, setArchivo] = useState(null);
  return (
    <FileDropzone
      etiqueta="Archivo de notas"
      ayuda="Archivo .xlsx de hasta 5 MB."
      maxMB={maxMB}
      archivo={archivo}
      onArchivo={(nuevo) => {
        setArchivo(nuevo);
        onArchivo?.(nuevo);
      }}
    />
  );
}

describe('FileDropzone', () => {
  it('acepta un archivo con extensión y tamaño válidos', async () => {
    const onArchivo = vi.fn();
    const { container } = render(<Ejemplo onArchivo={onArchivo} />);
    const input = container.querySelector('input[type="file"]');
    const archivo = new File(['contenido'], 'notas.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    await userEvent.upload(input, archivo);
    expect(onArchivo).toHaveBeenLastCalledWith(archivo);
    expect(screen.getByText('notas.xlsx')).toBeInTheDocument();
  });

  it('rechaza una extensión inválida y llama onArchivo(null)', () => {
    const onArchivo = vi.fn();
    const { container } = render(<Ejemplo onArchivo={onArchivo} />);
    const input = container.querySelector('input[type="file"]');
    const archivo = new File(['contenido'], 'notas.pdf', { type: 'application/pdf' });
    fireEvent.change(input, { target: { files: [archivo] } });
    expect(screen.getByRole('alert')).toHaveTextContent('El archivo debe ser .xlsx.');
    expect(onArchivo).toHaveBeenLastCalledWith(null);
  });

  it('rechaza un archivo mayor al máximo permitido', () => {
    const onArchivo = vi.fn();
    const { container } = render(<Ejemplo onArchivo={onArchivo} maxMB={1} />);
    const input = container.querySelector('input[type="file"]');
    const archivo = new File([new Uint8Array(2 * 1024 * 1024)], 'grande.xlsx');
    fireEvent.change(input, { target: { files: [archivo] } });
    expect(screen.getByRole('alert')).toHaveTextContent('supera el máximo de 1 MB');
    expect(onArchivo).toHaveBeenLastCalledWith(null);
  });

  it('permite quitar el archivo seleccionado', async () => {
    const onArchivo = vi.fn();
    const { container } = render(<Ejemplo onArchivo={onArchivo} />);
    const input = container.querySelector('input[type="file"]');
    await userEvent.upload(input, new File(['contenido'], 'notas.xlsx'));
    expect(screen.getByText('notas.xlsx')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Quitar archivo' }));
    expect(onArchivo).toHaveBeenLastCalledWith(null);
    expect(screen.queryByText('notas.xlsx')).not.toBeInTheDocument();
  });
});
