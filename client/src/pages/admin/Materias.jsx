import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ArrowRight, CalendarRange, Layers, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { PageHeader } from '../../components/layout/PageHeader.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { ErrorState } from '../../components/ui/ErrorState.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Select } from '../../components/ui/Select.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { Tabla } from '../../components/ui/Tabla.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { useResource } from '../../hooks/useResource.js';
import { api } from '../../services/api.js';
import { erroresDeCampos, mensajeDeCampo, mensajeDeError } from '../../services/codigosError.js';
import dash from '../../styles/dashboard.module.css';
import estilos from '../../styles/paginas.module.css';

const VALORES_INICIALES = {
  codigo: '',
  nombre: '',
  periodo: '',
  profesor_id: '',
  escala_maxima: '20',
  nota_aprobatoria: '10',
  porcentaje_min_asistencia: '75',
  max_ausencias: '4',
};

function validarCampos(valores) {
  const errores = {};
  if (!valores.codigo.trim()) errores.codigo = 'El código es obligatorio.';
  if (!valores.nombre.trim()) errores.nombre = 'El nombre es obligatorio.';
  if (!valores.periodo.trim()) errores.periodo = 'El periodo es obligatorio.';
  if (!valores.profesor_id) errores.profesor_id = 'Elige un docente.';
  const escala = Number(valores.escala_maxima);
  const aprobatoria = Number(valores.nota_aprobatoria);
  const asistencia = Number(valores.porcentaje_min_asistencia);
  const ausencias = Number(valores.max_ausencias);
  if (!(escala > 0)) errores.escala_maxima = 'Debe ser mayor que 0.';
  if (!(aprobatoria > 0) || aprobatoria > escala) {
    errores.nota_aprobatoria = 'Debe ser mayor que 0 y no superar la escala máxima.';
  }
  if (
    valores.porcentaje_min_asistencia.trim() === '' ||
    !(asistencia >= 0 && asistencia <= 100)
  ) {
    errores.porcentaje_min_asistencia = 'Debe estar entre 0 y 100.';
  }
  if (!Number.isInteger(ausencias) || ausencias <= 0) {
    errores.max_ausencias = 'Debe ser un entero mayor que 0.';
  }
  return errores;
}

