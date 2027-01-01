import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderSimple } from '../../test/render.jsx';
import { EditorProgramacion } from './EditorProgramacion.jsx';

function crearProgramacion() {
  return {
    cortes: [1, 2, 3, 4].map((numero) => ({
      id: numero,
      numero_corte: numero,
      nombre_corte: `Corte ${numero}`,
      ponderacion_corte: 25,
      temas: [],
      evaluaciones: [
        {
          id: numero * 10,
          titulo: 'Parcial',
          ponderacion: 100,
          nota_maxima: 20,
          tema_ids: [],
        },
      ],
    })),
  };
}

describe('EditorProgramacion', () => {
  it('lleva el foco y hace scroll al bloque de importación desde el botón superior', async () => {
    const scrollIntoView = vi.fn();
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = scrollIntoView;
    const usuario = userEvent.setup();
    try {
      renderSimple(
        <EditorProgramacion materiaId={10} programacionInicial={crearProgramacion()} />,
      );

      const boton = screen.getByRole('button', { name: 'Añadir/Editar programación' });
      expect(boton).toHaveAttribute('aria-controls', 'importar-programacion');
      await usuario.click(boton);

      const region = screen.getByRole('region', { name: 'Importar programación desde Excel' });
      expect(region).toHaveFocus();
      expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  });

  it('muestra la acción de importar también cuando no hay programación', async () => {
    const scrollIntoView = vi.fn();
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = scrollIntoView;
    const usuario = userEvent.setup();
    try {
      renderSimple(<EditorProgramacion materiaId={10} programacionInicial={{ cortes: [] }} />);

      const boton = screen.getByRole('button', { name: 'Importar programación (Excel)' });
      await usuario.click(boton);
      const region = screen.getByRole('region', { name: 'Importar programación desde Excel' });
      expect(region).toHaveFocus();
      expect(scrollIntoView).toHaveBeenCalled();
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  });
});
