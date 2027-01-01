import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderConRutas } from '../../test/render.jsx';
import { api } from '../../services/api.js';
import { DetalleMateria } from './DetalleMateria.jsx';

function materiaConRI() {
  return {
    materia: {
      id: 10,
      codigo: 'MAT101',
      nombre: 'Cálculo Diferencial',
      escala_maxima: 20,
      nota_aprobatoria: 10,
    },
    cortes: [1, 2, 3, 4].map((numero) => ({
      id: 10 + numero,
      numero_corte: numero,
      nombre_corte: `Corte ${numero}`,
      ponderacion_corte: 25,
      evaluaciones: [],
      nota_corte: numero === 4 ? 9.5 : 18,
      completa: true,
      evaluaciones_calificadas: 1,
    })),
    nota_final: 15.88,
    estado_final: 'RI',
  };
}

function renderizar() {
  return renderConRutas(<DetalleMateria />, {
    ruta: '/estudiante/materias/:id',
    rutaInicial: '/estudiante/materias/10',
  });
}

describe('DetalleMateria', () => {
  it('muestra estado RI cuando el corte 4 no alcanza el mínimo', async () => {
    vi.spyOn(api.estudiante, 'misNotas').mockResolvedValue(materiaConRI());
    renderizar();

    const hero = await screen.findByRole('region', { name: 'Nota final' });
    expect(within(hero).getAllByText('RI').length).toBeGreaterThan(0);
    expect(
      within(hero).getByText(
        'La nota final queda en RI porque el corte 4 no alcanzó el mínimo requerido.',
      ),
    ).toBeInTheDocument();
    expect(within(hero).queryByText(/15,88/)).not.toBeInTheDocument();
  });

  it('muestra la nota final numérica cuando no hay RI', async () => {
    vi.spyOn(api.estudiante, 'misNotas').mockResolvedValue({
      ...materiaConRI(),
      estado_final: null,
      nota_final: 14.27,
    });
    renderizar();

    const hero = await screen.findByRole('region', { name: 'Nota final' });
    expect(within(hero).getByText('14,27')).toBeInTheDocument();
    expect(within(hero).getByText('Aprobada')).toBeInTheDocument();
  });
});
