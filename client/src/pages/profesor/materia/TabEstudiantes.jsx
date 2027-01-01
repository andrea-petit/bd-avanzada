import { useState } from 'react';
import { Upload, UserPlus, Users } from 'lucide-react';
import { ESTADO_CUENTA, etiquetaDe } from '../../../components/dominio/etiquetas.js';
import { Alert } from '../../../components/ui/Alert.jsx';
import { Badge } from '../../../components/ui/Badge.jsx';
import { Button } from '../../../components/ui/Button.jsx';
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
  erroresDeCampos,
  mensajeDeError,
} from '../../../services/codigosError.js';
import { formatearNota, formatearPorcentaje } from '../../../services/formato.js';
import estilos from '../../../styles/paginas.module.css';

const VALORES_INICIALES = { cedula: '', nombre: '' };

export function TabEstudiantes({ materia }) {
  const { notificar } = useToast();
  const { data: estudiantes, cargando, error, recargar } = useResource(
    (signal) => api.materias.estudiantes(materia.id, { signal }),
    [materia.id],
  );
  const [modalAbierto, setModalAbierto] = useState(false);
  const [valores, setValores] = useState(VALORES_INICIALES);
  const [errores, setErrores] = useState({});
  const [errorServidor, setErrorServidor] = useState(null);
  const [guardando, setGuardando] = useState(false);

  const [modalImportar, setModalImportar] = useState(false);
  const [archivo, setArchivo] = useState(null);
  const [importando, setImportando] = useState(false);
  const [errorImportacion, setErrorImportacion] = useState(null);
  const [resultadoImportacion, setResultadoImportacion] = useState(null);

  function abrirModal() {
    setValores(VALORES_INICIALES);
    setErrores({});
    setErrorServidor(null);
    setModalAbierto(true);
  }

  function cambiar(campo, valor) {
    setValores((previos) => ({ ...previos, [campo]: valor }));
  }

  async function inscribir(evento) {
    evento.preventDefault();
    if (guardando) return;
    const nuevos = {};
    if (!valores.cedula.trim()) nuevos.cedula = 'Escribe la cédula.';
    if (!valores.nombre.trim()) nuevos.nombre = 'Escribe el nombre.';
    setErrores(nuevos);
    if (Object.keys(nuevos).length > 0) return;

    setGuardando(true);
    setErrorServidor(null);
    try {
      await api.materias.inscribir(materia.id, {
        cedula: valores.cedula.trim(),
        nombre: valores.nombre.trim(),
      });
      setModalAbierto(false);
      notificar('Estudiante inscrito. Queda pendiente hasta que active su cuenta.');
      recargar();
    } catch (err) {
      setErrorServidor(err);
      setErrores(erroresDeCampos(err));
    } finally {
      setGuardando(false);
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
      const respuesta = await api.materias.importarInscripciones(materia.id, archivo);
      setModalImportar(false);
      setArchivo(null);
      setResultadoImportacion(respuesta);
      notificar('Lista de inscripción importada correctamente.');
      recargar();
    } catch (err) {
      setErrorImportacion(err);
    } finally {
      setImportando(false);
    }
  }

  if (cargando && !estudiantes) {
    return (
      <div className="pila" aria-busy="true">
        <span className="solo-lectores">Cargando la nómina…</span>
        <Skeleton variante="bloque" />
        <Skeleton variante="bloque" />
        <Skeleton variante="bloque" />
      </div>
    );
  }

  if (error && !estudiantes) {
    return (
      <ErrorState
        error={error}
        titulo="No pudimos cargar la nómina."
        onReintentar={recargar}
      />
    );
  }

  const lista = estudiantes ?? [];
  const detallesImportacion = detallesDeError(errorImportacion)
    .filter((detalle) => detalle.tipo === 'archivo')
    .map(describirDetalleArchivo);
  const visiblesImportacion = detallesImportacion.slice(0, 8);
  const restantesImportacion = detallesImportacion.length - visiblesImportacion.length;
  const columnas = [
    { clave: 'estudiante', encabezado: 'Estudiante' },
    { clave: 'correo', encabezado: 'Correo' },
    { clave: 'estado', encabezado: 'Estado' },
    { clave: 'promedio', encabezado: 'Promedio', alineacion: 'derecha' },
    { clave: 'asistencia', encabezado: 'Asistencia', alineacion: 'derecha' },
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
    if (clave === 'correo') {
      return fila.correo || <span className={estilos.celdaSecundaria}>Sin correo</span>;
    }
    if (clave === 'estado') {
      const estado = etiquetaDe(ESTADO_CUENTA, fila.estado);
      return <Badge tono={estado.tono}>{estado.texto}</Badge>;
    }
    if (clave === 'promedio') {
      return fila.promedio != null ? (
        formatearNota(fila.promedio)
      ) : (
        <span className={estilos.celdaSecundaria}>Sin notas</span>
      );
    }
    if (clave === 'asistencia') {
      return fila.porcentaje_asistencia != null ? (
        formatearPorcentaje(fila.porcentaje_asistencia)
      ) : (
        <span className={estilos.celdaSecundaria}>Sin registros</span>
      );
    }
    return null;
  }

  return (
    <div className="pila">
      <div className={estilos.filaSeparada}>
        <h2 className={estilos.seccionTitulo}>Nómina</h2>
        <div className={estilos.tablaAcciones}>
          <Button variante="secondary" iconoIzquierda={Upload} onClick={abrirImportar}>
            Importar lista (PDF)
          </Button>
          <Button iconoIzquierda={UserPlus} onClick={abrirModal}>
            Inscribir estudiante
          </Button>
        </div>
      </div>

      {resultadoImportacion && (
        <Alert tono="ok" titulo="Lista de inscripción importada.">
          Se inscribieron {resultadoImportacion.inscritos}{' '}
          {resultadoImportacion.inscritos === 1 ? 'estudiante' : 'estudiantes'} (
          {resultadoImportacion.creados} {resultadoImportacion.creados === 1 ? 'nuevo' : 'nuevos'},{' '}
          {resultadoImportacion.omitidos} {resultadoImportacion.omitidos === 1 ? 'omitido' : 'omitidos'}).
          {Array.isArray(resultadoImportacion.advertencias) &&
          resultadoImportacion.advertencias.length > 0 ? (
            <ul className={estilos.listaSimple}>
              {resultadoImportacion.advertencias.map((advertencia, indice) => (
                <li key={indice}>{advertencia}</li>
              ))}
            </ul>
          ) : null}
        </Alert>
      )}

      {lista.length === 0 ? (
        <EmptyState
          icono={Users}
          titulo="Aún no hay estudiantes en esta materia"
          accion={
            <div className={estilos.tablaAcciones}>
              <Button variante="secondary" iconoIzquierda={Upload} onClick={abrirImportar}>
                Importar lista (PDF)
              </Button>
              <Button iconoIzquierda={UserPlus} onClick={abrirModal}>
                Inscribir estudiante
              </Button>
            </div>
          }
        >
          Inscribe al primero con su cédula y nombre, o importa la lista de inscripción en PDF.
        </EmptyState>
      ) : (
        <Tabla
          etiqueta="Estudiantes inscritos en la materia"
          columnas={columnas}
          filas={lista}
          claveFila={(fila) => fila.inscripcion_id}
          renderCelda={renderCelda}
        />
      )}

      <Modal
        abierto={modalImportar}
        titulo="Importar lista de inscripción"
        descripcion="Sube el PDF del acta de evaluación; los estudiantes quedarán registrados e inscritos en esta materia."
        onCerrar={importando ? () => {} : () => setModalImportar(false)}
      >
        <div className="pila">
          <FileDropzone
            etiqueta="Lista de inscripción (PDF)"
            ayuda="Archivo .pdf de hasta 5 MB con la lista de estudiantes de la materia."
            accept=".pdf"
            maxMB={5}
            archivo={archivo}
            onArchivo={setArchivo}
            disabled={importando}
          />
          {errorImportacion && (
            <Alert tono="peligro" titulo="No pudimos importar la lista.">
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
              Importar lista
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        abierto={modalAbierto}
        titulo="Inscribir estudiante"
        onCerrar={guardando ? () => {} : () => setModalAbierto(false)}
      >
        <form className="pila" onSubmit={inscribir} noValidate>
          {errorServidor && (
            <Alert tono="peligro" titulo="No pudimos inscribir al estudiante.">
              {mensajeDeError(errorServidor)}
            </Alert>
          )}
          <Input
            label="Cédula"
            inputMode="numeric"
            autoComplete="off"
            value={valores.cedula}
            onChange={(evento) => cambiar('cedula', evento.target.value)}
            error={errores.cedula}
            autoFocus
          />
          <Input
            label="Nombre"
            autoComplete="off"
            value={valores.nombre}
            onChange={(evento) => cambiar('nombre', evento.target.value)}
            error={errores.nombre}
            hint="El estudiante quedará pendiente hasta que active su cuenta con su cédula y este correo."
          />
          <div className={estilos.modalPie}>
            <Button
              variante="secondary"
              onClick={() => setModalAbierto(false)}
              disabled={guardando}
            >
              Cancelar
            </Button>
            <Button type="submit" cargando={guardando}>
              Inscribir estudiante
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
