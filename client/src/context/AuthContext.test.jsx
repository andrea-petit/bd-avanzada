import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from './AuthContext.jsx';
import { ApiError, api, guardarToken, obtenerToken } from '../services/api.js';

function Consumidor() {
  const { usuario, cargando, login, logout } = useAuth();
  return (
    <div>
      <span data-testid="cargando">{String(cargando)}</span>
      <span data-testid="usuario">
        {usuario ? `${usuario.nombre} (${usuario.rol})` : 'sin sesión'}
      </span>
      <button onClick={() => login({ identificador: '2000000001', password: 'Demo1234!' })}>
        Entrar
      </button>
      <button onClick={logout}>Salir</button>
    </div>
  );
}

function renderizar() {
  return render(
    <AuthProvider>
      <Consumidor />
    </AuthProvider>,
  );
}

function respuestaJson(cuerpo, status = 200) {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('AuthContext', () => {
  it('con token llama a me al montar y conserva la sesión', async () => {
    guardarToken('token-valido');
    const me = vi
      .spyOn(api.auth, 'me')
      .mockResolvedValue({ id: 2, nombre: 'Ana Torres', rol: 'profesor' });
    renderizar();
    expect(screen.getByTestId('cargando')).toHaveTextContent('true');
    await waitFor(() => expect(screen.getByTestId('cargando')).toHaveTextContent('false'));
    expect(me).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('usuario')).toHaveTextContent('Ana Torres (profesor)');
    expect(obtenerToken()).toBe('token-valido');
  });

  it('con token inválido limpia el almacenamiento y la sesión', async () => {
    guardarToken('token-invalido');
    vi.spyOn(api.auth, 'me').mockRejectedValue(
      new ApiError({ status: 401, code: 'TOKEN_INVALIDO' }),
    );
    renderizar();
    await waitFor(() => expect(screen.getByTestId('cargando')).toHaveTextContent('false'));
    expect(obtenerToken()).toBeNull();
    expect(screen.getByTestId('usuario')).toHaveTextContent('sin sesión');
  });

  it('sin token no llama a me', async () => {
    const me = vi.spyOn(api.auth, 'me');
    renderizar();
    await waitFor(() => expect(screen.getByTestId('cargando')).toHaveTextContent('false'));
    expect(me).not.toHaveBeenCalled();
    expect(screen.getByTestId('usuario')).toHaveTextContent('sin sesión');
  });

  it('login guarda el token y el usuario', async () => {
    vi.spyOn(api.auth, 'login').mockResolvedValue({
      token: 'token-nuevo',
      usuario: { id: 2, nombre: 'Ana Torres', rol: 'profesor' },
    });
    const usuario = userEvent.setup();
    renderizar();
    await waitFor(() => expect(screen.getByTestId('cargando')).toHaveTextContent('false'));
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('Ana Torres (profesor)')).toBeInTheDocument();
    expect(obtenerToken()).toBe('token-nuevo');
    expect(api.auth.login).toHaveBeenCalledWith({
      identificador: '2000000001',
      password: 'Demo1234!',
    });
  });

  it('un 401 autenticado dispara logout y limpia la sesión', async () => {
    guardarToken('token-valido');
    vi.spyOn(api.auth, 'me').mockResolvedValue({
      id: 2,
      nombre: 'Ana Torres',
      rol: 'profesor',
    });
    renderizar();
    await waitFor(() => expect(screen.getByTestId('usuario')).toHaveTextContent('Ana Torres'));

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        respuestaJson(
          { ok: false, error: { code: 'NO_AUTENTICADO', message: 'x' } },
          401,
        ),
      ),
    );
    await act(async () => {
      await api.materias.listar().catch(() => {});
    });

    expect(obtenerToken()).toBeNull();
    expect(screen.getByTestId('usuario')).toHaveTextContent('sin sesión');
  });

  it('logout limpia el token y el usuario', async () => {
    guardarToken('token-valido');
    vi.spyOn(api.auth, 'me').mockResolvedValue({
      id: 2,
      nombre: 'Ana Torres',
      rol: 'profesor',
    });
    const usuario = userEvent.setup();
    renderizar();
    await waitFor(() => expect(screen.getByTestId('usuario')).toHaveTextContent('Ana Torres'));
    await usuario.click(screen.getByRole('button', { name: 'Salir' }));
    expect(obtenerToken()).toBeNull();
    expect(screen.getByTestId('usuario')).toHaveTextContent('sin sesión');
  });
});
