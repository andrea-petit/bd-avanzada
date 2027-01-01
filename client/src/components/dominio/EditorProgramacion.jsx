import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CalendarRange,
  ChevronDown,
  Download,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { api } from '../../services/api.js';
import {
  describirDetalleArchivo,
  detallesDeError,
  mensajeDeError,
} from '../../services/codigosError.js';
import { sumarPonderaciones, validarProgramacion } from '../../services/validaciones.js';
import { useMutation } from '../../hooks/useMutation.js';
import { useToast } from '../../context/ToastContext.jsx';
import { Alert } from '../ui/Alert.jsx';
import { BarraGuardado } from '../ui/BarraGuardado.jsx';
import { Button } from '../ui/Button.jsx';
import { EmptyState } from '../ui/EmptyState.jsx';
import { FileDropzone } from '../ui/FileDropzone.jsx';
import { IconButton } from '../ui/IconButton.jsx';
import { Input } from '../ui/Input.jsx';
import { Select } from '../ui/Select.jsx';
import { Textarea } from '../ui/Textarea.jsx';
import styles from './EditorProgramacion.module.css';

let secuencia = 0;
function uid(prefijo) {
  secuencia += 1;
  return `${prefijo}-${secuencia}`;
}

function normalizarCortes(programacion) {
  const cortes = programacion?.cortes;
  if (!Array.isArray(cortes) || cortes.length === 0) return null;
  return [...cortes]
    .sort((a, b) => Number(a.numero_corte) - Number(b.numero_corte))
    .map((corte) => {
      const temas = [...(corte.temas ?? [])]
        .sort((a, b) => Number(a.orden) - Number(b.orden))
        .map((tema) => ({
          key: uid('tema'),
          id: tema.id ?? null,
          titulo: tema.titulo ?? '',
          descripcion: tema.descripcion ?? '',
          orden: Number(tema.orden) || 1,
        }));
      const porId = new Map(temas.filter((tema) => tema.id != null).map((tema) => [tema.id, tema.key]));
      const evaluaciones = (corte.evaluaciones ?? []).map((evaluacion) => ({
        key: uid('eval'),
        id: evaluacion.id ?? null,
        titulo: evaluacion.titulo ?? '',
        ponderacion: String(evaluacion.ponderacion ?? ''),
        nota_maxima: String(evaluacion.nota_maxima ?? 20),
        tema_keys: (evaluacion.tema_ids ?? []).map((id) => porId.get(id)).filter(Boolean),
      }));
      return {
        key: uid('corte'),
        id: corte.id ?? null,
        numero_corte: Number(corte.numero_corte),
        nombre_corte: corte.nombre_corte ?? '',
        ponderacion_corte: String(corte.ponderacion_corte ?? ''),
        temas,
        evaluaciones,
      };
    });
}

function programacionInicialNueva() {
  return [1, 2, 3, 4].map((numero) => ({
    key: uid('corte'),
    id: null,
    numero_corte: numero,
    nombre_corte: `Corte ${numero}`,
    ponderacion_corte: '25',
    temas: [],
    evaluaciones: [
      {
        key: uid('eval'),
        id: null,
        titulo: 'Evaluación 1',
        ponderacion: '25',
        nota_maxima: '20',
        tema_keys: [],
      },
    ],
  }));
}

function mensajeFaltante(total, esperado = 100) {
  const diferencia = Math.round((esperado - total) * 100) / 100;
  if (Math.abs(diferencia) < 0.01) return null;
  if (diferencia > 0) return `Faltan ${diferencia} puntos para llegar a ${esperado}.`;
  return `Sobran ${Math.abs(diferencia)} puntos: la suma debe ser ${esperado}.`;
}

