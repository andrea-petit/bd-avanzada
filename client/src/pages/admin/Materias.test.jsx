import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderConRutas } from '../../test/render.jsx';
import { ApiError, api } from '../../services/api.js';
import { MENSAJES_ERROR } from '../../services/codigosError.js';
import { Materias } from './Materias.jsx';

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

const PROFESOR = {
  id: 2,
  cedula: '2000000001',
  nombre: 'Ana Torres',
  correo: 'ana@example.com',
  rol: 'profesor',
  estado: 'activo',
};

function renderizar() {
  return renderConRutas(<Materias />, {
    ruta: '/admin/materias',
    rutaInicial: '/admin/materias',
    rutas: [
      { path: '/admin/materias/:id/programacion', element: <p>Sonda programación</p> },
      { path: '/admin/usuarios', element: <p>Sonda usuarios</p> },
    ],
  });
}

function dialogoActual() {
  return [...document.querySelectorAll('dialog')].find((dialogo) =>
    dialogo.hasAttribute('open'),
  );
}

describe('Materias (admin)', () => {
  beforeEach(() => {
    vi.spyOn(api.materias, 'listar').mockResolvedValue([MATERIA]);
    vi.spyOn(api.usuarios, 'listar').mockResolvedValue([PROFESOR]);
  });

  it('crea una materia con el docente preseleccionado si solo hay uno', async () => {
    const crear = vi.spyOn(api.materias, 'crear').mockResolvedValue({ id: 2 });
    const usuario = userEvent.setup();
    renderizar();

    expect(await screen.findByText('Cálculo I')).toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: 'Crear materia' }));
    const dialogo = dialogoActual();
    expect(dialogo).toHaveAttribute('open');
    expect(within(dialogo).getByLabelText('Docente')).toHaveValue('2');

    await usuario.type(within(dialogo).getByLabelText('Código'), 'MAT101');
    await usuario.type(within(dialogo).getByLabelText('Nombre'), 'Álgebra lineal');
    await usuario.type(within(dialogo).getByLabelText('Periodo'), '2026-2');
    await usuario.click(within(dialogo).getByRole('button', { name: 'Crear materia' }));

    await waitFor(() =>
      expect(crear).toHaveBeenCalledWith({
        codigo: 'MAT101',
        nombre: 'Álgebra lineal',
        periodo: '2026-2',
        profesor_id: 2,
        escala_maxima: 20,
        nota_aprobatoria: 10,
        porcentaje_min_asistencia: 75,
        max_ausencias: 4,
      }),
    );
    expect(
      await screen.findByText('Materia creada. Ya puedes configurar su programación.'),
    ).toBeInTheDocument();
    expect(dialogo).not.toHaveAttribute('open');
  });

  it('valida los campos obligatorios antes de crear', async () => {
    const crear = vi.spyOn(api.materias, 'crear');
    const usuario = userEvent.setup();
    renderizar();
    await screen.findByText('Cálculo I');

    await usuario.click(screen.getByRole('button', { name: 'Crear materia' }));
    const dialogo = dialogoActual();
    await usuario.click(within(dialogo).getByRole('button', { name: 'Crear materia' }));

    expect(await within(dialogo).findByText('El código es obligatorio.')).toBeInTheDocument();
    expect(within(dialogo).getByText('El nombre es obligatorio.')).toBeInTheDocument();
    expect(within(dialogo).getByText('El periodo es obligatorio.')).toBeInTheDocument();
    expect(crear).not.toHaveBeenCalled();
  });

  it('edita una materia enviando solo los campos cambiados', async () => {
    const actualizar = vi.spyOn(api.materias, 'actualizar').mockResolvedValue(MATERIA);
    const usuario = userEvent.setup();
    renderizar();
    await screen.findByText('Cálculo I');

    await usuario.click(screen.getByRole('button', { name: 'Editar Cálculo I' }));
    const dialogo = dialogoActual();
    expect(within(dialogo).getByText('Editar materia')).toBeInTheDocument();
    const nombre = within(dialogo).getByLabelText('Nombre');
    expect(nombre).toHaveValue('Cálculo I');
    await usuario.clear(nombre);
    await usuario.type(nombre, 'Cálculo II');
    await usuario.click(within(dialogo).getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() =>
      expect(actualizar).toHaveBeenCalledWith(1, { nombre: 'Cálculo II' }),
    );
    expect(await screen.findByText('Materia actualizada.')).toBeInTheDocument();
  });

  it('confirma la eliminación con ConfirmDialog y elimina la materia', async () => {
    const eliminar = vi.spyOn(api.materias, 'eliminar').mockResolvedValue({});
    const usuario = userEvent.setup();
    renderizar();
    await screen.findByText('Cálculo I');

    await usuario.click(screen.getByRole('button', { name: 'Eliminar Cálculo I' }));
    const dialogo = dialogoActual();
    expect(dialogo).toHaveAttribute('open');
    expect(within(dialogo).getByText('¿Eliminar Cálculo I?')).toBeInTheDocument();
    expect(within(dialogo).getByRole('button', { name: 'Cancelar' })).toHaveFocus();

    await usuario.click(within(dialogo).getByRole('button', { name: 'Eliminar materia' }));
    await waitFor(() => expect(eliminar).toHaveBeenCalledWith(1));
    expect(await screen.findByText('Materia eliminada.')).toBeInTheDocument();
    expect(dialogo).not.toHaveAttribute('open');
  });

  it('si la eliminación falla muestra el error y mantiene abierto el diálogo', async () => {
    vi.spyOn(api.materias, 'eliminar').mockRejectedValue(
      new ApiError({ status: 409, code: 'REFERENCIA_INVALIDA' }),
    );
    const usuario = userEvent.setup();
    renderizar();
    await screen.findByText('Cálculo I');

    await usuario.click(screen.getByRole('button', { name: 'Eliminar Cálculo I' }));
    const dialogo = dialogoActual();
    await usuario.click(within(dialogo).getByRole('button', { name: 'Eliminar materia' }));

    expect(
      await within(dialogo).findByText('No pudimos eliminar la materia.'),
    ).toBeInTheDocument();
    expect(within(dialogo).getByText(MENSAJES_ERROR.REFERENCIA_INVALIDA)).toBeInTheDocument();
    expect(dialogo).toHaveAttribute('open');
  });

  it('sin profesores avisa y deshabilita la creación de materias', async () => {
    api.usuarios.listar.mockResolvedValue([]);
    const usuario = userEvent.setup();
    renderizar();

    expect(
      await screen.findByText('Primero crea un profesor para poder asignarle una materia.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Crear materia' })).toBeDisabled();
    await usuario.click(screen.getByRole('button', { name: 'Ir a Usuarios' }));
    expect(await screen.findByText('Sonda usuarios')).toBeInTheDocument();
  });
});
