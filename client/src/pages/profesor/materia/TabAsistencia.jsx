import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { CalendarDays, Download, Upload, Users } from 'lucide-react';
import { ControlAsistencia } from '../../../components/dominio/ControlAsistencia.jsx';
import { useAppShell } from '../../../components/layout/AppShell.jsx';
import { Alert } from '../../../components/ui/Alert.jsx';
import { BarraGuardado } from '../../../components/ui/BarraGuardado.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import { Checkbox } from '../../../components/ui/Checkbox.jsx';
import { EmptyState } from '../../../components/ui/EmptyState.jsx';
import { ErrorState } from '../../../components/ui/ErrorState.jsx';
import { FileDropzone } from '../../../components/ui/FileDropzone.jsx';
import { Input } from '../../../components/ui/Input.jsx';
import { Modal } from '../../../components/ui/Modal.jsx';
import { Skeleton } from '../../../components/ui/Skeleton.jsx';
import { Tabla } from '../../../components/ui/Tabla.jsx';
import { useToast } from '../../../context/ToastContext.jsx';
import { useResource } from '../../../hooks/useResource.js';
import { api } from '../../../services/api.js';
import {
  describirDetalleArchivo,
  detallesDeError,
  mensajeDeError,
} from '../../../services/codigosError.js';
import { fechaLocalISO, formatearFechaCorta } from '../../../services/formato.js';
import estilos from '../../../styles/paginas.module.css';

const PATRON_FECHA = /^\d{4}-\d{2}-\d{2}$/;

function componerFilas(estudiantes, asistencias) {
  const registros = new Map(
    (asistencias ?? []).map((registro) => [registro.inscripcion_id, registro]),
  );
  return (estudiantes ?? []).map((estudiante) => {
    const registro = registros.get(estudiante.inscripcion_id);
    return {
      inscripcion_id: estudiante.inscripcion_id,
      nombre: estudiante.nombre,
      cedula: estudiante.cedula,
      estado: registro?.estado ?? 'presente',
      alerta_manual_asistencia: Boolean(registro?.alerta_manual_asistencia),
      corte_id: registro?.corte_id ?? null,
      guardada: Boolean(registro),
    };
  });
}

function borradorDesdeFilas(filas) {
  const mapa = {};
  for (const fila of filas) {
    mapa[fila.inscripcion_id] = {
      estado: fila.estado,
      alerta_manual_asistencia: fila.alerta_manual_asistencia,
    };
  }
  return mapa;
}

