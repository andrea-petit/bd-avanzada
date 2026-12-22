import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useParams } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { renderConRutas } from '../../test/render.jsx';
import { ApiError, api } from '../../services/api.js';
import { MENSAJES_ERROR } from '../../services/codigosError.js';
import { SolicitarTutoria } from './SolicitarTutoria.jsx';

function SondaChat() {
  const { id } = useParams();
  return <p>Chat {id}</p>;
}

function renderizar() {
  return renderConRutas(<SolicitarTutoria />, {
    ruta: '/estudiante/solicitar',
    rutaInicial: '/estudiante/solicitar',
    rutas: [
      { path: '/estudiante/tutorias', element: <p>Sonda mis tutorías</p> },
      { path: '/estudiante/tutorias/:id', element: <SondaChat /> },
      { path: '/estudiante/materias', element: <p>Sonda mis materias</p> },
    ],
  });
}

const PROGRAMA = {
  cortes: [
    {
      numero_corte: 1,
      nombre_corte: 'Primer corte',
      temas: [
        { id: 11, titulo: 'Límites', orden: 1 },
        { id: 12, titulo: 'Derivadas', orden: 2 },
      ],
    },
  ],
};

describe('SolicitarTutoria', () => {
  it('preselecciona la materia única, carga los temas, valida y navega al chat al crear', async () => {
    vi.spyOn(api.materias, 'listar').mockResolvedValue([
      { id: 1, codigo: 'DEMO101', nombre: 'Cálculo I' },
    ]);
    const programacion = vi.spyOn(api.programacion, 'obtener').mockResolvedValue(PROGRAMA);
    const solicitar = vi.spyOn(api.tutorias, 'solicitar').mockResolvedValue({ id: 7 });
    const usuario = userEvent.setup();
    renderizar();

    expect(await screen.findByRole('checkbox', { name: 'Límites' })).toBeInTheDocument();
    expect(screen.getByLabelText('Materia')).toHaveValue('1');
    expect(programacion).toHaveBeenCalledWith('1', expect.anything());

    await usuario.click(screen.getByRole('button', { name: 'Solicitar tutoría' }));
    expect(await screen.findByText('Selecciona al menos un tema.')).toBeInTheDocument();
    expect(solicitar).not.toHaveBeenCalled();

    await usuario.click(screen.getByRole('checkbox', { name: 'Límites' }));
    await usuario.type(screen.getByLabelText('Motivo (opcional)'), '  Quiero repasar límites.  ');
    await usuario.click(screen.getByRole('button', { name: 'Solicitar tutoría' }));

    expect(await screen.findByText('Chat 7')).toBeInTheDocument();
    expect(solicitar).toHaveBeenCalledWith({
      materia_id: 1,
      tema_ids: [11],
      motivo: 'Quiero repasar límites.',
    });
  });

  it('con varias materias exige elegir una y carga los temas al seleccionarla', async () => {
    vi.spyOn(api.materias, 'listar').mockResolvedValue([
      { id: 1, codigo: 'DEMO101', nombre: 'Cálculo I' },
      { id: 2, codigo: 'FIS101', nombre: 'Física I' },
    ]);
    vi.spyOn(api.programacion, 'obtener').mockResolvedValue({
      cortes: [
        {
          numero_corte: 1,
          nombre_corte: 'Primer corte',
          temas: [{ id: 21, titulo: 'Vectores', orden: 1 }],
        },
      ],
    });
    const usuario = userEvent.setup();
    renderizar();

    expect(await screen.findByRole('option', { name: 'Física I (FIS101)' })).toBeInTheDocument();
    expect(screen.getByLabelText('Materia')).toHaveValue('');
    await usuario.click(screen.getByRole('button', { name: 'Solicitar tutoría' }));
    expect(await screen.findByText('Elige una materia.')).toBeInTheDocument();
    expect(api.programacion.obtener).not.toHaveBeenCalled();

    await usuario.selectOptions(screen.getByLabelText('Materia'), '2');
    expect(await screen.findByRole('checkbox', { name: 'Vectores' })).toBeInTheDocument();
  });

  it('con SOLICITUD_ACTIVA explica el caso y ofrece ir a Mis tutorías', async () => {
    vi.spyOn(api.materias, 'listar').mockResolvedValue([
      { id: 1, codigo: 'DEMO101', nombre: 'Cálculo I' },
    ]);
    vi.spyOn(api.programacion, 'obtener').mockResolvedValue(PROGRAMA);
    vi.spyOn(api.tutorias, 'solicitar').mockRejectedValue(
      new ApiError({ status: 409, code: 'SOLICITUD_ACTIVA' }),
    );
    const usuario = userEvent.setup();
    renderizar();

    await usuario.click(await screen.findByRole('checkbox', { name: 'Límites' }));
    await usuario.click(screen.getByRole('button', { name: 'Solicitar tutoría' }));

    expect(await screen.findByText('Ya tienes una solicitud activa')).toBeInTheDocument();
    expect(screen.getByText(MENSAJES_ERROR.SOLICITUD_ACTIVA)).toBeInTheDocument();
    expect(screen.queryByText('SOLICITUD_ACTIVA')).not.toBeInTheDocument();

    await usuario.click(screen.getByRole('button', { name: 'Ir a mis tutorías' }));
    expect(await screen.findByText('Sonda mis tutorías')).toBeInTheDocument();
  });

  it('sin materias inscritas muestra el estado vacío con salida a Mis materias', async () => {
    vi.spyOn(api.materias, 'listar').mockResolvedValue([]);
    const usuario = userEvent.setup();
    renderizar();

    expect(await screen.findByText('Aún no tienes materias inscritas')).toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: 'Volver a mis materias' }));
    expect(await screen.findByText('Sonda mis materias')).toBeInTheDocument();
  });

  it('muestra los errores de validación devueltos por el servidor', async () => {
    vi.spyOn(api.materias, 'listar').mockResolvedValue([
      { id: 1, codigo: 'DEMO101', nombre: 'Cálculo I' },
    ]);
    vi.spyOn(api.programacion, 'obtener').mockResolvedValue(PROGRAMA);
    vi.spyOn(api.tutorias, 'solicitar').mockRejectedValue(
      new ApiError({
        status: 400,
        code: 'VALIDACION',
        details: [{ path: 'motivo', message: 'El motivo no es válido.' }],
      }),
    );
    const usuario = userEvent.setup();
    renderizar();

    await usuario.click(await screen.findByRole('checkbox', { name: 'Límites' }));
    await usuario.click(screen.getByRole('button', { name: 'Solicitar tutoría' }));
    expect(await screen.findByText('No pudimos crear tu solicitud.')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByText('El motivo no es válido.')).toBeInTheDocument(),
    );
  });
});
