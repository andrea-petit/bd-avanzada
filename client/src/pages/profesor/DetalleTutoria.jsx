import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Upload } from 'lucide-react';
import { BurbujaChat } from '../../components/dominio/BurbujaChat.jsx';
import { PlazoTexto } from '../../components/dominio/PlazoTexto.jsx';
import { TarjetaReporte } from '../../components/dominio/TarjetaReporte.jsx';
import { ESTADO_TUTORIA, etiquetaDe } from '../../components/dominio/etiquetas.js';
import { useAppShell } from '../../components/layout/AppShell.jsx';
import { PageHeader } from '../../components/layout/PageHeader.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.jsx';
import { ErrorState } from '../../components/ui/ErrorState.jsx';
import { FileDropzone } from '../../components/ui/FileDropzone.jsx';
import { SelectorTemas } from '../../components/ui/SelectorTemas.jsx';
import { Sheet } from '../../components/ui/Sheet.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { useResource } from '../../hooks/useResource.js';
import { api } from '../../services/api.js';
import { mensajeDeError } from '../../services/codigosError.js';
import { diferenciaEnDias, formatearFechaCorta } from '../../services/formato.js';
import { urlMaterialSegura } from '../../services/navegacion.js';
import estilos from '../../styles/paginas.module.css';
import styles from './DetalleTutoria.module.css';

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

function Conversacion({ mensajes, titulo = 'Conversación (solo lectura)' }) {
  return (
    <section className={styles.conversacion} aria-labelledby="titulo-conversacion-profesor">
      <h2 id="titulo-conversacion-profesor" className={styles.tituloSeccion}>
        {titulo}
      </h2>
      <ol
        className={styles.mensajes}
        aria-label="Mensajes de la tutoría"
        tabIndex={0}
      >
        {mensajes.map((mensaje) => (
          <BurbujaChat
            key={mensaje.id ?? `${mensaje.emisor}-${mensaje.created_at}`}
            mensaje={mensaje}
          />
        ))}
      </ol>
    </section>
  );
}

