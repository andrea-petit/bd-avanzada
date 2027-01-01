import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router';
import { BurbujaChat } from '../../components/dominio/BurbujaChat.jsx';
import { CampoMensaje } from '../../components/dominio/CampoMensaje.jsx';
import { TarjetaReporte } from '../../components/dominio/TarjetaReporte.jsx';
import { ESTADO_TUTORIA, etiquetaDe } from '../../components/dominio/etiquetas.js';
import { useAppShell } from '../../components/layout/AppShell.jsx';
import { PageHeader } from '../../components/layout/PageHeader.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.jsx';
import { ErrorState } from '../../components/ui/ErrorState.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { useResource } from '../../hooks/useResource.js';
import { api } from '../../services/api.js';
import { mensajeDeError } from '../../services/codigosError.js';
import styles from './ChatTutoria.module.css';

const LIMITE_MENSAJES = 40;

export function ChatTutoria() {
  useDocumentTitle('Tutoría');
  const { id } = useParams();
  const { refrescarContadores } = useAppShell();
  const { notificar } = useToast();
  const { data: tutoria, cargando, error, recargar, setData } = useResource(
    (signal) => api.tutorias.obtener(id, { signal }),
    [id],
  );
  const [enviando, setEnviando] = useState(false);
  const [errorAccion, setErrorAccion] = useState(null);
  const [confirmarCierre, setConfirmarCierre] = useState(false);
  const [cerrando, setCerrando] = useState(false);
  const [confirmarRechazo, setConfirmarRechazo] = useState(false);
  const [rechazando, setRechazando] = useState(false);
  const [errorRechazo, setErrorRechazo] = useState(null);
  const listaRef = useRef(null);

  const mensajes = tutoria?.mensajes ?? [];
  const restantes = Math.max(0, LIMITE_MENSAJES - mensajes.length);
  const puedeEscribir =
    tutoria &&
    (tutoria.estado === 'asignada' || tutoria.estado === 'en_progreso') &&
    restantes > 0;
  const puedeFinalizar = tutoria?.estado === 'en_progreso';
  const puedeRechazar =
    tutoria?.estado === 'asignada' || tutoria?.estado === 'en_progreso';

  useEffect(() => {
    const lista = listaRef.current;
    if (lista) lista.scrollTop = lista.scrollHeight;
  }, [mensajes.length, enviando]);

  async function enviar(contenido) {
    setErrorAccion(null);
    setEnviando(true);
    try {
      const respuesta = await api.tutorias.enviarMensaje(id, contenido);
      setData((previa) => ({
        ...previa,
        estado: respuesta.estado,
        mensajes: [
          ...(previa.mensajes ?? []),
          respuesta.mensaje_estudiante,
          respuesta.mensaje_ia,
        ].filter(Boolean),
      }));
      return true;
    } catch (err) {
      setErrorAccion(err);
      if (
        err.code === 'IA_ERROR' ||
        err.code === 'LIMITE_MENSAJES' ||
        err.code === 'TRANSICION_INVALIDA'
      ) {
        // El mensaje del estudiante pudo quedar guardado; recargar muestra el estado real.
        recargar();
        return true;
      }
      return false;
    } finally {
      setEnviando(false);
    }
  }

  async function finalizar() {
    setCerrando(true);
    setErrorAccion(null);
    try {
      const respuesta = await api.tutorias.cerrar(id);
      setData((previa) => ({ ...previa, ...respuesta.tutoria, reporte: respuesta.reporte }));
      setConfirmarCierre(false);
      notificar('Tutoría finalizada. Tu informe está listo.');
      refrescarContadores();
    } catch (err) {
      setErrorAccion(err);
      setConfirmarCierre(false);
    } finally {
      setCerrando(false);
    }
  }

  async function rechazar() {
    if (rechazando) return;
    setRechazando(true);
    setErrorRechazo(null);
    try {
      const actualizada = await api.tutorias.rechazar(id);
      setData((previa) => ({
        ...previa,
        ...(actualizada && typeof actualizada === 'object' ? actualizada : {}),
        estado: actualizada?.estado ?? 'rechazada',
      }));
      setConfirmarRechazo(false);
      notificar('Tutoría rechazada.');
      refrescarContadores();
    } catch (err) {
      setErrorRechazo(err);
    } finally {
      setRechazando(false);
    }
  }

  if (cargando && !tutoria) {
    return (
      <div className="pila" aria-busy="true">
        <span className="solo-lectores">Cargando la tutoría…</span>
        <Skeleton variante="titulo" />
        <Skeleton variante="bloque" />
      </div>
    );
  }

  if (error && !tutoria) {
    return (
      <>
        <PageHeader
          titulo="Tutoría"
          volver={{ a: '/estudiante/tutorias', etiqueta: 'Mis tutorías' }}
        />
        <ErrorState
          error={error}
          titulo="No pudimos abrir esta tutoría."
          onReintentar={recargar}
        />
      </>
    );
  }

  if (!tutoria) return null;

  const estado = etiquetaDe(ESTADO_TUTORIA, tutoria.estado);
  const corte = tutoria.numero_corte
    ? `Corte ${tutoria.numero_corte}: ${tutoria.nombre_corte}`
    : 'Sin corte específico';

  return (
    <div className="pila pila--holgada">
      <PageHeader
        volver={{ a: '/estudiante/tutorias', etiqueta: 'Mis tutorías' }}
        titulo={`Tutoría de ${tutoria.materia_nombre}`}
        descripcion={`${tutoria.materia_codigo}, ${corte}`}
        acciones={
          <>
            <Badge tono={estado.tono}>{estado.texto}</Badge>
            {puedeRechazar && (
              <Button
                variante="secondary"
                onClick={() => {
                  setErrorRechazo(null);
                  setConfirmarRechazo(true);
                }}
              >
                Rechazar tutoría
              </Button>
            )}
            {puedeFinalizar && (
              <Button variante="secondary" onClick={() => setConfirmarCierre(true)}>
                Finalizar y generar informe
              </Button>
            )}
          </>
        }
      />

      {tutoria.estado === 'asignada' && (
        <Alert tono="info" titulo="Empieza la conversación.">
          Cuéntale a la tutora qué tema te cuesta. Cuando envíes tu primer mensaje podrás
          finalizar la tutoría para recibir tu informe.
        </Alert>
      )}
      {tutoria.estado === 'vencida' && (
        <Alert tono="peligro" titulo="El plazo de esta tutoría terminó.">
          Ya no puedes enviar mensajes. Puedes solicitar una nueva tutoría para otro tema.
        </Alert>
      )}
      {tutoria.estado === 'rechazada' && (
        <Alert tono="aviso" titulo="Esta tutoría fue rechazada.">
          Puedes solicitar otra tutoría para otro tema o consultar con tu profesor.
        </Alert>
      )}

      {tutoria.estado === 'completada' && tutoria.reporte && (
        <TarjetaReporte reporte={tutoria.reporte} />
      )}

      {tutoria.estado !== 'rechazada' && (
        <section className={styles.chat} aria-labelledby="titulo-conversacion">
          <h2 id="titulo-conversacion" className={styles.tituloSeccion}>Conversación</h2>
          <div
            ref={listaRef}
            className={styles.mensajes}
            role="log"
            aria-live="polite"
            aria-relevant="additions"
            aria-label="Mensajes de la tutoría"
            tabIndex={0}
          >
            <ol className={styles.lista}>
              {mensajes.length === 0 && !enviando && (
                <li className={styles.vacio}>
                  Aún no hay mensajes. Cuéntale a la tutora qué tema te cuesta; puedes empezar
                  con una pregunta concreta.
                </li>
              )}
              {mensajes.map((mensaje) => (
                <BurbujaChat
                  key={mensaje.id ?? `${mensaje.emisor}-${mensaje.created_at}`}
                  mensaje={mensaje}
                />
              ))}
              {enviando && (
                <li className={styles.escribiendo}>
                  <span className={styles.puntos} aria-hidden="true">
                    <span /><span /><span />
                  </span>
                  <span>La tutora está escribiendo…</span>
                </li>
              )}
            </ol>
          </div>

          {errorAccion && (
            <Alert tono="peligro" titulo="No pudimos completar la acción.">
              {mensajeDeError(errorAccion)}
            </Alert>
          )}

          {restantes === 0 &&
            (tutoria.estado === 'asignada' || tutoria.estado === 'en_progreso') && (
              <Alert tono="aviso" titulo="Llegaste al límite de 40 mensajes.">
                Finaliza la tutoría para recibir tu informe.
              </Alert>
            )}

          {puedeEscribir && <CampoMensaje onEnviar={enviar} restantes={restantes} />}
        </section>
      )}

      <ConfirmDialog
        abierto={confirmarCierre}
        titulo="¿Finalizar la tutoría?"
        textoConfirmar="Finalizar y generar informe"
        textoCancelar="Seguir conversando"
        variante="primary"
        cargando={cerrando}
        onConfirmar={finalizar}
        onCerrar={() => setConfirmarCierre(false)}
      >
        <p>
          La tutora generará un informe con el resumen, los puntos por reforzar y las
          recomendaciones. No podrás seguir escribiendo en esta tutoría.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        abierto={confirmarRechazo}
        titulo="¿Rechazar la tutoría?"
        textoConfirmar="Rechazar tutoría"
        textoCancelar="Cancelar"
        variante="peligro"
        cargando={rechazando}
        onConfirmar={rechazar}
        onCerrar={() => {
          if (rechazando) return;
          setConfirmarRechazo(false);
          setErrorRechazo(null);
        }}
      >
        <div className="pila">
          <p>
            La tutoría pasará a rechazada y no podrás seguir conversando con la tutora. Podrás
            solicitar otra tutoría cuando lo necesites.
          </p>
          {errorRechazo && (
            <Alert tono="peligro" titulo="No pudimos rechazar la tutoría.">
              {mensajeDeError(errorRechazo)}
            </Alert>
          )}
        </div>
      </ConfirmDialog>
    </div>
  );
}
