import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RequireAuth } from './RequireAuth.jsx';
import { useAuth } from '../context/AuthContext.jsx';

vi.mock('../context/AuthContext.jsx', () => ({
  useAuth: vi.fn(),
}));

function SondaLogin() {
  const ubicacion = useLocation();
  return (
    <p data-testid="login">
      {ubicacion.pathname}|{ubicacion.state?.desde ?? ''}
    </p>
  );
}

function renderizar({ rutaInicial = '/profesor/materias', rol = 'profesor' } = {}) {
  return render(
    <MemoryRouter initialEntries={[rutaInicial]}>
      <Routes>
        <Route element={<RequireAuth rol={rol} />}>
          <Route path="/profesor/materias" element={<p>Contenido protegido</p>} />
        </Route>
        <Route path="/login" element={<SondaLogin />} />
        <Route path="/estudiante/materias" element={<p>Inicio estudiante</p>} />
        <Route path="/admin/materias" element={<p>Inicio admin</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('RequireAuth', () => {
  beforeEach(() => {
    useAuth.mockReset();
  });

  it('muestra el spinner mientras carga la sesión', () => {
    useAuth.mockReturnValue({ usuario: null, cargando: true });
    renderizar();
    expect(screen.getByText('Cargando tu sesión')).toBeInTheDocument();
    expect(screen.queryByText('Contenido protegido')).not.toBeInTheDocument();
  });

  it('sin sesión redirige a /login con state.desde', () => {
    useAuth.mockReturnValue({ usuario: null, cargando: false });
    renderizar({ rutaInicial: '/profesor/materias?tab=notas' });
    expect(screen.getByTestId('login')).toHaveTextContent(
      '/login|/profesor/materias?tab=notas',
    );
  });

  it('con rol incorrecto redirige al inicio de su rol', () => {
    useAuth.mockReturnValue({ usuario: { id: 1, rol: 'estudiante' }, cargando: false });
    renderizar({ rutaInicial: '/profesor/materias', rol: 'profesor' });
    expect(screen.getByText('Inicio estudiante')).toBeInTheDocument();
    expect(screen.queryByText('Contenido protegido')).not.toBeInTheDocument();
  });

  it('con rol correcto renderiza el Outlet', () => {
    useAuth.mockReturnValue({ usuario: { id: 2, rol: 'profesor' }, cargando: false });
    renderizar({ rutaInicial: '/profesor/materias', rol: 'profesor' });
    expect(screen.getByText('Contenido protegido')).toBeInTheDocument();
  });
});
