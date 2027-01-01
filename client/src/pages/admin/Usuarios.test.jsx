import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../context/ToastContext.jsx';
import { ApiError, api } from '../../services/api.js';
import { MENSAJES_ERROR } from '../../services/codigosError.js';
import { Usuarios } from './Usuarios.jsx';

const PROFESOR = {
  id: 2,
  cedula: '2000000001',
  nombre: 'Ana Torres',
  correo: 'ana@example.com',
  rol: 'profesor',
  estado: 'activo',
};

const ESTUDIANTE = {
  id: 3,
  cedula: '3000000001',
  nombre: 'Luis Estudiante',
  correo: 'luis.estudiante@example.com',
  rol: 'estudiante',
  estado: 'activo',
};

function SondaUrl() {
  const ubicacion = useLocation();
  return <output data-testid="url">{`${ubicacion.pathname}${ubicacion.search}`}</output>;
}

function renderizar(rutaInicial = '/admin/usuarios') {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={[rutaInicial]}>
        <Routes>
          <Route
            path="/admin/usuarios"
            element={
              <>
                <Usuarios />
                <SondaUrl />
              </>
            }
          />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );
}

function dialogoActual() {
  return document.querySelector('dialog');
}

async function completarFormulario(usuario, datos) {
  const dialogo = dialogoActual();
  await usuario.type(within(dialogo).getByLabelText('Cédula'), datos.cedula);
  await usuario.type(within(dialogo).getByLabelText('Nombre'), datos.nombre);
  await usuario.type(within(dialogo).getByLabelText('Correo'), datos.correo);
  await usuario.type(within(dialogo).getByLabelText('Contraseña'), datos.password);
}

