import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { MessageSquarePlus, Plus } from 'lucide-react';
import { TarjetaTutoria } from '../../components/dominio/TarjetaTutoria.jsx';
import { useAppShell } from '../../components/layout/AppShell.jsx';
import { PageHeader } from '../../components/layout/PageHeader.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { ErrorState } from '../../components/ui/ErrorState.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Select } from '../../components/ui/Select.jsx';
import { SelectorTemas } from '../../components/ui/SelectorTemas.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { Tabs } from '../../components/ui/Tabs.jsx';
import { Textarea } from '../../components/ui/Textarea.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { useResource } from '../../hooks/useResource.js';
import { api } from '../../services/api.js';
import { erroresDeCampos, mensajeDeCampo, mensajeDeError } from '../../services/codigosError.js';
import { diferenciaEnDias } from '../../services/formato.js';
import estilos from '../../styles/paginas.module.css';

const TABS = ['todas', 'por-revisar', 'abiertas', 'completadas', 'otras'];
const IDS_TAB = new Set(TABS);

function ordenarTutorias(lista, tab) {
  const copia = [...lista];
  if (tab === 'todas') {
    copia.sort((a, b) => {
      const prioridadA = a.estado === 'sugerida' ? 0 : 1;
      const prioridadB = b.estado === 'sugerida' ? 0 : 1;
      if (prioridadA !== prioridadB) return prioridadA - prioridadB;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
    return copia;
  }
  copia.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  return copia;
}

function esAbierta(tutoria) {
  return tutoria.estado === 'asignada' || tutoria.estado === 'en_progreso';
}

function esOtra(tutoria) {
  return tutoria.estado === 'vencida' || tutoria.estado === 'rechazada';
}

function temasDeProgramacion(programacion) {
  const cortes = Array.isArray(programacion?.cortes) ? programacion.cortes : [];
  return [...cortes]
    .sort((a, b) => Number(a.numero_corte) - Number(b.numero_corte))
    .flatMap((corte) =>
      [...(corte.temas ?? [])]
        .sort((a, b) => Number(a.orden) - Number(b.orden))
        .map((tema) => ({
          ...tema,
          numero_corte: corte.numero_corte,
          nombre_corte: corte.nombre_corte,
        })),
    );
}

function ModalCrearTutoria({ abierto, materias, onCerrar }) {
  const navigate = useNavigate();
  const { refrescarContadores } = useAppShell();
  const { notificar } = useToast();

  const [materiaId, setMateriaId] = useState('');
  const [inscripcionId, setInscripcionId] = useState('');
  const [corteId, setCorteId] = useState('');
  const [temaIds, setTemaIds] = useState([]);
  const [motivo, setMotivo] = useState('');
  const [errores, setErrores] = useState({});
  const [errorServidor, setErrorServidor] = useState(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!abierto) return;
    setMateriaId('');
    setInscripcionId('');
    setCorteId('');
    setTemaIds([]);
    setMotivo('');
    setErrores({});
    setErrorServidor(null);
  }, [abierto]);

  const {
    data: opciones,
    cargando: cargandoOpciones,
    error: errorOpciones,
    recargar: recargarOpciones,
  } = useResource(
    async (signal) => {
      const [estudiantes, programacion] = await Promise.all([
        api.materias.estudiantes(materiaId, { signal }),
        api.programacion.obtener(materiaId, { signal }),
      ]);
      return { estudiantes, programacion };
    },
    [materiaId],
    { habilitado: abierto && Boolean(materiaId) },
  );

  const estudiantes = opciones?.estudiantes ?? [];
  const cortes = useMemo(() => {
    const lista = Array.isArray(opciones?.programacion?.cortes)
      ? opciones.programacion.cortes
      : [];
    return [...lista]
      .filter((corte) => corte.id != null)
      .sort((a, b) => Number(a.numero_corte) - Number(b.numero_corte));
  }, [opciones]);

  const todosLosTemas = useMemo(
    () => temasDeProgramacion(opciones?.programacion),
    [opciones],
  );
  const temasVisibles = corteId
    ? todosLosTemas.filter((tema) => {
        const corte = cortes.find((item) => String(item.id) === corteId);
        return corte ? tema.numero_corte === corte.numero_corte : true;
      })
    : todosLosTemas;

  function cambiarMateria(valor) {
    setMateriaId(valor);
    setInscripcionId('');
    setCorteId('');
    setTemaIds([]);
    setErrores({});
    setErrorServidor(null);
  }

  function cambiarCorte(valor) {
    setCorteId(valor);
    if (!valor) return;
    const corte = cortes.find((item) => String(item.id) === valor);
    if (!corte) return;
    const permitidos = new Set(
      todosLosTemas
        .filter((tema) => tema.numero_corte === corte.numero_corte)
        .map((tema) => tema.id),
    );
    setTemaIds((previos) => previos.filter((id) => permitidos.has(id)));
  }

  async function crear(evento) {
    evento.preventDefault();
    if (guardando) return;
    const locales = {};
    if (!materiaId) locales.materia_id = 'Elige una materia.';
    if (!inscripcionId) locales.inscripcion_id = 'Elige un estudiante.';
    if (motivo.trim().length > 1000) locales.motivo = 'El motivo no puede superar 1000 caracteres.';
    setErrores(locales);
    if (Object.keys(locales).length > 0) return;

    setGuardando(true);
    setErrorServidor(null);
    try {
      const resultado = await api.tutorias.crear({
        inscripcion_id: Number(inscripcionId),
        corte_id: corteId ? Number(corteId) : undefined,
        tema_ids: temaIds,
        motivo: motivo.trim() || undefined,
      });
      notificar('Tutoría creada y asignada al estudiante.');
      refrescarContadores();
      onCerrar();
      navigate(`/profesor/tutorias/${resultado.id}`);
    } catch (err) {
      setErrorServidor(err);
      setErrores(erroresDeCampos(err));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Modal
      abierto={abierto}
      titulo="Crear tutoría manual"
      descripcion="Asigna una tutoría a un estudiante con un plazo de 7 días."
      onCerrar={guardando ? () => {} : onCerrar}
    >
      <form className="pila" onSubmit={crear} noValidate>
        {errorServidor && (
          <Alert tono="peligro" titulo="No pudimos crear la tutoría.">
            {mensajeDeError(errorServidor)}
          </Alert>
        )}

        <Select
          label="Materia"
          value={materiaId}
          onChange={(evento) => cambiarMateria(evento.target.value)}
          error={errores.materia_id ?? mensajeDeCampo(errorServidor, 'materia_id')}
          disabled={guardando}
          autoFocus
        >
          <option value="">Elige una materia</option>
          {materias.map((materia) => (
            <option key={materia.id} value={materia.id}>
              {materia.nombre} ({materia.codigo})
            </option>
          ))}
        </Select>

        {cargandoOpciones && (
          <div className="pila" aria-busy="true">
            <span className="solo-lectores">Cargando estudiantes y temas…</span>
            <Skeleton variante="bloque" />
            <Skeleton variante="bloque" />
          </div>
        )}

        {errorOpciones && (
          <Alert
            tono="peligro"
            titulo="No pudimos cargar los estudiantes y temas de la materia."
            accion={
              <Button variante="secondary" tamano="sm" onClick={recargarOpciones}>
                Reintentar
              </Button>
            }
          >
            {mensajeDeError(errorOpciones)}
          </Alert>
        )}

        {materiaId && !cargandoOpciones && !errorOpciones && (
          <>
            <Select
              label="Estudiante"
              value={inscripcionId}
              onChange={(evento) => setInscripcionId(evento.target.value)}
              error={errores.inscripcion_id ?? mensajeDeCampo(errorServidor, 'inscripcion_id')}
              disabled={guardando || estudiantes.length === 0}
              hint={
                estudiantes.length === 0
                  ? 'Esta materia aún no tiene estudiantes inscritos.'
                  : undefined
              }
            >
              <option value="">Elige un estudiante</option>
              {estudiantes.map((estudiante) => (
                <option key={estudiante.inscripcion_id} value={estudiante.inscripcion_id}>
                  {estudiante.nombre} ({estudiante.cedula})
                  {estudiante.estado === 'pendiente' ? ', pendiente de registro' : ''}
                </option>
              ))}
            </Select>

            <Select
              label="Corte"
              value={corteId}
              onChange={(evento) => cambiarCorte(evento.target.value)}
              error={errores.corte_id ?? mensajeDeCampo(errorServidor, 'corte_id')}
              disabled={guardando}
            >
              <option value="">Sin corte específico</option>
              {cortes.map((corte) => (
                <option key={corte.id} value={corte.id}>
                  Corte {corte.numero_corte}: {corte.nombre_corte}
                </option>
              ))}
            </Select>

            {temasVisibles.length > 0 && (
              <SelectorTemas
                temas={temasVisibles}
                seleccionados={temaIds}
                onCambiar={setTemaIds}
                maximo={50}
                disabled={guardando}
                leyenda="Temas para la tutoría (opcional)"
              />
            )}
            {errores.tema_ids && <p className={estilos.errorCampo}>{errores.tema_ids}</p>}

            <div>
              <Textarea
                label="Motivo (opcional)"
                value={motivo}
                onChange={(evento) => setMotivo(evento.target.value.slice(0, 1000))}
                maxLength={1000}
                rows={3}
                error={errores.motivo ?? mensajeDeCampo(errorServidor, 'motivo')}
                disabled={guardando}
              />
              <p className={estilos.contador} aria-hidden="true">
                {motivo.length}/1000
              </p>
            </div>
          </>
        )}

        <div className={estilos.modalPie}>
          <Button variante="secondary" onClick={onCerrar} disabled={guardando}>
            Cancelar
          </Button>
          <Button type="submit" cargando={guardando} disabled={!materiaId}>
            Crear tutoría
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function BandejaTutorias() {
  useDocumentTitle('Tutorías');
  const { contadores, refrescarContadores } = useAppShell();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const estadoParam = searchParams.get('estado');
  const tabActiva = IDS_TAB.has(estadoParam) ? estadoParam : 'todas';
  const materiaParam = searchParams.get('materia') ?? '';
  const [modalAbierto, setModalAbierto] = useState(false);

  const { data: materias } = useResource((signal) => api.materias.listar({ signal }), []);

  const filtrosApi = useMemo(() => {
    const filtros = {};
    if (tabActiva === 'por-revisar') filtros.estado = 'sugerida';
    else if (tabActiva === 'completadas') filtros.estado = 'completada';
    if (materiaParam) filtros.materia_id = materiaParam;
    return filtros;
  }, [tabActiva, materiaParam]);

  const {
    data: tutorias,
    cargando,
    error,
    recargar,
  } = useResource(
    (signal) => api.tutorias.listar(filtrosApi, { signal }),
    [tabActiva, materiaParam],
  );

  function cambiarTab(nuevo) {
    const siguientes = new URLSearchParams(searchParams);
    if (nuevo === 'todas') siguientes.delete('estado');
    else siguientes.set('estado', nuevo);
    setSearchParams(siguientes);
  }

  function cambiarMateria(valor) {
    const siguientes = new URLSearchParams(searchParams);
    if (valor) siguientes.set('materia', valor);
    else siguientes.delete('materia');
    setSearchParams(siguientes);
  }

  function verTodas() {
    const siguientes = new URLSearchParams(searchParams);
    siguientes.delete('estado');
    setSearchParams(siguientes);
  }

  let visibles = [];
  if (Array.isArray(tutorias)) {
    if (tabActiva === 'abiertas') visibles = tutorias.filter(esAbierta);
    else if (tabActiva === 'otras') visibles = tutorias.filter(esOtra);
    else visibles = tutorias;
    visibles = ordenarTutorias(visibles, tabActiva);
  }

  const proxima = visibles
    .filter((tutoria) => esAbierta(tutoria) && tutoria.fecha_limite)
    .sort((a, b) => new Date(a.fecha_limite).getTime() - new Date(b.fecha_limite).getTime())[0];
  const resaltarId =
    proxima && diferenciaEnDias(proxima.fecha_limite) <= 2 ? proxima.id : null;

  const itemsTabs = [
    { id: 'todas', etiqueta: 'Todas' },
    {
      id: 'por-revisar',
      etiqueta: 'Por revisar',
      contador: contadores ? contadores.tutorias : undefined,
    },
    { id: 'abiertas', etiqueta: 'Abiertas' },
    { id: 'completadas', etiqueta: 'Completadas' },
    { id: 'otras', etiqueta: 'Otras' },
  ];

  const hayFiltros = tabActiva !== 'todas' || Boolean(materiaParam);
  const listaMaterias = materias ?? [];

  return (
    <div className="pila pila--holgada">
      <PageHeader
        titulo="Tutorías"
        descripcion="Revisa las sugerencias y acompaña a tus estudiantes."
        acciones={
          <Button iconoIzquierda={Plus} onClick={() => setModalAbierto(true)}>
            Crear tutoría
          </Button>
        }
      />

      <Tabs
        idBase="tutorias-profesor"
        label="Estados de las tutorías"
        items={itemsTabs}
        value={tabActiva}
        onChange={cambiarTab}
      />

      <div className={estilos.barra}>
        <div className={estilos.barraCrece}>
          <Select
            label="Materia"
            value={materiaParam}
            onChange={(evento) => cambiarMateria(evento.target.value)}
          >
            <option value="">Todas las materias</option>
            {listaMaterias.map((materia) => (
              <option key={materia.id} value={materia.id}>
                {materia.nombre} ({materia.codigo})
              </option>
            ))}
          </Select>
        </div>
      </div>

      {cargando && !tutorias ? (
        <div className="pila" aria-busy="true">
          <span className="solo-lectores">Cargando las tutorías…</span>
          <Skeleton variante="bloque" />
          <Skeleton variante="bloque" />
          <Skeleton variante="bloque" />
        </div>
      ) : error && !tutorias ? (
        <ErrorState
          error={error}
          titulo="No pudimos cargar las tutorías."
          onReintentar={recargar}
        />
      ) : visibles.length === 0 ? (
        hayFiltros ? (
          <EmptyState
            icono={MessageSquarePlus}
            titulo="No hay tutorías en este estado."
            accion={
              <Button variante="secondary" onClick={verTodas}>
                Ver todas
              </Button>
            }
          />
        ) : (
          <EmptyState
            icono={MessageSquarePlus}
            titulo="Aún no hay tutorías"
            accion={
              <Button onClick={() => navigate('/profesor/materias')}>
                Ir a mis materias
              </Button>
            }
          >
            Cuando registres notas o asistencias y recalcules el riesgo, aparecerán aquí las
            sugerencias.
          </EmptyState>
        )
      ) : (
        <div className={estilos.listaTarjetas}>
          {visibles.map((tutoria) => (
            <TarjetaTutoria
              key={tutoria.id}
              tutoria={tutoria}
              rol="profesor"
              a={`/profesor/tutorias/${tutoria.id}`}
              resaltarPlazo={tutoria.id === resaltarId}
            />
          ))}
        </div>
      )}

      <ModalCrearTutoria
        abierto={modalAbierto}
        materias={listaMaterias}
        onCerrar={() => {
          setModalAbierto(false);
          refrescarContadores();
        }}
      />
    </div>
  );
}
