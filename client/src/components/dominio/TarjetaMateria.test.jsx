import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderConRutas } from '../../test/render.jsx';
import { TarjetaMateria } from './TarjetaMateria.jsx';

const MATERIA = {
  id: 1,
  codigo: 'DEMO101',
  nombre: 'Cálculo I',
  periodo: '2026-1',
  escala_maxima: 20,
  nota_aprobatoria: 10,
  porcentaje_min_asistencia: 75,
};

function renderizar(props = {}) {
  return renderConRutas(
    <TarjetaMateria
      materia={MATERIA}
      rol="estudiante"
      a="/estudiante/materias/1"
      resumen={{ promedio: 14, enRiesgo: false }}
      {...props}
    />,
  );
}

describe('TarjetaMateria', () => {
  it('muestra Sin calificaciones cuando el promedio es nulo', () => {
    renderizar({ resumen: { promedio: null, enRiesgo: false } });
    expect(screen.getByText('Sin calificaciones todavía')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('muestra estado En riesgo sin marcador si no se resalta', () => {
    renderizar({ resumen: { promedio: 8, enRiesgo: true }, resaltar: false });
    expect(screen.getByText('En riesgo')).toBeInTheDocument();
    expect(screen.getByText(/8[,.]00/).closest('strong')).not.toHaveClass('marcador');
  });

  it('aplica el marcador al promedio en riesgo solo si se resalta', () => {
    renderizar({ resumen: { promedio: 8, enRiesgo: true }, resaltar: true });
    expect(screen.getByText(/8[,.]00/).closest('strong')).toHaveClass('marcador');
  });

  it('tiene un solo enlace y ningún botón anidado', () => {
    renderizar();
    const enlaces = screen.getAllByRole('link');
    expect(enlaces).toHaveLength(1);
    expect(enlaces[0]).toHaveAttribute('href', '/estudiante/materias/1');
    expect(enlaces[0]).toHaveTextContent('Cálculo I');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('en rol profesor muestra los umbrales', () => {
    renderizar({ rol: 'profesor', a: '/profesor/materias/1', resumen: null });
    expect(screen.getByText('0 a 20')).toBeInTheDocument();
    expect(screen.getByText('75%')).toBeInTheDocument();
    expect(screen.getByText('Gestionar materia')).toBeInTheDocument();
  });
});
