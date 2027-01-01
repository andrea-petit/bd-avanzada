import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Download, Upload, Users } from 'lucide-react';
import { HojaNotas, claveNota } from '../../../components/dominio/HojaNotas.jsx';
import { useAppShell } from '../../../components/layout/AppShell.jsx';
import { Alert } from '../../../components/ui/Alert.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import { EmptyState } from '../../../components/ui/EmptyState.jsx';
import { ErrorState } from '../../../components/ui/ErrorState.jsx';
import { FileDropzone } from '../../../components/ui/FileDropzone.jsx';
import { Modal } from '../../../components/ui/Modal.jsx';
import { Select } from '../../../components/ui/Select.jsx';
import { Skeleton } from '../../../components/ui/Skeleton.jsx';
import { useToast } from '../../../context/ToastContext.jsx';
import { useResource } from '../../../hooks/useResource.js';
import { useUnsavedChanges } from '../../../hooks/useUnsavedChanges.js';
import { api } from '../../../services/api.js';
import {
  describirDetalleArchivo,
  detallesDeError,
  mensajeDeError,
} from '../../../services/codigosError.js';
import { normalizarNumero, validarNota } from '../../../services/validaciones.js';
import estilos from '../../../styles/paginas.module.css';

export function TabNotas({ materia }) {
  const { refrescarContadores } = useAppShell();
  const { notificar } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const {
    data: programacion,
    cargando: cargandoProg,
    error: errorProg,
    recargar: recargarProg,
  } = useResource((signal) => api.programacion.obtener(materia.id, { signal }), [materia.id]);

  const cortes = useMemo(() => {
    const lista = Array.isArray(programacion?.cortes) ? programacion.cortes : [];
    return [...lista]
      .filter((corte) => corte.id != null)
      .sort((a, b) => Number(a.numero_corte) - Number(b.numero_corte));
  }, [programacion]);

  const corteParam = searchParams.get('corte');
  const corteActivo =
    cortes.find((corte) => String(corte.id) === corteParam) ??
    cortes.find((corte) => String(corte.numero_corte) === corteParam) ??
    cortes[0] ??
    null;

  const {
    data: matriz,
    cargando: cargandoMatriz,
    error: errorMatriz,
    recargar: recargarMatriz,
  } = useResource(
    (signal) => api.notas.obtener(materia.id, corteActivo.id, { signal }),
    [materia.id, corteActivo?.id],
    { habilitado: Boolean(corteActivo?.id) },
  );

  const evaluaciones = useMemo(
    () =>
      [...(matriz?.evaluaciones ?? [])].sort((a, b) => Number(a.id) - Number(b.id)),
    [matriz],
  );
  const estudiantes = matriz?.estudiantes ?? [];

  const original = useMemo(() => {
    const mapa = {};
    for (const estudiante of estudiantes) {
      for (const evaluacion of estudiante.evaluaciones ?? []) {
        mapa[claveNota(estudiante.inscripcion_id, evaluacion.evaluacion_id)] =
          evaluacion.calificacion_obtenida ?? null;
      }
    }
    return mapa;
  }, [estudiantes]);

  const [valores, setValores] = useState({});
  const [errores, setErrores] = useState({});
  const [guardando, setGuardando] = useState(false);
  const [errorGuardado, setErrorGuardado] = useState(null);
  const [descargando, setDescargando] = useState(false);
  const [descargandoPdf, setDescargandoPdf] = useState(false);

  const [modalImportar, setModalImportar] = useState(false);
  const [archivo, setArchivo] = useState(null);
  const [importando, setImportando] = useState(false);
  const [errorImportacion, setErrorImportacion] = useState(null);
  const [resultadoImportacion, setResultadoImportacion] = useState(null);

  const [modalActa, setModalActa] = useState(false);
  const [archivoActa, setArchivoActa] = useState(null);
  const [importandoActa, setImportandoActa] = useState(false);
  const [errorActa, setErrorActa] = useState(null);
  const [resultadoActa, setResultadoActa] = useState(null);

  useEffect(() => {
    setValores({});
    setErrores({});
    setErrorGuardado(null);
  }, [matriz]);

  useEffect(() => {
    setResultadoImportacion(null);
    setErrorImportacion(null);
  }, [corteActivo?.id]);

  function textoDeCelda(clave) {
    if (valores[clave] !== undefined) return valores[clave];
    const orig = original[clave];
    return orig != null ? String(orig) : '';
  }

  function calcularSucias() {
    const sucias = [];
    for (const estudiante of estudiantes) {
      for (const evaluacion of evaluaciones) {
        const clave = claveNota(estudiante.inscripcion_id, evaluacion.id);
        const orig = original[clave] ?? null;
        const texto = textoDeCelda(clave);
        if (normalizarNumero(texto) !== orig) {
          sucias.push({
            clave,
            texto,
            orig,
            evaluacion,
            inscripcion_id: estudiante.inscripcion_id,
          });
        }
      }
    }
    return sucias;
  }

  const pendientes = calcularSucias().length;
  useUnsavedChanges(pendientes > 0);

  function cambiarCelda(clave, texto) {
    setValores((previos) => ({ ...previos, [clave]: texto }));
    setErrores((previos) => {
      if (!previos[clave]) return previos;
      const copia = { ...previos };
      delete copia[clave];
      return copia;
    });
  }

  function validarCelda(clave) {
    const evaluacionId = Number(clave.split(':')[1]);
    const evaluacion = evaluaciones.find((item) => item.id === evaluacionId);
    if (!evaluacion) return;
    const mensaje = validarNota(textoDeCelda(clave), evaluacion.nota_maxima);
    setErrores((previos) => {
      const copia = { ...previos };
      if (mensaje) copia[clave] = mensaje;
      else delete copia[clave];
      return copia;
    });
  }

  function descartar() {
    setValores({});
    setErrores({});
    setErrorGuardado(null);
  }

  async function guardarNotas() {
    if (guardando || !corteActivo) return;
    const sucias = calcularSucias();
    if (sucias.length === 0) return;

    const nuevosErrores = {};
    const items = [];
    for (const celda of sucias) {
      const mensaje = validarNota(celda.texto, celda.evaluacion.nota_maxima);
      if (mensaje) {
        nuevosErrores[celda.clave] = mensaje;
      } else {
        items.push({
          inscripcion_id: celda.inscripcion_id,
          evaluacion_id: celda.evaluacion.id,
          calificacion_obtenida: normalizarNumero(celda.texto),
        });
      }
    }
    setErrores(nuevosErrores);
    if (Object.keys(nuevosErrores).length > 0) return;

    setGuardando(true);
    setErrorGuardado(null);
    try {
      const respuesta = await api.notas.guardar(materia.id, corteActivo.id, items);
      setValores({});
      setErrores({});
      const actualizadas = Number(respuesta?.actualizadas ?? items.length);
      const eliminadas = Number(respuesta?.eliminadas ?? 0);
      const guardadas = Math.max(0, actualizadas - eliminadas);
      const tutorias = Number(respuesta?.riesgo?.tutoriasCreadas) || 0;
      const alertas = Number(respuesta?.riesgo?.alertasCreadas) || 0;
      let mensaje;
      if (eliminadas > 0 && guardadas === 0) {
        mensaje = `Borramos ${eliminadas} ${eliminadas === 1 ? 'nota' : 'notas'}.`;
      } else if (eliminadas > 0) {
        mensaje = `Guardamos ${guardadas} ${guardadas === 1 ? 'nota' : 'notas'} y borramos ${eliminadas} ${eliminadas === 1 ? 'nota' : 'notas'}.`;
      } else {
        mensaje = `Guardamos ${actualizadas} ${actualizadas === 1 ? 'nota' : 'notas'}.`;
      }
      if (tutorias > 0 || alertas > 0) {
        mensaje += ` Se sugirieron ${tutorias} tutorías y ${alertas} alertas.`;
        refrescarContadores();
      }
      notificar(mensaje);
      recargarMatriz();
    } catch (err) {
      setErrorGuardado(mensajeDeError(err));
    } finally {
      setGuardando(false);
    }
  }

  async function descargarPlantilla() {
    if (!corteActivo) return;
    setDescargando(true);
    try {
      await api.notas.descargarPlantilla(materia.id, corteActivo.id);
    } catch (err) {
      notificar(mensajeDeError(err), { tono: 'error' });
    } finally {
      setDescargando(false);
    }
  }

  async function descargarPdf() {
    if (!corteActivo) return;
    setDescargandoPdf(true);
    try {
      await api.notas.descargarPdf(materia.id, corteActivo.id);
    } catch (err) {
      notificar(mensajeDeError(err), { tono: 'error' });
    } finally {
      setDescargandoPdf(false);
    }
  }

  function abrirImportar() {
    setArchivo(null);
    setErrorImportacion(null);
    setModalImportar(true);
  }

  async function importarArchivo() {
    if (!archivo || importando || !corteActivo) return;
    setImportando(true);
    setErrorImportacion(null);
    try {
      const respuesta = await api.notas.importar(materia.id, corteActivo.id, archivo);
      setModalImportar(false);
      setArchivo(null);
      setResultadoImportacion(respuesta);
      const tutorias = Number(respuesta?.riesgo?.tutoriasCreadas) || 0;
      const alertas = Number(respuesta?.riesgo?.alertasCreadas) || 0;
      if (tutorias > 0 || alertas > 0) refrescarContadores();
      recargarMatriz();
    } catch (err) {
      setErrorImportacion(err);
    } finally {
      setImportando(false);
    }
  }

  function abrirImportarActa() {
    setArchivoActa(null);
    setErrorActa(null);
    setModalActa(true);
  }

  async function importarActaArchivo() {
    if (!archivoActa || importandoActa) return;
    setImportandoActa(true);
    setErrorActa(null);
    try {
      const respuesta = await api.notas.importarActa(materia.id, archivoActa);
      setModalActa(false);
      setArchivoActa(null);
      setResultadoActa(respuesta);
      const tutorias = Number(respuesta?.riesgo?.tutoriasCreadas) || 0;
      const alertas = Number(respuesta?.riesgo?.alertasCreadas) || 0;
      if (tutorias > 0 || alertas > 0) refrescarContadores();
      recargarProg();
      recargarMatriz();
    } catch (err) {
      setErrorActa(err);
    } finally {
      setImportandoActa(false);
    }
  }

  function irAPestana(tab) {
    const siguientes = new URLSearchParams(searchParams);
    siguientes.set('tab', tab);
    setSearchParams(siguientes);
  }

  if (cargandoProg && !programacion) {
    return (
      <div className="pila" aria-busy="true">
        <span className="solo-lectores">Cargando las notas…</span>
        <Skeleton variante="bloque" />
        <Skeleton variante="bloque" />
      </div>
    );
  }

  if (errorProg && !programacion) {
    return (
      <ErrorState
        error={errorProg}
        titulo="No pudimos cargar las notas de este corte."
        onReintentar={recargarProg}
      />
    );
  }

  if (cortes.length === 0) {
    return (
      <EmptyState
        icono={Users}
        titulo="Esta materia aún no tiene cortes"
        accion={
          <Button onClick={() => irAPestana('programacion')}>Ir a Programación</Button>
        }
      >
        Configura la programación para cargar notas.
      </EmptyState>
    );
  }

  if (!corteActivo) return null;

  if (cargandoMatriz && !matriz) {
    return (
      <div className="pila" aria-busy="true">
        <span className="solo-lectores">Cargando las notas…</span>
        <Skeleton variante="bloque" />
        <Skeleton variante="bloque" />
      </div>
    );
  }

  if (errorMatriz && !matriz) {
    return (
      <ErrorState
        error={errorMatriz}
        titulo="No pudimos cargar las notas de este corte."
        onReintentar={recargarMatriz}
      />
    );
  }

  const sinNotas =
    estudiantes.length > 0 &&
    estudiantes.every((estudiante) => (estudiante.evaluaciones_calificadas ?? 0) === 0);

  const detallesImportacion = detallesDeError(errorImportacion)
    .filter((detalle) => detalle.tipo === 'archivo')
    .map(describirDetalleArchivo);
  const visiblesImportacion = detallesImportacion.slice(0, 8);
  const restantesImportacion = detallesImportacion.length - visiblesImportacion.length;
  const detallesActa = detallesDeError(errorActa)
    .filter((detalle) => detalle.tipo === 'archivo')
    .map(describirDetalleArchivo);
  const visiblesActa = detallesActa.slice(0, 8);
  const restantesActa = detallesActa.length - visiblesActa.length;

  return (
    <div className="pila">
      <div className={estilos.barra}>
        <div className={estilos.barraCrece}>
          <Select
            label="Corte"
            value={String(corteActivo.id)}
            onChange={(evento) => {
              const siguientes = new URLSearchParams(searchParams);
              siguientes.set('corte', evento.target.value);
              setSearchParams(siguientes);
            }}
            disabled={guardando}
          >
            {cortes.map((corte) => (
              <option key={corte.id} value={corte.id}>
                Corte {corte.numero_corte}: {corte.nombre_corte} ({corte.ponderacion_corte}%)
              </option>
            ))}
          </Select>
        </div>
        <Button
          variante="secondary"
          iconoIzquierda={Download}
          onClick={descargarPlantilla}
          cargando={descargando}
        >
          Descargar plantilla
        </Button>
        <Button
          variante="secondary"
          iconoIzquierda={Download}
          onClick={descargarPdf}
          cargando={descargandoPdf}
        >
          Descargar PDF
        </Button>
        <Button variante="secondary" iconoIzquierda={Upload} onClick={abrirImportar}>
          Importar Excel
        </Button>
        <Button variante="secondary" iconoIzquierda={Upload} onClick={abrirImportarActa}>
          Importar acta (Excel)
        </Button>
      </div>

      {resultadoActa && (
        <Alert tono="ok" titulo="Acta de notas importada.">
          Se importaron {resultadoActa.notasImportadas} notas en{' '}
          {resultadoActa.porCorte?.length ?? 4} cortes (
          {resultadoActa.estudiantesNuevos ?? 0} estudiantes nuevos,{' '}
          {resultadoActa.inscripcionesCreadas ?? 0} inscripciones creadas).
          {Array.isArray(resultadoActa.advertencias) && resultadoActa.advertencias.length > 0 ? (
            <ul className={estilos.listaSimple}>
              {resultadoActa.advertencias.map((advertencia, indice) => (
                <li key={indice}>{advertencia}</li>
              ))}
            </ul>
          ) : null}
        </Alert>
      )}

      {resultadoImportacion && (
        <Alert tono="ok" titulo="Importación completada.">
          Se procesaron {resultadoImportacion.estudiantesProcesados} estudiantes (
          {resultadoImportacion.preCargados} pre-cargados) y se actualizaron{' '}
          {resultadoImportacion.notasActualizadas} notas.
          {((Number(resultadoImportacion.riesgo?.tutoriasCreadas) || 0) > 0 ||
            (Number(resultadoImportacion.riesgo?.alertasCreadas) || 0) > 0) &&
            ` Se sugirieron ${Number(resultadoImportacion.riesgo?.tutoriasCreadas) || 0} tutorías y ${
              Number(resultadoImportacion.riesgo?.alertasCreadas) || 0
            } alertas.`}
        </Alert>
      )}

      {estudiantes.length === 0 ? (
        <EmptyState
          icono={Users}
          titulo="Aún no hay estudiantes inscritos"
          accion={<Button onClick={() => irAPestana('estudiantes')}>Ir a Estudiantes</Button>}
        >
          Inscríbelos en la pestaña Estudiantes para cargar notas.
        </EmptyState>
      ) : (
        <>
          {sinNotas && (
            <Alert tono="info">
              Aún no hay notas en este corte. Descarga la plantilla, importa un Excel o escribe
              la primera calificación directamente en la tabla.
            </Alert>
          )}
          <HojaNotas
            materia={matriz?.materia ?? materia}
            corte={matriz?.corte ?? corteActivo}
            evaluaciones={evaluaciones}
            estudiantes={estudiantes}
            valores={valores}
            errores={errores}
            onCambiar={cambiarCelda}
            onBlur={validarCelda}
            pendientes={pendientes}
            onGuardar={guardarNotas}
            onDescartar={descartar}
            guardando={guardando}
            errorGuardado={errorGuardado}
            disabled={guardando || cargandoMatriz}
          />
        </>
      )}

      <Modal
        abierto={modalActa}
        titulo="Importar acta provisional de notas"
        descripcion="Sube el acta de evaluación con los 4 cortes. Se procesarán todos los cortes y se respetarán sus ponderaciones."
        onCerrar={importandoActa ? () => {} : () => setModalActa(false)}
      >
        <div className="pila">
          <FileDropzone
            etiqueta="Acta de notas (Excel)"
            ayuda="Archivo .xlsx de hasta 5 MB con el acta provisional de los 4 cortes."
            accept=".xlsx"
            maxMB={5}
            archivo={archivoActa}
            onArchivo={setArchivoActa}
            disabled={importandoActa}
          />
          {errorActa && (
            <Alert tono="peligro" titulo="No pudimos importar el acta.">
              {visiblesActa.length > 0 ? (
                <ul className={estilos.listaSimple}>
                  {visiblesActa.map((detalle, indice) => (
                    <li key={indice}>{detalle}</li>
                  ))}
                  {restantesActa > 0 && <li>y {restantesActa} errores más</li>}
                </ul>
              ) : (
                mensajeDeError(errorActa)
              )}
            </Alert>
          )}
          <div className={estilos.modalPie}>
            <Button
              variante="secondary"
              onClick={() => setModalActa(false)}
              disabled={importandoActa}
            >
              Cancelar
            </Button>
            <Button onClick={importarActaArchivo} disabled={!archivoActa} cargando={importandoActa}>
              Importar acta
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        abierto={modalImportar}
        titulo="Importar notas desde Excel"
        descripcion="Usa la plantilla del corte. No cambies los encabezados."
        onCerrar={importando ? () => {} : () => setModalImportar(false)}
      >
        <div className="pila">
          <FileDropzone
            etiqueta="Archivo de notas"
            ayuda="Archivo .xlsx de hasta 5 MB."
            accept=".xlsx"
            maxMB={5}
            archivo={archivo}
            onArchivo={setArchivo}
            disabled={importando}
          />
          {errorImportacion && (
            <Alert tono="peligro" titulo="No pudimos importar el archivo.">
              {visiblesImportacion.length > 0 ? (
                <ul className={estilos.listaSimple}>
                  {visiblesImportacion.map((detalle, indice) => (
                    <li key={indice}>{detalle}</li>
                  ))}
                  {restantesImportacion > 0 && (
                    <li>y {restantesImportacion} errores más</li>
                  )}
                </ul>
              ) : (
                mensajeDeError(errorImportacion)
              )}
            </Alert>
          )}
          <div className={estilos.modalPie}>
            <Button
              variante="secondary"
              onClick={() => setModalImportar(false)}
              disabled={importando}
            >
              Cancelar
            </Button>
            <Button onClick={importarArchivo} disabled={!archivo} cargando={importando}>
              Importar archivo
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