export function Materias() {
  useDocumentTitle('Materias');
  const navigate = useNavigate();
  const { usuario } = useAuth();
  const { notificar } = useToast();

  const {
    data,
    cargando,
    error,
    recargar,
  } = useResource(async (signal) => {
    const [materias, profesores] = await Promise.all([
      api.materias.listar({ signal }),
      api.usuarios.listar({ rol: 'profesor' }, { signal }),
    ]);
    return { materias, profesores };
  }, []);

  const [modalAbierto, setModalAbierto] = useState(false);
  const [modo, setModo] = useState('crear');
  const [editada, setEditada] = useState(null);
  const [valores, setValores] = useState(VALORES_INICIALES);
  const [errores, setErrores] = useState({});
  const [errorServidor, setErrorServidor] = useState(null);
  const [guardando, setGuardando] = useState(false);

  const [porEliminar, setPorEliminar] = useState(null);
  const [eliminando, setEliminando] = useState(false);
  const [errorEliminar, setErrorEliminar] = useState(null);

  const materias = data?.materias ?? [];
  const profesores = data?.profesores ?? [];
  const porIdProfesor = new Map(profesores.map((profesor) => [profesor.id, profesor]));

  function abrirCrear() {
    if (profesores.length === 0) return;
    setModo('crear');
    setEditada(null);
    setValores({
      ...VALORES_INICIALES,
      profesor_id: profesores.length === 1 ? String(profesores[0].id) : '',
    });
    setErrores({});
    setErrorServidor(null);
    setModalAbierto(true);
  }

  function abrirEditar(materia) {
    setModo('editar');
    setEditada(materia);
    setValores({
      codigo: materia.codigo ?? '',
      nombre: materia.nombre ?? '',
      periodo: materia.periodo ?? '',
      profesor_id: materia.profesor_id != null ? String(materia.profesor_id) : '',
      escala_maxima: String(materia.escala_maxima ?? ''),
      nota_aprobatoria: String(materia.nota_aprobatoria ?? ''),
      porcentaje_min_asistencia: String(materia.porcentaje_min_asistencia ?? ''),
      max_ausencias: String(materia.max_ausencias ?? ''),
    });
    setErrores({});
    setErrorServidor(null);
    setModalAbierto(true);
  }

  function cambiar(campo, valor) {
    setValores((previos) => ({ ...previos, [campo]: valor }));
  }

  async function guardar(evento) {
    evento.preventDefault();
    if (guardando) return;
    const locales = validarCampos(valores);
    setErrores(locales);
    if (Object.keys(locales).length > 0) return;

    const completos = {
      codigo: valores.codigo.trim(),
      nombre: valores.nombre.trim(),
      periodo: valores.periodo.trim(),
      profesor_id: Number(valores.profesor_id),
      escala_maxima: Number(valores.escala_maxima),
      nota_aprobatoria: Number(valores.nota_aprobatoria),
      porcentaje_min_asistencia: Number(valores.porcentaje_min_asistencia),
      max_ausencias: Number(valores.max_ausencias),
    };

    let payload = completos;
    if (modo === 'editar' && editada) {
      const cambios = {};
      for (const [campo, valor] of Object.entries(completos)) {
        const previo = editada[campo];
        const igual =
          campo === 'profesor_id' || typeof valor === 'number'
            ? Number(previo) === valor
            : previo === valor;
        if (!igual) cambios[campo] = valor;
      }
      if (Object.keys(cambios).length === 0) {
        setModalAbierto(false);
        return;
      }
      payload = cambios;
    }

    setGuardando(true);
    setErrorServidor(null);
    try {
      if (modo === 'crear') {
        await api.materias.crear(payload);
        notificar('Materia creada. Ya puedes configurar su programación.');
      } else {
        await api.materias.actualizar(editada.id, payload);
        notificar('Materia actualizada.');
      }
      setModalAbierto(false);
      recargar();
    } catch (err) {
      setErrorServidor(err);
      setErrores(erroresDeCampos(err));
    } finally {
      setGuardando(false);
    }
  }

  async function eliminar() {
    if (!porEliminar || eliminando) return;
    setEliminando(true);
    setErrorEliminar(null);
    try {
      await api.materias.eliminar(porEliminar.id);
      setPorEliminar(null);
      notificar('Materia eliminada.');
      recargar();
    } catch (err) {
      setErrorEliminar(err);
    } finally {
      setEliminando(false);
    }
  }

  const columnas = [
    { clave: 'codigo', encabezado: 'Código' },
    { clave: 'materia', encabezado: 'Materia' },
    { clave: 'docente', encabezado: 'Docente' },
    { clave: 'umbrales', encabezado: 'Umbrales' },
    { clave: 'acciones', encabezado: 'Acciones', alineacion: 'derecha' },
  ];

  function renderCelda(fila, clave) {
    if (clave === 'codigo') {
      return <strong>{fila.codigo}</strong>;
    }
    if (clave === 'materia') {
      return (
        <span className={estilos.celdaPrincipal}>
          <strong>{fila.nombre}</strong>
          <span className={estilos.celdaSecundaria}>Periodo {fila.periodo}</span>
        </span>
      );
    }
    if (clave === 'docente') {
      const profesor = porIdProfesor.get(fila.profesor_id);
      if (!profesor) return <span className={estilos.celdaSecundaria}>Sin asignar</span>;
      return (
        <span className={estilos.celdaPrincipal}>
          <strong>{profesor.nombre}</strong>
          {profesor.estado === 'pendiente' && (
            <span className={estilos.celdaSecundaria}>Pendiente de registro</span>
          )}
        </span>
      );
    }
    if (clave === 'umbrales') {
      return (
        <span className={estilos.celdaPrincipal}>
          <span>
            Aprueba con {fila.nota_aprobatoria} de {fila.escala_maxima}.
          </span>
          <span className={estilos.celdaSecundaria}>
            Asistencia mínima {fila.porcentaje_min_asistencia}%.
          </span>
        </span>
      );
    }
    if (clave === 'acciones') {
      return (
        <span className={estilos.tablaAcciones}>
          <Link
            to={`/admin/materias/${fila.id}/programacion`}
            className={estilos.enlaceBloque}
            aria-label={`Programación de ${fila.nombre}`}
          >
            Programación
          </Link>
          <Button
            variante="secondary"
            tamano="sm"
            iconoIzquierda={Pencil}
            aria-label={`Editar ${fila.nombre}`}
            onClick={() => abrirEditar(fila)}
          >
            Editar
          </Button>
          <Button
            variante="ghost"
            tamano="sm"
            iconoIzquierda={Trash2}
            aria-label={`Eliminar ${fila.nombre}`}
            onClick={() => {
              setErrorEliminar(null);
              setPorEliminar(fila);
            }}
          >
            Eliminar
          </Button>
        </span>
      );
    }
    return null;
  }

  const sinProfesores = Boolean(data) && profesores.length === 0;
  const pendientes = profesores.filter((profesor) => profesor.estado === 'pendiente').length;
  const periodos = new Set(materias.map((materia) => materia.periodo).filter(Boolean)).size;
  const nombre = usuario?.nombre?.split(/\s+/)[0] || 'administrador';

  return (
    <div className="pila pila--holgada">
      {!data ? (
        <>
          <PageHeader
            titulo="Materias"
            descripcion="Crea materias, asigna un docente y define los umbrales de aprobación."
            acciones={
              <Button iconoIzquierda={Plus} onClick={abrirCrear} disabled>
                Crear materia
              </Button>
            }
          />
          {cargando ? (
            <div className="pila" aria-busy="true">
              <span className="solo-lectores">Cargando las materias…</span>
              <Skeleton variante="bloque" />
              <Skeleton variante="bloque" />
              <Skeleton variante="bloque" />
            </div>
          ) : error ? (
            <ErrorState
              error={error}
              titulo="No pudimos cargar las materias."
              onReintentar={recargar}
            />
          ) : null}
        </>
      ) : (
        <>
          <section className={dash.hero} aria-labelledby="titulo-panel">
            <div className={dash.heroContenido}>
              <p className={dash.heroSaludo}>Panel de administración</p>
              <h1 id="titulo-panel" className={dash.heroTitulo} tabIndex={-1}>
                Hola, {nombre}
              </h1>
              <p className={dash.heroDescripcion}>
                Organiza la oferta académica: crea materias, asigna docentes y define los umbrales
                de aprobación de cada periodo.
              </p>
              <div className={dash.heroAcciones}>
                <Button
                  iconoIzquierda={Plus}
                  onClick={abrirCrear}
                  disabled={sinProfesores}
                >
                  Crear materia
                </Button>
                <Link to="/admin/usuarios" className={dash.botonSecundario}>
                  Gestionar usuarios
                  <ArrowRight size={18} aria-hidden="true" />
                </Link>
              </div>
            </div>

            <div className={dash.heroVisual} aria-hidden="true">
              <div className={dash.aro}>
                <div className={dash.aroInterior}>
                  <span className={dash.aroCifra}>{materias.length}</span>
                  <span className={dash.aroTexto}>
                    {materias.length === 1 ? 'materia registrada' : 'materias registradas'}
                  </span>
                </div>
              </div>
              <span className={dash.aroPunto} />
              <span className={dash.aroPuntoDos} />
            </div>
          </section>

          <div className={dash.stats}>
            <article className={dash.stat}>
              <span className={dash.statIcono}>
                <CalendarRange size={22} aria-hidden="true" />
              </span>
              <div className={dash.statCuerpo}>
                <p className={dash.statEtiqueta}>Materias registradas</p>
                <p className={dash.statValor}>{materias.length}</p>
                <p className={dash.statAyuda}>En el sistema</p>
              </div>
            </article>

            <article className={dash.stat}>
              <span className={`${dash.statIcono} ${dash.statIconoRosa}`}>
                <Users size={22} aria-hidden="true" />
              </span>
              <div className={dash.statCuerpo}>
                <p className={dash.statEtiqueta}>Docentes</p>
                <p className={dash.statValor}>{profesores.length}</p>
                <p className={dash.statAyuda}>
                  {pendientes > 0
                    ? `${pendientes} ${pendientes === 1 ? 'pendiente de registro' : 'pendientes de registro'}`
                    : 'Todos con cuenta activa'}
                </p>
              </div>
            </article>

            <article className={dash.stat}>
              <span className={`${dash.statIcono} ${dash.statIconoOk}`}>
                <Layers size={22} aria-hidden="true" />
              </span>
              <div className={dash.statCuerpo}>
                <p className={dash.statEtiqueta}>Periodos activos</p>
                <p className={dash.statValor}>{periodos}</p>
                <p className={dash.statAyuda}>Periodos con materias creadas</p>
              </div>
            </article>
          </div>

          {sinProfesores && (
            <Alert
              tono="aviso"
              titulo="Primero crea un profesor para poder asignarle una materia."
              accion={
                <Button
                  variante="secondary"
                  tamano="sm"
                  onClick={() => navigate('/admin/usuarios')}
                >
                  Ir a Usuarios
                </Button>
              }
            />
          )}

          <section className={dash.seccion} aria-labelledby="titulo-listado">
            <div className={dash.seccionCabecera}>
              <div>
                <h2 id="titulo-listado" className={dash.seccionTitulo}>
                  Listado de materias
                </h2>
                <p className={dash.seccionDescripcion}>
                  Edita los datos de cada materia o entra a su programación.
                </p>
              </div>
              <span className={dash.pildora}>
                {materias.length} {materias.length === 1 ? 'materia' : 'materias'}
              </span>
            </div>

            {materias.length === 0 ? (
              <EmptyState icono={CalendarRange} titulo="Aún no hay materias">
                Crea la primera y asígnale un docente.
              </EmptyState>
            ) : (
              <Tabla
                etiqueta="Materias del sistema"
                columnas={columnas}
                filas={materias}
                claveFila={(fila) => fila.id}
                renderCelda={renderCelda}
              />
            )}
          </section>
        </>
      )}

      <Modal
        abierto={modalAbierto}
        titulo={modo === 'crear' ? 'Crear materia' : 'Editar materia'}
        descripcion={
          modo === 'crear'
            ? 'Define los datos generales y los umbrales de aprobación.'
            : 'Ajusta los datos de la materia y su docente.'
        }
        onCerrar={guardando ? () => {} : () => setModalAbierto(false)}
      >
        <form className="pila" onSubmit={guardar} noValidate>
          {errorServidor && (
            <Alert
              tono="peligro"
              titulo={
                modo === 'crear' ? 'No pudimos crear la materia.' : 'No pudimos actualizar la materia.'
              }
            >
              {mensajeDeError(errorServidor)}
            </Alert>
          )}

          <Input
            label="Código"
            autoComplete="off"
            value={valores.codigo}
            onChange={(evento) => cambiar('codigo', evento.target.value)}
            error={errores.codigo ?? mensajeDeCampo(errorServidor, 'codigo')}
            autoFocus
            disabled={guardando}
          />
          <Input
            label="Nombre"
            autoComplete="off"
            value={valores.nombre}
            onChange={(evento) => cambiar('nombre', evento.target.value)}
            error={errores.nombre ?? mensajeDeCampo(errorServidor, 'nombre')}
            disabled={guardando}
          />
          <Input
            label="Periodo"
            autoComplete="off"
            placeholder="2026-1"
            value={valores.periodo}
            onChange={(evento) => cambiar('periodo', evento.target.value)}
            error={errores.periodo ?? mensajeDeCampo(errorServidor, 'periodo')}
            disabled={guardando}
          />
          <Select
            label="Docente"
            value={valores.profesor_id}
            onChange={(evento) => cambiar('profesor_id', evento.target.value)}
            error={errores.profesor_id ?? mensajeDeCampo(errorServidor, 'profesor_id')}
            disabled={guardando || profesores.length === 0}
          >
            <option value="">Elige un docente</option>
            {profesores.map((profesor) => (
              <option key={profesor.id} value={profesor.id}>
                {profesor.nombre}
                {profesor.estado === 'pendiente' ? ' (pendiente)' : ''}
              </option>
            ))}
          </Select>

          <div className={estilos.franja}>
            <Input
              label="Escala máxima"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={valores.escala_maxima}
              onChange={(evento) => cambiar('escala_maxima', evento.target.value)}
              error={errores.escala_maxima ?? mensajeDeCampo(errorServidor, 'escala_maxima')}
              disabled={guardando}
            />
            <Input
              label="Nota aprobatoria"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={valores.nota_aprobatoria}
              onChange={(evento) => cambiar('nota_aprobatoria', evento.target.value)}
              error={
                errores.nota_aprobatoria ?? mensajeDeCampo(errorServidor, 'nota_aprobatoria')
              }
              disabled={guardando}
            />
          </div>

          <div className={estilos.franja}>
            <Input
              label="Porcentaje mínimo de asistencia"
              type="number"
              inputMode="decimal"
              min="0"
              max="100"
              step="0.01"
              value={valores.porcentaje_min_asistencia}
              onChange={(evento) => cambiar('porcentaje_min_asistencia', evento.target.value)}
              error={
                errores.porcentaje_min_asistencia ??
                mensajeDeCampo(errorServidor, 'porcentaje_min_asistencia')
              }
              disabled={guardando}
            />
            <Input
              label="Máximo de ausencias"
              type="number"
              inputMode="numeric"
              min="1"
              step="1"
              value={valores.max_ausencias}
              onChange={(evento) => cambiar('max_ausencias', evento.target.value)}
              error={errores.max_ausencias ?? mensajeDeCampo(errorServidor, 'max_ausencias')}
              disabled={guardando}
            />
          </div>

          <div className={estilos.modalPie}>
            <Button
              variante="secondary"
              onClick={() => setModalAbierto(false)}
              disabled={guardando}
            >
              Cancelar
            </Button>
            <Button type="submit" cargando={guardando}>
              {modo === 'crear' ? 'Crear materia' : 'Guardar cambios'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        abierto={Boolean(porEliminar)}
        titulo={porEliminar ? `¿Eliminar ${porEliminar.nombre}?` : '¿Eliminar la materia?'}
        textoConfirmar="Eliminar materia"
        textoCancelar="Cancelar"
        variante="peligro"
        cargando={eliminando}
        onConfirmar={eliminar}
        onCerrar={() => {
          if (eliminando) return;
          setPorEliminar(null);
          setErrorEliminar(null);
        }}
      >
        <div className="pila">
          <p>
            Se eliminará la materia junto con sus datos asociados. Esta acción no se puede
            deshacer.
          </p>
          {errorEliminar && (
            <Alert tono="peligro" titulo="No pudimos eliminar la materia.">
              {mensajeDeError(errorEliminar)}
            </Alert>
          )}
        </div>
      </ConfirmDialog>
    </div>
  );
}