export function EditorProgramacion({
  materiaId,
  programacionInicial,
  onGuardada,
  soloLectura = false,
}) {
  const { notificar } = useToast();
  const [cortes, setCortes] = useState(() => normalizarCortes(programacionInicial));
  const [abierto, setAbierto] = useState(1);
  const [sucio, setSucio] = useState(false);
  const [archivo, setArchivo] = useState(null);
  const [descargando, setDescargando] = useState(false);
  const importacionRef = useRef(null);
  const guardar = useMutation((payload) => api.programacion.guardar(materiaId, payload));
  const importar = useMutation((file) => api.programacion.importar(materiaId, file));

  useEffect(() => {
    setCortes(normalizarCortes(programacionInicial));
    setSucio(false);
  }, [programacionInicial]);

  function cambiarCortes(actualizador) {
    setCortes((previos) => (previos ? actualizador(previos) : previos));
    setSucio(true);
  }

  function actualizarCorte(numero, cambios) {
    cambiarCortes((previos) =>
      previos.map((corte) => (corte.numero_corte === numero ? { ...corte, ...cambios } : corte)),
    );
  }

  function actualizarTema(numero, key, cambios) {
    cambiarCortes((previos) =>
      previos.map((corte) =>
        corte.numero_corte === numero
          ? {
              ...corte,
              temas: corte.temas.map((tema) => (tema.key === key ? { ...tema, ...cambios } : tema)),
            }
          : corte,
      ),
    );
  }

  function agregarTema(numero) {
    cambiarCortes((previos) =>
      previos.map((corte) =>
        corte.numero_corte === numero
          ? {
              ...corte,
              temas: [
                ...corte.temas,
                {
                  key: uid('tema'),
                  id: null,
                  titulo: '',
                  descripcion: '',
                  orden: corte.temas.length + 1,
                },
              ],
            }
          : corte,
      ),
    );
  }

  function eliminarTema(numero, key) {
    cambiarCortes((previos) =>
      previos.map((corte) => {
        if (corte.numero_corte !== numero) return corte;
        const temas = corte.temas
          .filter((tema) => tema.key !== key)
          .map((tema, indice) => ({ ...tema, orden: indice + 1 }));
        return {
          ...corte,
          temas,
          evaluaciones: corte.evaluaciones.map((evaluacion) => ({
            ...evaluacion,
            tema_keys: evaluacion.tema_keys.filter((actual) => actual !== key),
          })),
        };
      }),
    );
  }

  function moverTema(numero, key, direccion) {
    cambiarCortes((previos) =>
      previos.map((corte) => {
        if (corte.numero_corte !== numero) return corte;
        const indice = corte.temas.findIndex((tema) => tema.key === key);
        const destino = indice + direccion;
        if (indice < 0 || destino < 0 || destino >= corte.temas.length) return corte;
        const temas = [...corte.temas];
        [temas[indice], temas[destino]] = [temas[destino], temas[indice]];
        return { ...corte, temas: temas.map((tema, i) => ({ ...tema, orden: i + 1 })) };
      }),
    );
  }

  function agregarEvaluacion(numero) {
    cambiarCortes((previos) =>
      previos.map((corte) =>
        corte.numero_corte === numero
          ? {
              ...corte,
              evaluaciones: [
                ...corte.evaluaciones,
                {
                  key: uid('eval'),
                  id: null,
                  titulo: `Evaluación ${corte.evaluaciones.length + 1}`,
                  ponderacion: '',
                  nota_maxima: '20',
                  tema_keys: [],
                },
              ],
            }
          : corte,
      ),
    );
  }

  function actualizarEvaluacion(numero, key, cambios) {
    cambiarCortes((previos) =>
      previos.map((corte) =>
        corte.numero_corte === numero
          ? {
              ...corte,
              evaluaciones: corte.evaluaciones.map((evaluacion) =>
                evaluacion.key === key ? { ...evaluacion, ...cambios } : evaluacion,
              ),
            }
          : corte,
      ),
    );
  }

  function eliminarEvaluacion(numero, key) {
    cambiarCortes((previos) =>
      previos.map((corte) =>
        corte.numero_corte === numero
          ? {
              ...corte,
              evaluaciones: corte.evaluaciones.filter((evaluacion) => evaluacion.key !== key),
            }
          : corte,
      ),
    );
  }

  function alternarTemaEvaluacion(numero, evalKey, temaKey) {
    cambiarCortes((previos) =>
      previos.map((corte) => {
        if (corte.numero_corte !== numero) return corte;
        return {
          ...corte,
          evaluaciones: corte.evaluaciones.map((evaluacion) => {
            if (evaluacion.key !== evalKey) return evaluacion;
            const seleccionado = evaluacion.tema_keys.includes(temaKey);
            return {
              ...evaluacion,
              tema_keys: seleccionado
                ? evaluacion.tema_keys.filter((actual) => actual !== temaKey)
                : [...evaluacion.tema_keys, temaKey],
            };
          }),
        };
      }),
    );
  }

  function crearInicial() {
    setCortes(programacionInicialNueva());
    setAbierto(1);
    setSucio(true);
  }

  function descartar() {
    setCortes(normalizarCortes(programacionInicial));
    setSucio(false);
    guardar.limpiarError();
  }

  const erroresLocales = cortes ? validarProgramacion(cortes) : [];
  const totalCortes = cortes ? sumarPonderaciones(cortes, 'ponderacion_corte') : 0;
  const faltanteCortes = mensajeFaltante(totalCortes, 100);
  const guardable = erroresLocales.length === 0 && !guardar.cargando && !soloLectura;

  const detallesServidor = detallesDeError(guardar.error);
  const detallesCampo = detallesServidor.filter((detalle) => detalle.tipo === 'campo');
  const erroresPorCorte = new Map();
  const erroresGenerales = [];
  for (const detalle of detallesCampo) {
    const coincidencia = /^cortes\[(\d+)\]/.exec(detalle.ruta);
    if (!coincidencia) {
      erroresGenerales.push(detalle.mensaje);
      continue;
    }
    const numero = Number(coincidencia[1]) + 1;
    if (!erroresPorCorte.has(numero)) erroresPorCorte.set(numero, []);
    erroresPorCorte.get(numero).push(detalle.mensaje);
  }
  const errorDependencias =
    guardar.error?.code === 'CORTE_CON_DEPENDENCIAS' ||
    guardar.error?.code === 'EVALUACION_CON_CALIFICACIONES';

  function construirPayload() {
    return {
      cortes: cortes.map((corte) => ({
        ...(corte.id != null ? { id: corte.id } : {}),
        numero_corte: Number(corte.numero_corte),
        nombre_corte: corte.nombre_corte.trim(),
        ponderacion_corte: Number(corte.ponderacion_corte),
        temas: corte.temas.map((tema, indice) => ({
          ...(tema.id != null ? { id: tema.id } : {}),
          titulo: tema.titulo.trim(),
          descripcion: tema.descripcion.trim() || null,
          orden: indice + 1,
        })),
        evaluaciones: corte.evaluaciones.map((evaluacion) => {
          const tema_ids = [];
          const tema_titulos = [];
          for (const temaKey of evaluacion.tema_keys) {
            const tema = corte.temas.find((item) => item.key === temaKey);
            if (!tema) continue;
            if (tema.id != null) tema_ids.push(tema.id);
            else tema_titulos.push(tema.titulo.trim());
          }
          return {
            ...(evaluacion.id != null ? { id: evaluacion.id } : {}),
            titulo: evaluacion.titulo.trim(),
            ponderacion: Number(evaluacion.ponderacion),
            nota_maxima: Number(evaluacion.nota_maxima),
            tema_ids,
            ...(tema_titulos.length > 0 ? { tema_titulos } : {}),
          };
        }),
      })),
    };
  }

  async function guardarProgramacion() {
    if (!guardable) return;
    const resultado = await guardar.ejecutar(construirPayload());
    if (resultado.ok) {
      setSucio(false);
      notificar('Programación guardada. Las ponderaciones suman 100%.');
      onGuardada?.(resultado.data);
    }
  }

  async function descargarPlantilla() {
    setDescargando(true);
    try {
      await api.programacion.descargarPlantilla(materiaId);
    } catch (error) {
      notificar(mensajeDeError(error), { tono: 'error' });
    } finally {
      setDescargando(false);
    }
  }

  async function importarArchivo() {
    if (!archivo) return;
    const resultado = await importar.ejecutar(archivo);
    if (resultado.ok) {
      setArchivo(null);
      setCortes(normalizarCortes(resultado.data));
      setSucio(false);
      notificar('Programación importada.');
      onGuardada?.(resultado.data);
    }
  }

  function irAImportarProgramacion() {
    const seccion = importacionRef.current;
    if (!seccion) return;
    seccion.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    seccion.focus({ preventScroll: true });
  }

  const errorImportacion = importar.error;
  const detallesImportacion = detallesDeError(errorImportacion)
    .filter((detalle) => detalle.tipo === 'archivo')
    .map(describirDetalleArchivo);

  const bloqueImportacion = (
    <section
      id="importar-programacion"
      ref={importacionRef}
      tabIndex={-1}
      className={styles.importacion}
      aria-label="Importar programación desde Excel"
    >
      <FileDropzone
        etiqueta="Importar programación desde Excel"
        ayuda="Archivo .xlsx con la plantilla de programación (máximo 5 MB)."
        archivo={archivo}
        onArchivo={setArchivo}
        disabled={importar.cargando || soloLectura}
      />
      <div className={styles.accionesImportar}>
        <Button
          variante="secondary"
          iconoIzquierda={Upload}
          onClick={importarArchivo}
          disabled={!archivo || soloLectura}
          cargando={importar.cargando}
        >
          Importar programación
        </Button>
      </div>
      {errorImportacion && (
        <Alert tono="peligro" titulo="No pudimos importar el archivo.">
          {mensajeDeError(errorImportacion)}
          {detallesImportacion.length > 0 && (
            <ul>
              {detallesImportacion.map((detalle, indice) => (
                <li key={indice}>{detalle}</li>
              ))}
            </ul>
          )}
        </Alert>
      )}
    </section>
  );

  if (!cortes) {
    return (
      <div className={styles.editor}>
        <EmptyState
          icono={CalendarRange}
          titulo="Esta materia aún no tiene programación"
          accion={
            <div className={styles.accionesVacias}>
              <Button iconoIzquierda={Plus} onClick={crearInicial} disabled={soloLectura}>
                Crear programación inicial
              </Button>
              <Button
                variante="secondary"
                iconoIzquierda={Upload}
                onClick={irAImportarProgramacion}
              >
                Importar programación (Excel)
              </Button>
              <Button
                variante="secondary"
                iconoIzquierda={Download}
                onClick={descargarPlantilla}
                cargando={descargando}
              >
                Descargar plantilla
              </Button>
            </div>
          }
        >
          Crea una base con 4 cortes del 25% y una evaluación inicial por corte, o importa un archivo
          Excel con la programación completa.
        </EmptyState>
        {bloqueImportacion}
      </div>
    );
  }

  return (
    <div className={styles.editor}>
      <div className={styles.resumen}>
        <div className={styles.sumaTotal}>
          <p className={styles.sumaEtiqueta}>Ponderación de los 4 cortes</p>
          <p
            className={[
              styles.sumaValor,
              faltanteCortes ? styles.sumaInvalida : styles.sumaValida,
            ].join(' ')}
            aria-live="polite"
          >
            {Math.round(totalCortes * 100) / 100} / 100
          </p>
          {faltanteCortes && <p className={styles.sumaAyuda}>{faltanteCortes}</p>}
        </div>
        <div className={styles.acciones}>
          <Button
            variante="secondary"
            tamano="sm"
            iconoIzquierda={Upload}
            onClick={irAImportarProgramacion}
            aria-controls="importar-programacion"
          >
            Añadir/Editar programación
          </Button>
          <Button
            variante="secondary"
            tamano="sm"
            iconoIzquierda={Download}
            onClick={descargarPlantilla}
            cargando={descargando}
          >
            Descargar plantilla
          </Button>
        </div>
      </div>

      {guardar.error && (
        <Alert
          tono="peligro"
          titulo={
            errorDependencias
              ? 'No puedes eliminar un corte o una evaluación con datos asociados.'
              : 'No pudimos guardar la programación.'
          }
        >
          {mensajeDeError(guardar.error)}
          {erroresGenerales.length > 0 && (
            <ul>
              {erroresGenerales.map((mensaje, indice) => (
                <li key={indice}>{mensaje}</li>
              ))}
            </ul>
          )}
        </Alert>
      )}

      <div className={styles.cortes}>
        {cortes.map((corte, indice) => {
          const numero = corte.numero_corte;
          const estaAbierto = abierto === numero;
          const totalEvaluaciones = sumarPonderaciones(corte.evaluaciones, 'ponderacion');
          const ponderacionCorte = Number(corte.ponderacion_corte) || 0;
          const faltanteEvaluaciones = mensajeFaltante(totalEvaluaciones, ponderacionCorte);
          const erroresCorte = erroresPorCorte.get(numero) ?? [];

          return (
            <section key={corte.key} className={styles.corte}>
              <h3 className={styles.corteCabecera}>
                <button
                  type="button"
                  className={styles.acordeonBoton}
                  aria-expanded={estaAbierto}
                  aria-controls={`corte-panel-${numero}`}
                  id={`corte-boton-${numero}`}
                  onClick={() => setAbierto(estaAbierto ? null : numero)}
                >
                  <span className={styles.corteNumero}>Corte {numero}</span>
                  <span className={styles.corteNombre}>
                    {corte.nombre_corte.trim() || 'Sin nombre'}
                  </span>
                  <span className={styles.cortePonderacion}>
                    {corte.ponderacion_corte || '0'}% del curso ·{' '}
                    {faltanteEvaluaciones
                      ? 'evaluaciones incompletas'
                      : `evaluaciones al ${corte.ponderacion_corte || '0'}%`}
                  </span>
                  <ChevronDown
                    size={20}
                    aria-hidden="true"
                    className={[styles.chevron, estaAbierto ? styles.chevronAbierto : '']
                      .filter(Boolean)
                      .join(' ')}
                  />
                </button>
              </h3>
              <div
                id={`corte-panel-${numero}`}
                role="region"
                aria-labelledby={`corte-boton-${numero}`}
                className={[styles.acordeonPanel, estaAbierto ? styles.panelAbierto : '']
                  .filter(Boolean)
                  .join(' ')}
                inert={estaAbierto ? undefined : true}
              >
                <div className={styles.acordeonInterior}>
                  <div className={styles.camposCorte}>
                    <Input
                      label={`Nombre del corte ${numero}`}
                      value={corte.nombre_corte}
                      onChange={(evento) => actualizarCorte(numero, { nombre_corte: evento.target.value })}
                      error={
                        !corte.nombre_corte.trim() ? 'El corte necesita un nombre.' : undefined
                      }
                      disabled={soloLectura}
                    />
                    <Input
                      label={`Ponderación del corte ${numero} (%)`}
                      type="number"
                      inputMode="decimal"
                      min="0"
                      max="100"
                      step="0.01"
                      value={corte.ponderacion_corte}
                      onChange={(evento) =>
                        actualizarCorte(numero, { ponderacion_corte: evento.target.value })
                      }
                      error={
                        !(Number(corte.ponderacion_corte) > 0)
                          ? 'La ponderación debe ser mayor que 0.'
                          : undefined
                      }
                      disabled={soloLectura}
                    />
                  </div>

                  {erroresCorte.length > 0 && (
                    <Alert tono="peligro" titulo={`Revisa el corte ${numero}`}>
                      <ul>
                        {erroresCorte.map((mensaje, i) => (
                          <li key={i}>{mensaje}</li>
                        ))}
                      </ul>
                    </Alert>
                  )}

                  <section className={styles.seccion} aria-label={`Temas del corte ${numero}`}>
                    <div className={styles.seccionCabecera}>
                      <h4 className={styles.seccionTitulo}>Temas</h4>
                      {!soloLectura && (
                        <Button
                          variante="ghost"
                          tamano="sm"
                          iconoIzquierda={Plus}
                          onClick={() => agregarTema(numero)}
                        >
                          Agregar tema
                        </Button>
                      )}
                    </div>
                    {corte.temas.length === 0 ? (
                      <p className={styles.vacio}>
                        Este corte no tiene temas. Agrega temas para asociarlos a las evaluaciones.
                      </p>
                    ) : (
                      <ol className={styles.listaTemas}>
                        {corte.temas.map((tema, indiceTema) => (
                          <li key={tema.key} className={styles.tema}>
                            <div className={styles.temaFila}>
                              <span className={styles.temaOrden}>{indiceTema + 1}</span>
                              <Input
                                label={`Título del tema ${indiceTema + 1}`}
                                value={tema.titulo}
                                onChange={(evento) =>
                                  actualizarTema(numero, tema.key, { titulo: evento.target.value })
                                }
                                error={!tema.titulo.trim() ? 'El tema necesita un título.' : undefined}
                                disabled={soloLectura}
                              />
                              {!soloLectura && (
                                <div className={styles.temaAcciones}>
                                  <IconButton
                                    etiqueta="Subir tema"
                                    icono={ArrowUp}
                                    variante="secondary"
                                    onClick={() => moverTema(numero, tema.key, -1)}
                                    disabled={indiceTema === 0}
                                  />
                                  <IconButton
                                    etiqueta="Bajar tema"
                                    icono={ArrowDown}
                                    variante="secondary"
                                    onClick={() => moverTema(numero, tema.key, 1)}
                                    disabled={indiceTema === corte.temas.length - 1}
                                  />
                                  <IconButton
                                    etiqueta="Eliminar tema"
                                    icono={Trash2}
                                    variante="secondary"
                                    onClick={() => eliminarTema(numero, tema.key)}
                                  />
                                </div>
                              )}
                            </div>
                            <Textarea
                              label={`Descripción del tema ${indiceTema + 1} (opcional)`}
                              value={tema.descripcion}
                              onChange={(evento) =>
                                actualizarTema(numero, tema.key, { descripcion: evento.target.value })
                              }
                              rows={2}
                              disabled={soloLectura}
                            />
                          </li>
                        ))}
                      </ol>
                    )}
                  </section>

                  <section
                    className={styles.seccion}
                    aria-label={`Evaluaciones del corte ${numero}`}
                  >
                    <div className={styles.seccionCabecera}>
                      <h4 className={styles.seccionTitulo}>Evaluaciones</h4>
                      {!soloLectura && (
                        <Button
                          variante="ghost"
                          tamano="sm"
                          iconoIzquierda={Plus}
                          onClick={() => agregarEvaluacion(numero)}
                        >
                          Agregar evaluación
                        </Button>
                      )}
                    </div>
                    <p
                      className={[
                        styles.sumaSeccion,
                        faltanteEvaluaciones ? styles.sumaInvalida : styles.sumaValida,
                      ].join(' ')}
                      aria-live="polite"
                    >
                      Evaluaciones del corte: {Math.round(totalEvaluaciones * 100) / 100} /
                      {' '}{corte.ponderacion_corte || '0'}
                      {faltanteEvaluaciones ? ` · ${faltanteEvaluaciones}` : ''}
                    </p>
                    {corte.evaluaciones.length === 0 ? (
                      <p className={styles.vacio}>Agrega al menos una evaluación en este corte.</p>
                    ) : (
                      <ul className={styles.listaEvaluaciones}>
                        {corte.evaluaciones.map((evaluacion, indiceEvaluacion) => (
                          <li key={evaluacion.key} className={styles.evaluacion}>
                            <div className={styles.evaluacionFila}>
                              <Input
                                label={`Título de la evaluación ${indiceEvaluacion + 1}`}
                                value={evaluacion.titulo}
                                onChange={(evento) =>
                                  actualizarEvaluacion(numero, evaluacion.key, {
                                    titulo: evento.target.value,
                                  })
                                }
                                error={
                                  !evaluacion.titulo.trim()
                                    ? 'Cada evaluación necesita un título.'
                                    : undefined
                                }
                                disabled={soloLectura}
                              />
                              <Input
                                label="Ponderación (% final)"
                                type="number"
                                inputMode="decimal"
                                min="0"
                                max={corte.ponderacion_corte || '100'}
                                step="0.01"
                                value={evaluacion.ponderacion}
                                onChange={(evento) =>
                                  actualizarEvaluacion(numero, evaluacion.key, {
                                    ponderacion: evento.target.value,
                                  })
                                }
                                error={
                                  !(Number(evaluacion.ponderacion) > 0)
                                    ? 'Debe ser mayor que 0.'
                                    : Number(evaluacion.ponderacion) > ponderacionCorte + 0.01
                                      ? `No puede superar la ponderación del corte (${ponderacionCorte}%).`
                                      : undefined
                                }
                                disabled={soloLectura}
                              />
                              <Input
                                label="Nota máxima"
                                type="number"
                                inputMode="decimal"
                                min="0"
                                step="0.01"
                                value={evaluacion.nota_maxima}
                                onChange={(evento) =>
                                  actualizarEvaluacion(numero, evaluacion.key, {
                                    nota_maxima: evento.target.value,
                                  })
                                }
                                error={
                                  !(Number(evaluacion.nota_maxima) > 0)
                                    ? 'Debe ser mayor que 0.'
                                    : undefined
                                }
                                disabled={soloLectura}
                              />
                              {!soloLectura && (
                                <IconButton
                                  etiqueta={`Eliminar evaluación ${evaluacion.titulo || indiceEvaluacion + 1}`}
                                  icono={Trash2}
                                  variante="secondary"
                                  className={styles.botonEliminar}
                                  onClick={() => eliminarEvaluacion(numero, evaluacion.key)}
                                />
                              )}
                            </div>
                            {corte.temas.length > 0 && (
                              <div className={styles.temasEval}>
                                <p className={styles.temasEvalTitulo}>
                                  Temas que evalúa (del mismo corte)
                                </p>
                                <div className={styles.temasEvalLista}>
                                  {corte.temas.map((tema) => {
                                    const idCasilla = `${evaluacion.key}-${tema.key}`;
                                    return (
                                      <label key={tema.key} htmlFor={idCasilla} className={styles.casillaTema}>
                                        <input
                                          id={idCasilla}
                                          type="checkbox"
                                          checked={evaluacion.tema_keys.includes(tema.key)}
                                          onChange={() =>
                                            alternarTemaEvaluacion(numero, evaluacion.key, tema.key)
                                          }
                                          disabled={soloLectura}
                                        />
                                        <span>{tema.titulo.trim() || 'Tema sin título'}</span>
                                      </label>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                </div>
              </div>
            </section>
          );
        })}
      </div>

      {bloqueImportacion}

      {!soloLectura && (
        <BarraGuardado
          pendientes={sucio ? 1 : 0}
          onGuardar={guardarProgramacion}
          onDescartar={descartar}
          guardando={guardar.cargando}
          deshabilitarGuardar={!guardable}
          texto="cambio sin guardar"
          textoGuardar="Guardar programación"
        />
      )}
    </div>
  );
}
