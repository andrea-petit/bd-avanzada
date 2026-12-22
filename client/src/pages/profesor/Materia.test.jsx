import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderConRutas } from '../../test/render.jsx';
import { api } from '../../services/api.js';
import { Materia } from './Materia.jsx';

const MATERIA = {
  id: 1,
  codigo: 'DEMO101',
  nombre: 'Cálculo I',
  periodo: '2026-1',
  profesor_id: 2,
  escala_maxima: 20,
  nota_aprobatoria: 10,
  porcentaje_min_asistencia: 75,
  max_ausencias: 4,
};

const CORTE = {
  id: 10,
  numero_corte: 1,
  nombre_corte: 'Primer corte',
  ponderacion_corte: 25,
};

const PROGRAMACION = {
  cortes: [
    {
      ...CORTE,
      temas: [{ id: 100, titulo: 'Límites', orden: 1 }],
      evaluaciones: [{ id: 200, titulo: 'Parcial', ponderacion: 100, nota_maxima: 20 }],
    },
  ],
};

const MATRIZ = {
  materia: MATERIA,
  corte: CORTE,
  evaluaciones: [{ id: 200, titulo: 'Parcial', ponderacion: 100, nota_maxima: 20 }],
  estudiantes: [
    {
      inscripcion_id: 5,
      estudiante_id: 9,
      cedula: '3000000001',
      nombre: 'Ana Pérez',
      estado: 'activo',
      evaluaciones: [
        {
          evaluacion_id: 200,
          titulo: 'Parcial',
          ponderacion: 100,
          nota_maxima: 20,
          calificacion_obtenida: null,
        },
      ],
      nota_corte: null,
      completa: false,
      evaluaciones_calificadas: 0,
    },
  ],
};

const NOMINA = [
  {
    inscripcion_id: 5,
    estudiante_id: 9,
    cedula: '3000000001',
    nombre: 'Ana Pérez',
    correo: 'ana@example.com',
    estado: 'activo',
    promedio: null,
    porcentaje_asistencia: null,
  },
  {
    inscripcion_id: 6,
    estudiante_id: 10,
    cedula: '3000000002',
    nombre: 'Luis Gómez',
    correo: 'luis@example.com',
    estado: 'activo',
    promedio: null,
    porcentaje_asistencia: null,
  },
];

function renderizarMateria(rutaInicial) {
  vi.spyOn(api.materias, 'obtener').mockResolvedValue(MATERIA);
  return renderConRutas(<Materia />, {
    ruta: '/profesor/materias/:id',
    rutaInicial,
  });
}