export function DetalleTutoria() {
  useDocumentTitle('Tutoría');
  const { id } = useParams();
  const navigate = useNavigate();
  const { refrescarContadores } = useAppShell();
  const { notificar } = useToast();

  const { data: tutoria, cargando, error, recargar, setData } = useResource(
    (signal) => api.tutorias.obtener(id, { signal }),
    [id],
  );

  const esSugerida = tutoria?.estado === 'sugerida';

  const {
    data: programacion,
    cargando: cargandoProgramacion,
    error: errorProgramacion,
    recargar: recargarProgramacion,
  } = useResource(
    (signal) => api.programacion.obtener(tutoria.materia_id, { signal }),
    [tutoria?.materia_id, esSugerida],
    { habilitado: Boolean(tutoria?.materia_id) && esSugerida },
  );

  const todosLosTemas = useMemo(() => temasDeProgramacion(programacion), [programacion]);

  const [seleccionados, setSeleccionados] = useState([]);
  const [archivo, setArchivo] = useState(null);
  const [aprobando, setAprobando] = useState(false);
  const [errorAprobar, setErrorAprobar] = useState(null);
  const [avisoMaterial, setAvisoMaterial] = useState(null);

  const [confirmarRechazo, setConfirmarRechazo] = useState(false);
  const [rechazando, setRechazando] = useState(false);
  const [errorRechazo, setErrorRechazo] = useState(null);

  const [archivoMaterial, setArchivoMaterial] = useState(null);
  const [subiendo, setSubiendo] = useState(false);
  const [errorMaterial, setErrorMaterial] = useState(null);

  const [marcando, setMarcando] = useState(false);
  const [errorLectura, setErrorLectura] = useState(null);

  useEffect(() => {
    if (!tutoria || tutoria.estado !== 'sugerida') return;
    setSeleccionados((tutoria.temas ?? []).map((tema) => tema.id));
    setArchivo(null);
    setErrorAprobar(null);
    setAvisoMaterial(null);
    setErrorRechazo(null);
  }, [tutoria?.id, tutoria?.estado]);

  if (cargando && !tutoria) {
    return (
      <div className="pila pila--holgada" aria-busy="true">
        <span className="solo-lectores">Cargando la tutoría…</span>
        <Skeleton variante="titulo" />
        <Skeleton variante="bloque" />
        <Skeleton variante="bloque" />
      </div>
    );
  }

  if (error && !tutoria) {
    const sinSalida = error.status === 404 || error.status === 403;
    return (
      <div className="pila pila--holgada">
        <PageHeader
          volver={{ a: '/profesor/tutorias', etiqueta: 'Tutorías' }}
          titulo="Tutoría"
        />
        <ErrorState
          error={error}
          titulo="No pudimos abrir esta tutoría."
          onReintentar={sinSalida ? undefined : recargar}
        />
      </div>
    );
  }

  if (!tutoria) return null;

  const estado = etiquetaDe(ESTADO_TUTORIA, tutoria.estado);
  const corte = tutoria.numero_corte
    ? `Corte ${tutoria.numero_corte}: ${tutoria.nombre_corte}`
    : 'Sin corte específico';
  const mensajes = tutoria.mensajes ?? [];
  const materialSeguro = urlMaterialSegura(tutoria.material_url);
  const diasPlazo = tutoria.fecha_limite ? diferenciaEnDias(tutoria.fecha_limite) : null;

  async function aprobar() {
    if (aprobando) return;
    setAprobando(true);
    setErrorAprobar(null);
    setAvisoMaterial(null);
    try {
      await api.tutorias.aprobar(id, { tema_ids: seleccionados });
    } catch (err) {
      setErrorAprobar(err);
      setAprobando(false);
      return;
    }

    if (archivo) {
      try {
        await api.tutorias.subirMaterial(id, archivo);
      } catch (err) {
        setAvisoMaterial(
          `La tutoría quedó asignada, pero el material no se pudo subir: ${mensajeDeError(err)}. Puedes intentarlo de nuevo desde el detalle.`,
        );
        refrescarContadores();
        recargar();
        setAprobando(false);
        return;
      }
    }

    notificar(`Tutoría asignada. ${tutoria.estudiante_nombre} tiene 7 días para conversar.`);
    refrescarContadores();
    setAprobando(false);
    recargar();
  }

  async function rechazar() {
    if (rechazando) return;
    setRechazando(true);
    setErrorRechazo(null);
    try {
      await api.tutorias.rechazar(id);
      setConfirmarRechazo(false);
      notificar('Sugerencia rechazada.');
      refrescarContadores();
      navigate('/profesor/tutorias');
    } catch (err) {
      setErrorRechazo(err);
    } finally {
      setRechazando(false);
    }
  }

  async function subirMaterial() {
    if (!archivoMaterial || subiendo) return;
    setSubiendo(true);
    setErrorMaterial(null);
    try {
      await api.tutorias.subirMaterial(id, archivoMaterial);
      setArchivoMaterial(null);
      notificar('Material adjunto a la tutoría.');
      recargar();
    } catch (err) {
      setErrorMaterial(err);
    } finally {
      setSubiendo(false);
    }
  }

  async function marcarLeido() {
    if (marcando) return;
    setMarcando(true);
    setErrorLectura(null);
    try {
      const actualizado = await api.tutorias.marcarReporteLeido(id);
      setData((previa) => ({
        ...previa,
        reporte: {
          ...previa.reporte,
          ...(actualizado && typeof actualizado === 'object' ? actualizado : {}),
          leido_por_profesor: true,
        },
      }));
      notificar('Informe marcado como leído.');
    } catch (err) {
      setErrorLectura(err);
    } finally {
      setMarcando(false);
    }
  }

  return (
    <div className="pila pila--holgada">
      <PageHeader
        volver={{ a: '/profesor/tutorias', etiqueta: 'Tutorías' }}
        titulo={`Tutoría de ${tutoria.estudiante_nombre}`}
        descripcion={`${tutoria.materia_nombre} (${tutoria.materia_codigo}), ${corte}`}
        acciones={<Badge tono={estado.tono}>{estado.texto}</Badge>}
      />

      {tutoria.motivo && <p className={estilos.ayuda}>Motivo: {tutoria.motivo}</p>}

      {esSugerida && (
        <Sheet
          titulo="Revisar y asignar"
          descripcion="Ajusta los temas sugeridos y adjunta material de apoyo si lo necesitas."
        >
          <div className="pila">
            {avisoMaterial && (
              <Alert tono="aviso" titulo="Material no adjuntado">
                {avisoMaterial}
              </Alert>
            )}
            {errorAprobar && (
              <Alert tono="peligro" titulo="No pudimos aprobar la tutoría.">
                {mensajeDeError(errorAprobar)}
              </Alert>
            )}

            {cargandoProgramacion && !programacion ? (
              <div className="pila" aria-busy="true">
                <span className="solo-lectores">Cargando los temas de la materia…</span>
                <Skeleton variante="bloque" />
              </div>
            ) : errorProgramacion && !programacion ? (
              <Alert
                tono="peligro"
                titulo="No pudimos cargar todos los temas de la materia."
                accion={
                  <Button variante="secondary" tamano="sm" onClick={recargarProgramacion}>
                    Reintentar
                  </Button>
                }
              >
                {mensajeDeError(errorProgramacion)}
              </Alert>
            ) : todosLosTemas.length > 0 ? (
              <SelectorTemas
                temas={todosLosTemas}
                seleccionados={seleccionados}
                onCambiar={setSeleccionados}
                maximo={50}
                disabled={aprobando}
                leyenda="Temas para la tutoría"
              />
            ) : (
              <Alert tono="info">
                Esta materia aún no tiene temas en su programación. Puedes aprobar la tutoría sin
                temas específicos.
              </Alert>
            )}

            <FileDropzone
              etiqueta="Material de apoyo (opcional)"
              ayuda="PDF, TXT o DOCX de hasta 5 MB"
              accept=".pdf,.txt,.docx"
              maxMB={5}
              archivo={archivo}
              onArchivo={setArchivo}
              disabled={aprobando}
            />

            <div className={estilos.modalPie}>
              <Button
                variante="secondary"
                onClick={() => {
                  setErrorRechazo(null);
                  setConfirmarRechazo(true);
                }}
                disabled={aprobando}
              >
                Rechazar sugerencia
              </Button>
              <Button onClick={aprobar} cargando={aprobando}>
                Aprobar y asignar
              </Button>
            </div>
          </div>
        </Sheet>
      )}

      {(tutoria.estado === 'asignada' || tutoria.estado === 'en_progreso') && (
        <div className={styles.rejilla}>
          {mensajes.length === 0 ? (
            <section className={styles.conversacion}>
              <h2 className={styles.tituloSeccion}>Conversación</h2>
              <p className={estilos.ayuda}>
                La conversación aún no empieza. {tutoria.estudiante_nombre} tiene hasta el{' '}
                {formatearFechaCorta(tutoria.fecha_limite)} para conversar con la tutora.
              </p>
            </section>
          ) : (
            <Conversacion mensajes={mensajes} />
          )}

          <div className={styles.lateral}>
            <Sheet titulo="Plazo y material">
              <div className={styles.materialActual}>
                <PlazoTexto
                  fechaLimite={tutoria.fecha_limite}
                  estado={tutoria.estado}
                  resaltar={diasPlazo != null && diasPlazo <= 2}
                />
                {materialSeguro ? (
                  <a href={materialSeguro} target="_blank" rel="noopener noreferrer">
                    Abrir material
                  </a>
                ) : (
                  <p className={estilos.ayuda}>Aún no hay material de apoyo adjunto.</p>
                )}
              </div>
            </Sheet>

            <Sheet titulo="Material de apoyo">
              <div className="pila">
                {errorMaterial && (
                  <Alert tono="peligro" titulo="No pudimos subir el material.">
                    {mensajeDeError(errorMaterial)}
                  </Alert>
                )}
                <FileDropzone
                  etiqueta="Archivo de apoyo"
                  ayuda="PDF, TXT o DOCX de hasta 5 MB"
                  accept=".pdf,.txt,.docx"
                  maxMB={5}
                  archivo={archivoMaterial}
                  onArchivo={setArchivoMaterial}
                  disabled={subiendo}
                />
                <Button
                  iconoIzquierda={Upload}
                  onClick={subirMaterial}
                  disabled={!archivoMaterial}
                  cargando={subiendo}
                >
                  Subir material
                </Button>
              </div>
            </Sheet>
          </div>
        </div>
      )}

      {tutoria.estado === 'completada' && (
        <div className="pila pila--holgada">
          {errorLectura && (
            <Alert tono="peligro" titulo="No pudimos marcar el informe como leído.">
              {mensajeDeError(errorLectura)}
            </Alert>
          )}
          {tutoria.reporte && (
            <TarjetaReporte
              reporte={tutoria.reporte}
              mostrarLectura
              onMarcarLeido={marcarLeido}
              marcando={marcando}
            />
          )}
          {mensajes.length > 0 && <Conversacion mensajes={mensajes} titulo="Conversación" />}
        </div>
      )}

      {tutoria.estado === 'vencida' && (
        <div className="pila pila--holgada">
          <Alert
            tono="peligro"
            titulo="El plazo de 7 días terminó sin completar la tutoría."
          >
            El estudiante ya no puede enviar mensajes.
          </Alert>
          {mensajes.length > 0 && <Conversacion mensajes={mensajes} />}
        </div>
      )}

      {tutoria.estado === 'rechazada' && (
        <Alert tono="info" titulo="Esta sugerencia fue rechazada." />
      )}

      <ConfirmDialog
        abierto={confirmarRechazo}
        titulo="¿Rechazar esta sugerencia?"
        textoConfirmar="Rechazar sugerencia"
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
          <p>La tutoría no se asignará y no aparecerá en las tutorías del estudiante.</p>
          {errorRechazo && (
            <Alert tono="peligro" titulo="No pudimos rechazar la sugerencia.">
              {mensajeDeError(errorRechazo)}
            </Alert>
          )}
        </div>
      </ConfirmDialog>
    </div>
  );
}
