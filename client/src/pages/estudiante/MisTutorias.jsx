import { useNavigate, useSearchParams } from 'react-router';
import { MessageSquarePlus, Plus } from 'lucide-react';
import { TarjetaTutoria } from '../../components/dominio/TarjetaTutoria.jsx';
import { PageHeader } from '../../components/layout/PageHeader.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { ErrorState } from '../../components/ui/ErrorState.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { Tabs } from '../../components/ui/Tabs.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { useResource } from '../../hooks/useResource.js';
import { api } from '../../services/api.js';
import { diferenciaEnDias } from '../../services/formato.js';
import estilos from '../../styles/paginas.module.css';

const TABS = [
  { id: 'abiertas', etiqueta: 'Abiertas' },
  { id: 'completadas', etiqueta: 'Completadas' },
  { id: 'cerradas', etiqueta: 'Vencidas y rechazadas' },
  { id: 'todas', etiqueta: 'Todas' },
];
const IDS_TAB = new Set(TABS.map((tab) => tab.id));

function esAbierta(tutoria) {
  return tutoria.estado === 'asignada' || tutoria.estado === 'en_progreso';
}

export function MisTutorias() {
  useDocumentTitle('Mis tutorías');
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const estadoParam = searchParams.get('estado');
  const tabActiva = IDS_TAB.has(estadoParam) ? estadoParam : 'abiertas';

  const { data: tutorias, cargando, error, recargar } = useResource(
    (signal) => api.tutorias.listar({}, { signal }),
    [],
  );

  function cambiarTab(nuevo) {
    const siguientes = new URLSearchParams(searchParams);
    if (nuevo === 'abiertas') siguientes.delete('estado');
    else siguientes.set('estado', nuevo);
    setSearchParams(siguientes);
  }

  function verTodas() {
    const siguientes = new URLSearchParams(searchParams);
    siguientes.delete('estado');
    setSearchParams(siguientes);
  }

  const lista = Array.isArray(tutorias) ? tutorias : [];
  let visibles;
  if (tabActiva === 'abiertas') visibles = lista.filter(esAbierta);
  else if (tabActiva === 'completadas') visibles = lista.filter((t) => t.estado === 'completada');
  else if (tabActiva === 'cerradas') {
    visibles = lista.filter((t) => t.estado === 'vencida' || t.estado === 'rechazada');
  } else visibles = lista;

  visibles = [...visibles].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );

  let resaltarId = null;
  if (tabActiva === 'abiertas') {
    const proxima = visibles
      .filter((tutoria) => esAbierta(tutoria) && tutoria.fecha_limite)
      .sort((a, b) => new Date(a.fecha_limite).getTime() - new Date(b.fecha_limite).getTime())[0];
    if (proxima && diferenciaEnDias(proxima.fecha_limite) <= 2) resaltarId = proxima.id;
  }

  return (
    <div className="pila pila--holgada">
      <PageHeader
        titulo="Mis tutorías"
        descripcion="Conversaciones con la tutora IA y sus informes."
        acciones={
          <Button iconoIzquierda={Plus} onClick={() => navigate('/estudiante/solicitar')}>
            Solicitar tutoría
          </Button>
        }
      />

      <Tabs
        idBase="mis-tutorias"
        label="Filtros de tutorías"
        items={TABS}
        value={tabActiva}
        onChange={cambiarTab}
      />

      {cargando && !tutorias ? (
        <div className="pila" aria-busy="true">
          <span className="solo-lectores">Cargando tus tutorías…</span>
          <Skeleton variante="bloque" />
          <Skeleton variante="bloque" />
        </div>
      ) : error && !tutorias ? (
        <ErrorState
          error={error}
          titulo="No pudimos cargar tus tutorías."
          onReintentar={recargar}
        />
      ) : lista.length === 0 ? (
        <EmptyState
          icono={MessageSquarePlus}
          titulo="Todavía no tienes tutorías"
          accion={
            <Button onClick={() => navigate('/estudiante/solicitar')}>Solicitar tutoría</Button>
          }
        >
          Si una materia se te complica, solicita una tutoría y conversa con la tutora.
        </EmptyState>
      ) : visibles.length === 0 ? (
        <EmptyState
          icono={MessageSquarePlus}
          titulo="No tienes tutorías en esta sección."
          accion={
            <Button variante="secondary" onClick={verTodas}>
              Ver todas
            </Button>
          }
        />
      ) : (
        <div className={estilos.listaTarjetas}>
          {visibles.map((tutoria) => (
            <TarjetaTutoria
              key={tutoria.id}
              tutoria={tutoria}
              rol="estudiante"
              a={`/estudiante/tutorias/${tutoria.id}`}
              resaltarPlazo={tutoria.id === resaltarId}
            />
          ))}
        </div>
      )}
    </div>
  );
}