describe('Materia (profesor)', () => {
  it('abre la pestaña indicada en ?tab= y guarda las notas con celdas sucias', async () => {
    vi.spyOn(api.programacion, 'obtener').mockResolvedValue(PROGRAMACION);
    const obtenerNotas = vi.spyOn(api.notas, 'obtener').mockResolvedValue(MATRIZ);
    const guardar = vi.spyOn(api.notas, 'guardar').mockResolvedValue({
      actualizadas: 1,
      notas: [],
      riesgo: { tutoriasCreadas: 0, alertasCreadas: 0 },
    });
    const usuario = userEvent.setup();
    renderizarMateria('/profesor/materias/1?tab=notas');

    expect(await screen.findByRole('heading', { name: 'Cálculo I' })).toBeInTheDocument();
    const tabNotas = await screen.findByRole('tab', { name: 'Notas' });
    expect(tabNotas).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByRole('heading', { name: 'Corte 1: Primer corte' })).toBeInTheDocument();
    expect(api.materias.obtener).toHaveBeenCalledWith('1', expect.anything());
    expect(api.programacion.obtener).toHaveBeenCalledWith(1, expect.anything());
    expect(obtenerNotas).toHaveBeenCalledWith(1, 10, expect.anything());

    const celda = screen.getByRole('textbox', { name: 'Parcial de Ana Pérez' });
    await usuario.type(celda, '15');
    expect(screen.getByText('1 nota sin guardar')).toBeInTheDocument();

    await usuario.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() =>
      expect(guardar).toHaveBeenCalledWith(1, 10, [
        { inscripcion_id: 5, evaluacion_id: 200, calificacion_obtenida: 15 },
      ]),
    );
    expect(await screen.findByText('Guardamos 1 nota.')).toBeInTheDocument();
    await waitFor(() => expect(obtenerNotas).toHaveBeenCalledTimes(2));
  });

  it('no envía celdas con notas fuera de rango y marca el error', async () => {
    vi.spyOn(api.programacion, 'obtener').mockResolvedValue(PROGRAMACION);
    vi.spyOn(api.notas, 'obtener').mockResolvedValue(MATRIZ);
    const guardar = vi.spyOn(api.notas, 'guardar');
    const usuario = userEvent.setup();
    renderizarMateria('/profesor/materias/1?tab=notas');

    const celda = await screen.findByRole('textbox', { name: 'Parcial de Ana Pérez' });
    await usuario.type(celda, '25');
    await usuario.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect(
      await screen.findByText('Revisa las celdas marcadas antes de guardar.'),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText('La calificación no puede superar 20.').length,
    ).toBeGreaterThanOrEqual(1);
    expect(celda).toHaveAttribute('aria-invalid', 'true');
    expect(guardar).not.toHaveBeenCalled();
  });

  it('compone la asistencia con la nómina completa y guarda todas las filas', async () => {
    vi.spyOn(api.materias, 'estudiantes').mockResolvedValue(NOMINA);
    const listar = vi.spyOn(api.asistencias, 'listar').mockResolvedValue([
      {
        id: 1,
        inscripcion_id: 5,
        corte_id: null,
        fecha: '2026-05-10',
        estado: 'ausente',
        alerta_manual_asistencia: false,
        cedula: '3000000001',
        nombre: 'Ana Pérez',
        numero_corte: 1,
      },
    ]);
    const guardar = vi.spyOn(api.asistencias, 'guardar').mockResolvedValue({
      actualizadas: 2,
      asistencias: [],
      riesgo: { tutoriasCreadas: 0, alertasCreadas: 0 },
    });
    const usuario = userEvent.setup();
    renderizarMateria('/profesor/materias/1?tab=asistencia&fecha=2026-05-10');

    expect(await screen.findByText('Luis Gómez')).toBeInTheDocument();
    expect(listar).toHaveBeenCalledWith(1, { fecha: '2026-05-10' }, expect.anything());
    expect(screen.getByLabelText('Fecha')).toHaveValue('2026-05-10');

    const grupoAna = screen.getByRole('group', { name: 'Asistencia de Ana Pérez' });
    const grupoLuis = screen.getByRole('group', { name: 'Asistencia de Luis Gómez' });
    expect(within(grupoAna).getByRole('radio', { name: 'Ausente' })).toBeChecked();
    expect(within(grupoLuis).getByRole('radio', { name: 'Presente' })).toBeChecked();

    await usuario.click(screen.getByRole('button', { name: 'Guardar asistencia' }));
    await waitFor(() =>
      expect(guardar).toHaveBeenCalledWith(1, [
        {
          inscripcion_id: 5,
          fecha: '2026-05-10',
          estado: 'ausente',
          corte_id: null,
          alerta_manual_asistencia: false,
        },
        {
          inscripcion_id: 6,
          fecha: '2026-05-10',
          estado: 'presente',
          corte_id: null,
          alerta_manual_asistencia: false,
        },
      ]),
    );
  });

  it('bloquea el cambio de fecha mientras hay cambios pendientes', async () => {
    vi.spyOn(api.materias, 'estudiantes').mockResolvedValue(NOMINA);
    vi.spyOn(api.asistencias, 'listar').mockResolvedValue([]);
    const usuario = userEvent.setup();
    renderizarMateria('/profesor/materias/1?tab=asistencia&fecha=2026-05-10');

    expect(await screen.findByText('Luis Gómez')).toBeInTheDocument();
    const fecha = screen.getByLabelText('Fecha');
    expect(fecha).toBeEnabled();

    const grupoAna = screen.getByRole('group', { name: 'Asistencia de Ana Pérez' });
    await usuario.click(within(grupoAna).getByRole('radio', { name: 'Ausente' }));

    expect(screen.getByText('1 cambio sin guardar')).toBeInTheDocument();
    expect(fecha).toBeDisabled();
    expect(
      screen.getByText('Guarda o descarta los cambios antes de cambiar de fecha.'),
    ).toBeInTheDocument();

    await usuario.click(screen.getByRole('button', { name: 'Descartar' }));
    expect(fecha).toBeEnabled();
    expect(within(grupoAna).getByRole('radio', { name: 'Presente' })).toBeChecked();
  });
});
