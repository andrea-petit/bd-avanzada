import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { BellOff, CheckCheck, RefreshCw } from 'lucide-react';
import { ItemAlerta } from '../../components/dominio/ItemAlerta.jsx';
import { useAppShell } from '../../components/layout/AppShell.jsx';
import { PageHeader } from '../../components/layout/PageHeader.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { ErrorState } from '../../components/ui/ErrorState.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { Tabs } from '../../components/ui/Tabs.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { useResource } from '../../hooks/useResource.js';
import { api } from '../../services/api.js';
import { mensajeDeError } from '../../services/codigosError.js';
import estilos from '../../styles/paginas.module.css';

const VACIOS = {
  'sin-leer': {
    titulo: 'No tienes alertas sin leer. Todo está al día.',
  },
  leidas: {
    titulo: 'Aún no has marcado alertas como leídas.',
  },
  todas: {
    titulo: 'No hay alertas.',
    texto: 'Cuando el sistema detecte bajo rendimiento o inasistencias, aparecerán aquí.',
  },
};

export function Alertas() {
  useDocumentTitle('Alertas');
  const { contadores, refrescarContadores } = useAppShell();
  const { notificar } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const leidaParam = searchParams.get('leida');
  const tabActiva = leidaParam === 'true' ? 'leidas' : leidaParam === 'todas' ? 'todas' : 'sin-leer';

  const [marcandoId, setMarcandoId] = useState(null);
  const [errorMarcar, setErrorMarcar] = useState(null);
  const [marcandoTodas, setMarcandoTodas] = useState(false);
  const [errorMarcarTodas, setErrorMarcarTodas] = useState(null);

  const filtros = tabActiva === 'leidas' ? { leida: true } : tabActiva === 'sin-leer' ? { leida: false } : {};

  const { data: alertas, cargando, error, recargar, setData } = useResource(
    (signal) => api.alertas.listar(filtros, { signal }),
    [tabActiva],
  );

  useEffect(() => {
    function refrescarSiVisible() {
      if (document.visibilityState === 'hidden') return;
      recargar();
      refrescarContadores();
    }
    const intervalo = window.setInterval(refrescarSiVisible, 30000);
    window.addEventListener('focus', refrescarSiVisible);
    document.addEventListener('visibilitychange', refrescarSiVisible);
    return () => {
      window.clearInterval(intervalo);
      window.removeEventListener('focus', refrescarSiVisible);
      document.removeEventListener('visibilitychange', refrescarSiVisible);
    };
  }, [recargar, refrescarContadores]);

  function cambiarTab(nuevo) {
    const siguientes = new URLSearchParams(searchParams);
    siguientes.set('leida', nuevo === 'leidas' ? 'true' : nuevo === 'todas' ? 'todas' : 'false');
    setSearchParams(siguientes);
  }

  async function marcarLeida(id) {
    if (marcandoId != null) return;
    setMarcandoId(id);
    setErrorMarcar(null);
    try {
      const actualizada = await api.alertas.marcarLeida(id);
      if (tabActiva === 'sin-leer') {
        setData((previas) => (previas ?? []).filter((alerta) => alerta.id !== id));
      } else {
        setData((previas) =>
          (previas ?? []).map((alerta) =>
            alerta.id === id
              ? {
                  ...alerta,
                  ...(actualizada && typeof actualizada === 'object' ? actualizada : {}),
                  leida: true,
                  leida_en: actualizada?.leida_en ?? new Date().toISOString(),
                }
              : alerta,
          ),
        );
      }
      notificar('Alerta marcada como leída.');
      refrescarContadores();
    } catch (err) {
      setErrorMarcar(err);
    } finally {
      setMarcandoId(null);
    }
  }

  async function marcarTodasLeidas() {
    if (marcandoTodas) return;
    setMarcandoTodas(true);
    setErrorMarcarTodas(null);
    try {
      const respuesta = await api.alertas.marcarTodasLeidas();
      const actualizadas = Number(respuesta?.actualizadas ?? 0);
      notificar(
        actualizadas === 0
          ? 'No había alertas sin leer.'
          : actualizadas === 1
            ? 'Se marcó 1 alerta como leída.'
            : `Se marcaron ${actualizadas} alertas como leídas.`,
      );
      recargar();
      refrescarContadores();
    } catch (err) {
      setErrorMarcarTodas(err);
    } finally {
      setMarcandoTodas(false);
    }
  }

  function actualizarLista() {
    recargar();
    refrescarContadores();
  }

  const lista = alertas ?? [];
  const haySinLeer = lista.some((alerta) => !alerta.leida) || (contadores?.alertas ?? 0) > 0;
  const itemsTabs = [
    {
      id: 'sin-leer',
      etiqueta: 'Sin leer',
      contador: contadores ? contadores.alertas : undefined,
    },
    { id: 'leidas', etiqueta: 'Leídas' },
    { id: 'todas', etiqueta: 'Todas' },
  ];
  const vacio = VACIOS[tabActiva];

  return (
    <div className="pila pila--holgada">
      <PageHeader
        titulo="Alertas"
        descripcion="Avisos de riesgo académico o de asistencia generados por el sistema."
        acciones={
          <>
            {contadores ? (
              <Badge tono={contadores.alertas > 0 ? 'aviso' : 'neutral'}>
                {contadores.alertas} sin leer
              </Badge>
            ) : null}
            <Button
              variante="secondary"
              iconoIzquierda={RefreshCw}
              onClick={actualizarLista}
              disabled={cargando}
              cargando={cargando && Boolean(alertas)}
            >
              Actualizar
            </Button>
            <Button
              iconoIzquierda={CheckCheck}
              onClick={marcarTodasLeidas}
              disabled={marcandoTodas || !haySinLeer}
              cargando={marcandoTodas}
            >
              Marcar todas como leídas
            </Button>
          </>
        }
      />

      <Tabs
        idBase="alertas"
        label="Filtros de alertas"
        items={itemsTabs}
        value={tabActiva}
        onChange={cambiarTab}
      />

      {errorMarcar && (
        <Alert tono="peligro" titulo="No pudimos marcar la alerta como leída.">
          {mensajeDeError(errorMarcar)}
        </Alert>
      )}

      {errorMarcarTodas && (
        <Alert tono="peligro" titulo="No pudimos marcar todas las alertas como leídas.">
          {mensajeDeError(errorMarcarTodas)}
        </Alert>
      )}

      {cargando && !alertas ? (
        <div className="pila" aria-busy="true">
          <span className="solo-lectores">Cargando las alertas…</span>
          <Skeleton variante="bloque" />
          <Skeleton variante="bloque" />
        </div>
      ) : error && !alertas ? (
        <ErrorState
          error={error}
          titulo="No pudimos cargar las alertas."
          onReintentar={recargar}
        />
      ) : lista.length === 0 ? (
        <EmptyState icono={BellOff} titulo={vacio.titulo}>
          {vacio.texto}
        </EmptyState>
      ) : (
        <div className={estilos.listaTarjetas}>
          {lista.map((alerta) => (
            <ItemAlerta
              key={alerta.id}
              alerta={alerta}
              onMarcarLeida={marcarLeida}
              marcando={marcandoId === alerta.id}
            />
          ))}
        </div>
      )}
    </div>
  );
}
