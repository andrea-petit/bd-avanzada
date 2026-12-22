import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Login } from './Login.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { ApiError } from '../../services/api.js';
import { MENSAJES_ERROR } from '../../services/codigosError.js';

vi.mock('../../context/AuthContext.jsx', () => ({
  useAuth: vi.fn(),
}));

function SondaRuta() {
  const ubicacion = useLocation();
  return <p data-testid="ruta">{`${ubicacion.pathname}${ubicacion.search}`}</p>;
}

function renderizar({ state, login = vi.fn() } = {}) {
  useAuth.mockReturnValue({ login });
  render(
    <MemoryRouter initialEntries={[{ pathname: '/login', state }]}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="*" element={<SondaRuta />} />
      </Routes>
    </MemoryRouter>,
  );
  return { login };
}

async function completar(identificador = '2000000001', password = 'Demo1234!') {
  const usuario = userEvent.setup();
  await usuario.type(screen.getByLabelText('Cédula o correo'), identificador);
  await usuario.type(screen.getByLabelText('Contraseña'), password);
  await usuario.click(screen.getByRole('button', { name: 'Iniciar sesión' }));
}

describe('Login', () => {
  beforeEach(() => {
    useAuth.mockReset();
  });

  it('valida los campos vacíos sin llamar a login', async () => {
    const { login } = renderizar();
    const usuario = userEvent.setup();
    await usuario.click(screen.getByRole('button', { name: 'Iniciar sesión' }));
    expect(login).not.toHaveBeenCalled();
    expect(screen.getByText('Escribe tu cédula o correo.')).toBeInTheDocument();
    expect(screen.getByText('Escribe tu contraseña.')).toBeInTheDocument();
  });

  it('muestra el mensaje mapeado de CREDENCIALES_INVALIDAS', async () => {
    const login = vi
      .fn()
      .mockRejectedValue(new ApiError({ status: 401, code: 'CREDENCIALES_INVALIDAS' }));
    renderizar({ login });
    await completar('2000000001', 'incorrecta');
    expect(await screen.findByText(MENSAJES_ERROR.CREDENCIALES_INVALIDAS)).toBeInTheDocument();
    expect(screen.queryByText('CREDENCIALES_INVALIDAS')).not.toBeInTheDocument();
    expect(login).toHaveBeenCalledWith({
      identificador: '2000000001',
      password: 'incorrecta',
    });
  });

  it('navega a un destino interno de state.desde', async () => {
    const login = vi.fn().mockResolvedValue({ rol: 'profesor' });
    renderizar({ login, state: { desde: '/profesor/materias/5?tab=notas' } });
    await completar();
    expect(await screen.findByTestId('ruta')).toHaveTextContent(
      '/profesor/materias/5?tab=notas',
    );
  });

  it('rechaza destinos externos que empiezan con doble barra', async () => {
    const login = vi.fn().mockResolvedValue({ rol: 'profesor' });
    renderizar({ login, state: { desde: '//externo.example/profesor' } });
    await completar();
    expect(await screen.findByTestId('ruta')).toHaveTextContent('/profesor/materias');
  });

  it('sin state.desde navega al inicio del rol', async () => {
    const login = vi.fn().mockResolvedValue({ rol: 'estudiante' });
    renderizar({ login });
    await completar('3000000001');
    expect(await screen.findByTestId('ruta')).toHaveTextContent('/estudiante/materias');
  });

  it('muestra el aviso de sesión expirada', () => {
    renderizar({ state: { motivo: 'sesion-expirada' } });
    expect(screen.getByText('Tu sesión expiró.')).toBeInTheDocument();
    expect(screen.getByText('Inicia sesión de nuevo para continuar.')).toBeInTheDocument();
  });

  it('muestra el aviso de cuenta activada', () => {
    renderizar({ state: { motivo: 'cuenta-activada' } });
    expect(screen.getByText('Cuenta activa.')).toBeInTheDocument();
  });

  it('permite mostrar y ocultar la contraseña', async () => {
    renderizar();
    const usuario = userEvent.setup();
    const campo = screen.getByLabelText('Contraseña');
    expect(campo).toHaveAttribute('type', 'password');
    await usuario.click(screen.getByRole('button', { name: 'Mostrar contraseña' }));
    expect(campo).toHaveAttribute('type', 'text');
    await usuario.click(screen.getByRole('button', { name: 'Ocultar contraseña' }));
    expect(campo).toHaveAttribute('type', 'password');
  });
});