describe('Usuarios (admin)', () => {
  beforeEach(() => {
    vi.spyOn(api.usuarios, 'listar').mockResolvedValue([PROFESOR]);
  });

  it('lee los filtros de la URL y los actualiza al cambiarlos', async () => {
    const listar = api.usuarios.listar;
    const usuario = userEvent.setup();
    renderizar('/admin/usuarios?rol=profesor');

    expect(await screen.findByText('Ana Torres')).toBeInTheDocument();
    expect(listar).toHaveBeenCalledWith({ rol: 'profesor' }, expect.anything());
    expect(screen.getAllByLabelText('Rol')[0]).toHaveValue('profesor');

    await usuario.selectOptions(screen.getAllByLabelText('Estado')[0], 'pendiente');
    await waitFor(() =>
      expect(listar).toHaveBeenCalledWith(
        { rol: 'profesor', estado: 'pendiente' },
        expect.anything(),
      ),
    );
    expect(screen.getByTestId('url')).toHaveTextContent(
      '/admin/usuarios?rol=profesor&estado=pendiente',
    );
  });

  it('valida y crea un usuario desde el modal', async () => {
    const crear = vi.spyOn(api.usuarios, 'crear').mockResolvedValue({ id: 3 });
    const usuario = userEvent.setup();
    renderizar();
    await screen.findByText('Ana Torres');

    await usuario.click(screen.getByRole('button', { name: 'Crear usuario' }));
    const dialogo = dialogoActual();
    expect(dialogo).toHaveAttribute('open');

    await usuario.click(within(dialogo).getByRole('button', { name: 'Crear usuario' }));
    expect(await within(dialogo).findByText('La cédula es obligatoria.')).toBeInTheDocument();
    expect(within(dialogo).getByText('Escribe una contraseña.')).toBeInTheDocument();
    expect(crear).not.toHaveBeenCalled();

    await completarFormulario(usuario, {
      cedula: '2000000002',
      nombre: 'Luis Mora',
      correo: 'Luis@Example.com',
      password: 'Secreta1',
    });
    await usuario.click(within(dialogo).getByRole('button', { name: 'Crear usuario' }));

    await waitFor(() =>
      expect(crear).toHaveBeenCalledWith({
        cedula: '2000000002',
        nombre: 'Luis Mora',
        correo: 'luis@example.com',
        password: 'Secreta1',
        rol: 'profesor',
        estado: 'activo',
      }),
    );
    expect(
      await screen.findByText('Usuario creado. Ya puede iniciar sesión con su cédula o correo.'),
    ).toBeInTheDocument();
    expect(dialogo).not.toHaveAttribute('open');
  });

  it('edita un usuario enviando solo los campos cambiados', async () => {
    const actualizar = vi.spyOn(api.usuarios, 'actualizar').mockResolvedValue(PROFESOR);
    const usuario = userEvent.setup();
    renderizar();
    await screen.findByText('Ana Torres');

    await usuario.click(screen.getByRole('button', { name: 'Editar a Ana Torres' }));
    const dialogo = dialogoActual();
    expect(within(dialogo).getByText('Editar usuario')).toBeInTheDocument();
    expect(within(dialogo).getByLabelText('Cédula')).toHaveValue('2000000001');
    expect(within(dialogo).getByLabelText('Correo')).toHaveValue('ana@example.com');

    const nombre = within(dialogo).getByLabelText('Nombre');
    await usuario.clear(nombre);
    await usuario.type(nombre, 'Ana Torres Vega');
    await usuario.click(within(dialogo).getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() =>
      expect(actualizar).toHaveBeenCalledWith(2, { nombre: 'Ana Torres Vega' }),
    );
    expect(await screen.findByText('Usuario actualizado.')).toBeInTheDocument();
  });

  it('edita un estudiante sin cambiar su rol', async () => {
    api.usuarios.listar.mockResolvedValue([PROFESOR, ESTUDIANTE]);
    const actualizar = vi.spyOn(api.usuarios, 'actualizar').mockResolvedValue(ESTUDIANTE);
    const usuario = userEvent.setup();
    renderizar();
    await screen.findByText('Luis Estudiante');

    await usuario.click(screen.getByRole('button', { name: 'Editar a Luis Estudiante' }));
    const dialogo = dialogoActual();
    const rol = within(dialogo).getByLabelText('Rol');
    expect(rol).toHaveValue('estudiante');
    expect(rol).toBeDisabled();

    const nombre = within(dialogo).getByLabelText('Nombre');
    await usuario.clear(nombre);
    await usuario.type(nombre, 'Luis Estudiante Actualizado');
    await usuario.click(within(dialogo).getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() =>
      expect(actualizar).toHaveBeenCalledWith(3, {
        nombre: 'Luis Estudiante Actualizado',
      }),
    );
    expect(actualizar.mock.calls[0][1]).not.toHaveProperty('rol');
  });

  it('muestra los errores CEDULA_DUPLICADA y CORREO_EN_USO sin mostrar el código', async () => {
    const crear = vi
      .spyOn(api.usuarios, 'crear')
      .mockRejectedValueOnce(new ApiError({ status: 409, code: 'CEDULA_DUPLICADA' }))
      .mockRejectedValueOnce(new ApiError({ status: 409, code: 'CORREO_EN_USO' }));
    const usuario = userEvent.setup();
    renderizar();
    await screen.findByText('Ana Torres');

    await usuario.click(screen.getByRole('button', { name: 'Crear usuario' }));
    const dialogo = dialogoActual();
    await completarFormulario(usuario, {
      cedula: '2000000001',
      nombre: 'Otra Persona',
      correo: 'otra@example.com',
      password: 'Secreta1',
    });

    await usuario.click(within(dialogo).getByRole('button', { name: 'Crear usuario' }));
    expect(await within(dialogo).findByText(MENSAJES_ERROR.CEDULA_DUPLICADA)).toBeInTheDocument();
    expect(within(dialogo).queryByText('CEDULA_DUPLICADA')).not.toBeInTheDocument();
    expect(dialogo).toHaveAttribute('open');

    await usuario.click(within(dialogo).getByRole('button', { name: 'Crear usuario' }));
    expect(await within(dialogo).findByText(MENSAJES_ERROR.CORREO_EN_USO)).toBeInTheDocument();
    expect(within(dialogo).queryByText('CORREO_EN_USO')).not.toBeInTheDocument();
    expect(crear).toHaveBeenCalledTimes(2);
  });

  it('muestra el estado vacío con filtros y permite limpiarlos', async () => {
    api.usuarios.listar.mockResolvedValue([]);
    const usuario = userEvent.setup();
    renderizar('/admin/usuarios?rol=admin');

    expect(
      await screen.findByText('No hay usuarios con estos filtros.'),
    ).toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    expect(await screen.findByText('Aún no hay usuarios')).toBeInTheDocument();
    expect(screen.getByTestId('url')).toHaveTextContent('/admin/usuarios');
  });
});
