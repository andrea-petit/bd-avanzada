import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { HojaNotas, claveNota } from './HojaNotas.jsx';

const MATERIA = { id: 1, escala_maxima: 20, nota_aprobatoria: 10 };
const CORTE = { id: 10, numero_corte: 1, nombre_corte: 'Primer corte', ponderacion_corte: 25 };
const EVALUACIONES = [
  { id: 100, titulo: 'Parcial', ponderacion: 100, nota_maxima: 20 },
];
const ESTUDIANTES = [
  {
    inscripcion_id: 5,
    nombre: 'Ana Pérez',
    cedula: '3000000001',
    evaluaciones: [
      { evaluacion_id: 100, titulo: 'Parcial', ponderacion: 100, nota_maxima: 20, calificacion_obtenida: 14 },
    ],
    nota_corte: 14,
    completa: true,
    evaluaciones_calificadas: 1,
  },
  {
    inscripcion_id: 6,
    nombre: 'Luis Gómez',
    cedula: '3000000002',
    evaluaciones: [
      { evaluacion_id: 100, titulo: 'Parcial', ponderacion: 100, nota_maxima: 20, calificacion_obtenida: null },
    ],
    nota_corte: null,
    completa: false,
    evaluaciones_calificadas: 0,
  },
];

function renderizar(props = {}) {
  const base = {
    materia: MATERIA,
    corte: CORTE,
    evaluaciones: EVALUACIONES,
    estudiantes: ESTUDIANTES,
    valores: {},
    errores: {},
    onCambiar: vi.fn(),
    onBlur: vi.fn(),
    pendientes: 0,
    onGuardar: vi.fn(),
    onDescartar: vi.fn(),
  };
  return render(<HojaNotas {...base} {...props} />);
}

describe('HojaNotas', () => {
  it('claveNota compone inscripción y evaluación', () => {
    expect(claveNota(5, 100)).toBe('5:100');
  });

  it('muestra la tabla con encabezados, notas y Sin notas cuando no hay calificaciones', () => {
    renderizar();
    expect(screen.getByRole('heading', { name: 'Corte 1: Primer corte' })).toBeInTheDocument();
    const tabla = screen.getByRole('table', { name: 'Notas del corte 1: Primer corte' });
    expect(within(tabla).getByText('Ana Pérez')).toBeInTheDocument();
    expect(within(tabla).getByText('Luis Gómez')).toBeInTheDocument();
    expect(within(tabla).getByText('Sin notas')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Parcial de Ana Pérez' })).toHaveValue('14');
    expect(screen.getByRole('textbox', { name: 'Parcial de Luis Gómez' })).toHaveValue('');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '14');
  });

  it('llama onCambiar y onBlur con la clave de la celda', async () => {
    const onCambiar = vi.fn();
    const onBlur = vi.fn();
    const usuario = userEvent.setup();
    renderizar({ onCambiar, onBlur });
    const celda = screen.getByRole('textbox', { name: 'Parcial de Luis Gómez' });
    await usuario.type(celda, '1');
    expect(onCambiar).toHaveBeenCalledWith('6:100', '1');
    await usuario.tab();
    expect(onBlur).toHaveBeenCalledWith('6:100');
  });

  it('muestra los errores por celda y el resumen antes de guardar', () => {
    renderizar({ errores: { '6:100': 'La calificación no puede superar 20.' } });
    expect(
      screen.getByText('Revisa las celdas marcadas antes de guardar.'),
    ).toBeInTheDocument();
    expect(screen.getAllByText('La calificación no puede superar 20.').length).toBeGreaterThanOrEqual(1);
    const celda = screen.getByRole('textbox', { name: 'Parcial de Luis Gómez' });
    expect(celda).toHaveAttribute('aria-invalid', 'true');
  });

  it('muestra el error de guardado del servidor', () => {
    renderizar({ errorGuardado: 'No pudimos conectarnos con el servidor.' });
    expect(screen.getByText('No pudimos guardar las notas.')).toBeInTheDocument();
    expect(screen.getByText('No pudimos conectarnos con el servidor.')).toBeInTheDocument();
  });

  it('muestra la barra de guardado con pendientes y dispara guardar y descartar', async () => {
    const onGuardar = vi.fn();
    const onDescartar = vi.fn();
    const usuario = userEvent.setup();
    renderizar({ pendientes: 2, onGuardar, onDescartar });
    expect(screen.getByText('2 notas sin guardar')).toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(onGuardar).toHaveBeenCalledTimes(1);
    await usuario.click(screen.getByRole('button', { name: 'Descartar' }));
    expect(onDescartar).toHaveBeenCalledTimes(1);
  });

  it('sin pendientes no muestra la barra de guardado', () => {
    renderizar({ pendientes: 0 });
    expect(screen.queryByRole('region', { name: 'Cambios sin guardar' })).not.toBeInTheDocument();
  });

  it('sin estudiantes muestra el estado vacío', () => {
    renderizar({ estudiantes: [] });
    expect(screen.getByText('No hay estudiantes inscritos')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('deshabilita las celdas cuando disabled es verdadero', () => {
    renderizar({ disabled: true });
    expect(screen.getByRole('textbox', { name: 'Parcial de Ana Pérez' })).toBeDisabled();
  });
});
