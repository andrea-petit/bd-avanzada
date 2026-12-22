import axe from 'axe-core';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from './context/ToastContext.jsx';
import { Login } from './pages/auth/Login.jsx';
import { BandejaTutorias } from './pages/profesor/BandejaTutorias.jsx';
import { Materia } from './pages/profesor/Materia.jsx';
import { ChatTutoria } from './pages/estudiante/ChatTutoria.jsx';
import { Modal } from './components/ui/Modal.jsx';
import { Input } from './components/ui/Input.jsx';
import { api } from './services/api.js';

vi.mock('./context/AuthContext.jsx', () => ({
  useAuth: () => ({
    usuario: { id: 1, nombre: 'Admin', rol: 'admin' },
    cargando: false,
    login: async () => ({}),
    logout: () => {},
  }),
}));

export async function sinViolaciones(container) {
  const resultado = await axe.run(container, {
    rules: { 'color-contrast': { enabled: false } },
  });
  expect(resultado.violations).toEqual([]);
}

function renderEnMain(ui, { ruta = '/', rutaInicial = '/', rutas = [] } = {}) {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={[rutaInicial]}>
        <main>
          <Routes>
            <Route path={ruta} element={ui} />
            {rutas.map((extra) => (
              <Route key={extra.path} path={extra.path} element={extra.element} />
            ))}
          </Routes>
        </main>
      </MemoryRouter>
    </ToastProvider>,
  );
}

describe('accesibilidad (axe)', () => {
  it('Login no tiene violaciones', async () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<Login />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Inicia sesión' })).toBeInTheDocument();
    await sinViolaciones(container);
  });

  it('Bandeja de tutorías no tiene violaciones', async () => {
    vi.spyOn(api.materias, 'listar').mockResolvedValue([
      { id: 1, codigo: 'DEMO101', nombre: 'Cálculo I' },
    ]);
    vi.spyOn(api.tutorias, 'listar').mockResolvedValue([
      {
        id: 10,
        estado: 'sugerida',
        origen: 'automatica_sugerida',
        motivo: 'Bajo rendimiento en el primer corte.',
        materia_id: 1,
        materia_nombre: 'Cálculo I',
        materia_codigo: 'DEMO101',
        estudiante_nombre: 'Ana Pérez',
        estudiante_cedula: '3000000001',
        numero_corte: 1,
        nombre_corte: 'Primer corte',
        fecha_limite: '2026-05-17',
        created_at: '2026-05-10T12:00:00Z',
      },
    ]);
    const { container } = renderEnMain(<BandejaTutorias />, {
      ruta: '/profesor/tutorias',
      rutaInicial: '/profesor/tutorias',
    });
    expect(await screen.findByText('Ana Pérez')).toBeInTheDocument();
    await sinViolaciones(container);
  });

  it('Chat de tutoría no tiene violaciones', async () => {
    vi.spyOn(api.tutorias, 'obtener').mockResolvedValue({
      id: 7,
      estado: 'en_progreso',
      materia_nombre: 'Cálculo I',
      materia_codigo: 'DEMO101',
      numero_corte: 1,
      nombre_corte: 'Primer corte',
      fecha_limite: '2026-05-17',
      mensajes: [
        {
          id: 1,
          emisor: 'estudiante',
          contenido: '¿Qué es una derivada?',
          created_at: '2026-05-10T12:00:00Z',
        },
        {
          id: 2,
          emisor: 'ia',
          contenido: 'Mide el cambio instantáneo.',
          created_at: '2026-05-10T12:00:05Z',
        },
      ],
    });
    const { container } = renderEnMain(<ChatTutoria />, {
      ruta: '/estudiante/tutorias/:id',
      rutaInicial: '/estudiante/tutorias/7',
      rutas: [{ path: '/estudiante/tutorias', element: <p>Mis tutorías</p> }],
    });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Tutoría de Cálculo I' }),
    ).toBeInTheDocument();
    await sinViolaciones(container);
  });

  it('Modal abierto no tiene violaciones', async () => {
    const { container } = renderEnMain(
      <>
        <h1>Materias</h1>
        <Modal
          abierto
          titulo="Editar materia"
          descripcion="Ajusta los datos de la materia."
          onCerrar={() => {}}
        >
          <Input label="Nombre" defaultValue="Cálculo I" />
        </Modal>
      </>,
    );
    expect(document.querySelector('dialog')).toHaveAttribute('open');
    await sinViolaciones(container);
  });

  it('página con BarraGuardado no tiene violaciones', async () => {
    vi.spyOn(api.materias, 'obtener').mockResolvedValue({
      id: 1,
      codigo: 'DEMO101',
      nombre: 'Cálculo I',
      periodo: '2026-1',
      profesor_id: 2,
      escala_maxima: 20,
      nota_aprobatoria: 10,
      porcentaje_min_asistencia: 75,
      max_ausencias: 4,
    });
    vi.spyOn(api.programacion, 'obtener').mockResolvedValue({
      cortes: [
        {
          id: 10,
          numero_corte: 1,
          nombre_corte: 'Primer corte',
          ponderacion_corte: 25,
          temas: [],
          evaluaciones: [{ id: 200, titulo: 'Parcial', ponderacion: 100, nota_maxima: 20 }],
        },
      ],
    });
    vi.spyOn(api.notas, 'obtener').mockResolvedValue({
      materia: {
        id: 1,
        codigo: 'DEMO101',
        nombre: 'Cálculo I',
        escala_maxima: 20,
        nota_aprobatoria: 10,
      },
      corte: { id: 10, numero_corte: 1, nombre_corte: 'Primer corte', ponderacion_corte: 25 },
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
    });
    const usuario = userEvent.setup();
    const { container } = renderEnMain(<Materia />, {
      ruta: '/profesor/materias/:id',
      rutaInicial: '/profesor/materias/1?tab=notas',
    });
    const celda = await screen.findByRole('textbox', { name: 'Parcial de Ana Pérez' });
    await usuario.type(celda, '15');
    expect(screen.getByRole('region', { name: 'Cambios sin guardar' })).toBeInTheDocument();
    await sinViolaciones(container);
  });
});