export function TabAsistencia({ materia }) {
  const { refrescarContadores } = useAppShell();
  const { notificar } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const fechaParam = searchParams.get('fecha');
  const fechaActiva = fechaParam && PATRON_FECHA.test(fechaParam) ? fechaParam : fechaLocalISO();

  const {
    data,
    cargando,
    error,
    recargar,
  } = useResource(async (signal) => {
    const [estudiantes, asistencias] = await Promise.all([
      api.materias.estudiantes(materia.id, { signal }),
      api.asistencias.listar(materia.id, { fecha: fechaActiva }, { signal }),
    ]);
    return { estudiantes, asistencias };
  }, [materia.id, fechaActiva]);

  const filasBase = useMemo(
    () => componerFilas(data?.estudiantes, data?.asistencias),
    [data],
  );

  const [borrador, setBorrador] = useState({});
  const [guardando, setGuardando] = useState(false);
  const [errorGuardado, setErrorGuardado] = useState(null);
  const [descargando, setDescargando] = useState(false);

  const [modalImportar, setModalImportar] = useState(false);
  const [archivo, setArchivo] = useState(null);
  const [importando, setImportando] = useState(false);
  const [errorImportacion, setErrorImportacion] = useState(null);
  const [resultadoImportacion, setResultadoImportacion] = useState(null);

  useEffect(() => {
    setBorrador(borradorDesdeFilas(filasBase));
    setErrorGuardado(null);
  }, [filasBase]);

  useEffect(() => {
    setResultadoImportacion(null);
    setErrorImportacion(null);
  }, [fechaActiva]);

  function valorFila(fila) {
    return borrador[fila.inscripcion_id] ?? {
      estado: fila.estado,
      alerta_manual_asistencia: fila.alerta_manual_asistencia,
    };
  }

  const pendientes = filasBase.filter((fila) => {
    const actual = borrador[fila.inscripcion_id];
    if (!actual) return false;
    return (
      actual.estado !== fila.estado ||
      Boolean(actual.alerta_manual_asistencia) !== Boolean(fila.alerta_manual_asistencia)
    );
  }).length;

  function cambiarEstado(fila, estado) {
    setBorrador((previo) => {
      const actual = previo[fila.inscripcion_id] ?? {
        estado: fila.estado,
        alerta_manual_asistencia: fila.alerta_manual_asistencia,
      };
      return { ...previo, [fila.inscripcion_id]: { ...actual, estado } };
    });
  }

  function cambiarAlerta(fila, marcada) {
    setBorrador((previo) => {
      const actual = previo[fila.inscripcion_id] ?? {
        estado: fila.estado,
        alerta_manual_asistencia: fila.alerta_manual_asistencia,
      };
      return {
        ...previo,
        [fila.inscripcion_id]: { ...actual, alerta_manual_asistencia: marcada },
      };
    });
  }

  function descartar() {
    setBorrador(borradorDesdeFilas(filasBase));
    setErrorGuardado(null);
  }

  function cambiarFecha(nueva) {
    if (pendientes > 0 || guardando) return;
    const siguientes = new URLSearchParams(searchParams);
    if (nueva) siguientes.set('fecha', nueva);
    else siguientes.delete('fecha');
    setSearchParams(siguientes);
  }

  async function guardarAsistencia() {
    if (guardando || filasBase.length === 0) return;
    const items = filasBase.map((fila) => {
      const actual = valorFila(fila);
      return {
        inscripcion_id: fila.inscripcion_id,
        fecha: fechaActiva,
        estado: actual.estado,
        corte_id: fila.corte_id ?? null,
        alerta_manual_asistencia: Boolean(actual.alerta_manual_asistencia),
      };
    });

    setGuardando(true);
    setErrorGuardado(null);
    try {
      const respuesta = await api.asistencias.guardar(materia.id, items);
      const actualizadas = Number(respuesta?.actualizadas ?? items.length);
      const tutorias = Number(respuesta?.riesgo?.tutoriasCreadas) || 0;
      const alertas = Number(respuesta?.riesgo?.alertasCreadas) || 0;
      let mensaje = `Asistencia guardada para el ${formatearFechaCorta(fechaActiva)}.`;
      if (tutorias > 0 || alertas > 0) {
        mensaje += ` Se sugirieron ${tutorias} tutorías y ${alertas} alertas.`;
        refrescarContadores();
      }
      notificar(mensaje);
      if (actualizadas === 0) recargar();
      else recargar();
    } catch (err) {
      setErrorGuardado(err);
    } finally {
      setGuardando(false);
    }
  }

  async function descargarPlantilla() {
    setDescargando(true);
    try {
      await api.asistencias.descargarPlantilla(materia.id);
    } catch (err) {
      notificar(mensajeDeError(err), { tono: 'error' });
    } finally {
      setDescargando(false);
    }
  }

  function abrirImportar() {
    setArchivo(null);
    setErrorImportacion(null);
    setModalImportar(true);
  }

  async function importarArchivo() {
    if (!archivo || importando) return;
    setImportando(true);
    setErrorImportacion(null);
    try {
      const respuesta = await api.asistencias.importar(materia.id, archivo);
      setModalImportar(false);
      setArchivo(null);
      setResultadoImportacion(respuesta);
      const tutorias = Number(respuesta?.riesgo?.tutoriasCreadas) || 0;
      const alertas = Number(respuesta?.riesgo?.alertasCreadas) || 0;
      if (tutorias > 0 || alertas > 0) refrescarContadores();
      recargar();
    } catch (err) {
      setErrorImportacion(err);
    } finally {
      setImportando(false);
    }
  }

  if (cargando && !data) {
    return (
      <div className="pila" aria-busy="true">
        <span className="solo-lectores">Cargando la asistencia…</span>
        <Skeleton variante="bloque" />
        <Skeleton variante="bloque" />
        <Skeleton variante="bloque" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <ErrorState
        error={error}
        titulo="No pudimos cargar la asistencia de esta fecha."
        onReintentar={recargar}
      />
    );
  }

  const estudiantes = data?.estudiantes ?? [];

  if (estudiantes.length === 0) {
    return (
      <EmptyState
        icono={Users}
        titulo="Aún no hay estudiantes inscritos"
        accion={
          <Button
            onClick={() => {
              const siguientes = new URLSearchParams(searchParams);
              siguientes.set('tab', 'estudiantes');
              setSearchParams(siguientes);
            }}
          >
            Ir a Estudiantes
          </Button>
        }
      >
        Inscríbelos para registrar asistencia.
      </EmptyState>
    );
  }

  const columnas = [
    { clave: 'estudiante', encabezado: 'Estudiante' },
    { clave: 'estado', encabezado: 'Estado' },
    { clave: 'alerta', encabezado: 'Alerta manual' },
  ];

  function renderCelda(fila, clave) {
    if (clave === 'estudiante') {
      return (
        <span className={estilos.celdaPrincipal}>
          <strong>{fila.nombre}</strong>
          <span className={estilos.celdaSecundaria}>{fila.cedula}</span>
        </span>
      );
    }
    if (clave === 'estado') {
      const actual = valorFila(fila);
      return (
        <ControlAsistencia
          valor={actual.estado}
          etiqueta={fila.nombre}
          onCambiar={(estado) => cambiarEstado(fila, estado)}
          disabled={guardando}
        />
      );
    }
    if (clave === 'alerta') {
      const actual = valorFila(fila);
      return (
        <Checkbox
          label="Alerta manual"
          aria-label={`Marcar alerta manual para ${fila.nombre}`}
          checked={Boolean(actual.alerta_manual_asistencia)}
          onChange={(evento) => cambiarAlerta(fila, evento.target.checked)}
          disabled={guardando}
        />
      );
    }
    return null;
  }

  const detallesImportacion = detallesDeError(errorImportacion)
    .filter((detalle) => detalle.tipo === 'archivo')
    .map(describirDetalleArchivo);
  const visiblesImportacion = detallesImportacion.slice(0, 8);
  const restantesImportacion = detallesImportacion.length - visiblesImportacion.length;

  return (
    <div className="pila">
      <div className={estilos.barra}>
        <div className={estilos.barraCrece}>
          <Input
            label="Fecha"
            type="date"
            value={fechaActiva}
            onChange={(evento) => cambiarFecha(evento.target.value)}
            disabled={pendientes > 0 || guardando}
            hint={
              pendientes > 0
                ? 'Guarda o descarta los cambios antes de cambiar de fecha.'
                : undefined
            }
          />
        </div>
        <Button
          variante="secondary"
          iconoIzquierda={Download}
          onClick={descargarPlantilla}
          cargando={descargando}
        >
          Descargar plantilla
        </Button>
        <Button variante="secondary" iconoIzquierda={Upload} onClick={abrirImportar}>
          Importar Excel
        </Button>
        <Button iconoIzquierda={CalendarDays} onClick={guardarAsistencia} cargando={guardando}>
          Guardar asistencia
        </Button>
      </div>

      {resultadoImportacion && (
        <Alert tono="ok" titulo="Importación completada.">
          Se procesaron {resultadoImportacion.filasProcesadas} filas (
          {resultadoImportacion.preCargados} pre-cargados) y se actualizaron{' '}
          {resultadoImportacion.asistenciasActualizadas} asistencias.
          {((Number(resultadoImportacion.riesgo?.tutoriasCreadas) || 0) > 0 ||
            (Number(resultadoImportacion.riesgo?.alertasCreadas) || 0) > 0) &&
            ` Se sugirieron ${Number(resultadoImportacion.riesgo?.tutoriasCreadas) || 0} tutorías y ${
              Number(resultadoImportacion.riesgo?.alertasCreadas) || 0
            } alertas.`}
        </Alert>
      )}

      {errorGuardado && (
        <Alert tono="peligro" titulo="No pudimos guardar la asistencia.">
          {mensajeDeError(errorGuardado)}
        </Alert>
      )}

      <Tabla
        etiqueta={`Asistencia del ${formatearFechaCorta(fechaActiva)}`}
        columnas={columnas}
        filas={filasBase}
        claveFila={(fila) => fila.inscripcion_id}
        renderCelda={renderCelda}
      />

      <p className={estilos.ayuda}>
        Todos los estudiantes se asumen presentes por defecto. Cambia a Ausente o Justificado
        solo a quienes corresponda y guarda la asistencia para registrar el día.
      </p>

      <BarraGuardado
        pendientes={pendientes}
        onGuardar={guardarAsistencia}
        onDescartar={descartar}
        guardando={guardando}
        texto={pendientes === 1 ? 'cambio sin guardar' : 'cambios sin guardar'}
      />

      <Modal
        abierto={modalImportar}
        titulo="Importar asistencia desde Excel"
        descripcion="Usa la plantilla de asistencia. No cambies los encabezados."
        onCerrar={importando ? () => {} : () => setModalImportar(false)}
      >
        <div className="pila">
          <FileDropzone
            etiqueta="Archivo de asistencia"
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
                  {restantesImportacion > 0 && <li>y {restantesImportacion} errores más</li>}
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
