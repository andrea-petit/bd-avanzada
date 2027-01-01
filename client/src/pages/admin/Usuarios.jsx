import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Eye, EyeOff, Pencil, UserPlus, Users as UsersIcon } from 'lucide-react';
import { ESTADO_CUENTA, NOMBRE_ROL, etiquetaDe } from '../../components/dominio/etiquetas.js';
import { PageHeader } from '../../components/layout/PageHeader.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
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
import { esCorreo, validarPassword } from '../../services/validaciones.js';
import estilos from '../../styles/paginas.module.css';

const ROLES = new Set(['admin', 'profesor', 'estudiante']);
const ESTADOS = new Set(['activo', 'pendiente', 'inactivo']);

const VALORES_INICIALES = {
  cedula: '',
  nombre: '',
  correo: '',
  password: '',
  rol: 'profesor',
  estado: 'activo',
};

function validarCampos(valores, modo) {
  const errores = {};
  if (!valores.cedula.trim()) errores.cedula = 'La cédula es obligatoria.';
  if (!valores.nombre.trim()) errores.nombre = 'El nombre es obligatorio.';
  if (!valores.correo.trim()) errores.correo = 'El correo es obligatorio.';
  else if (!esCorreo(valores.correo)) errores.correo = 'Escribe un correo válido.';
  if (modo === 'crear') {
    const problema = validarPassword(valores.password);
    if (problema) errores.password = problema;
  } else if (valores.password) {
    const problema = validarPassword(valores.password);
    if (problema) errores.password = problema;
  }
  return errores;
}

export function Usuarios() {
  useDocumentTitle('Usuarios');
  const { usuario: usuarioActual } = useAuth();
  const { notificar } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const rolParam = searchParams.get('rol') ?? '';
  const estadoParam = searchParams.get('estado') ?? '';
  const rolFiltro = ROLES.has(rolParam) ? rolParam : '';
  const estadoFiltro = ESTADOS.has(estadoParam) ? estadoParam : '';
  const hayFiltros = Boolean(rolFiltro || estadoFiltro);

  const filtros = {};
  if (rolFiltro) filtros.rol = rolFiltro;
  if (estadoFiltro) filtros.estado = estadoFiltro;

  const { data: usuarios, cargando, error, recargar } = useResource(
    (signal) => api.usuarios.listar(filtros, { signal }),
    [rolFiltro, estadoFiltro],
  );

  const [modalAbierto, setModalAbierto] = useState(false);
  const [modo, setModo] = useState('crear');
  const [editado, setEditado] = useState(null);
  const [valores, setValores] = useState(VALORES_INICIALES);
  const [errores, setErrores] = useState({});
  const [errorServidor, setErrorServidor] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [mostrarPassword, setMostrarPassword] = useState(false);

  const [confirmarRevertir, setConfirmarRevertir] = useState(false);
  const [cambiosPendientes, setCambiosPendientes] = useState(null);
  const [usuarioAccion, setUsuarioAccion] = useState(null);
  const [tipoAccion, setTipoAccion] = useState(null);
  const [procesandoAccion, setProcesandoAccion] = useState(false);
  const [errorAccion, setErrorAccion] = useState(null);

  const esPropio = modo === 'editar' && editado && usuarioActual?.id === editado.id;
  const esEstudianteEditado = modo === 'editar' && editado?.rol === 'estudiante';
  const rolBloqueado = esPropio || esEstudianteEditado;

  function cambiarFiltro(campo, valor) {
    const siguientes = new URLSearchParams(searchParams);
    if (valor) siguientes.set(campo, valor);
    else siguientes.delete(campo);
    setSearchParams(siguientes);
  }

  function limpiarFiltros() {
    const siguientes = new URLSearchParams(searchParams);
    siguientes.delete('rol');
    siguientes.delete('estado');
    setSearchParams(siguientes);
  }

  function abrirCrear() {
    setModo('crear');
    setEditado(null);
    setValores(VALORES_INICIALES);
    setErrores({});
    setErrorServidor(null);
    setMostrarPassword(false);
    setModalAbierto(true);
  }

  function abrirEditar(usuario) {
    setModo('editar');
    setEditado(usuario);
    setValores({
      cedula: usuario.cedula ?? '',
      nombre: usuario.nombre ?? '',
      correo: usuario.correo ?? '',
      password: '',
      rol: ROLES.has(usuario.rol) ? usuario.rol : 'profesor',
      estado: usuario.estado ?? 'activo',
    });
    setErrores({});
    setErrorServidor(null);
    setMostrarPassword(false);
    setModalAbierto(true);
  }

  function cambiar(campo, valor) {
    setValores((previos) => ({ ...previos, [campo]: valor }));
  }

  async function ejecutarActualizacion(cambios) {
    setGuardando(true);
    setErrorServidor(null);
    try {
      await api.usuarios.actualizar(editado.id, cambios);
      setModalAbierto(false);
      setConfirmarRevertir(false);
      setCambiosPendientes(null);
      notificar('Usuario actualizado.');
      recargar();
    } catch (err) {
      setErrorServidor(err);
      setErrores(erroresDeCampos(err));
    } finally {
      setGuardando(false);
    }
  }

  async function guardar(evento) {
    evento.preventDefault();
    if (guardando) return;
    const locales = validarCampos(valores, modo);
    setErrores(locales);
    if (Object.keys(locales).length > 0) return;

    if (modo === 'crear') {
      setGuardando(true);
      setErrorServidor(null);
      try {
        const estado = valores.estado;
        await api.usuarios.crear({
          cedula: valores.cedula.trim(),
          nombre: valores.nombre.trim(),
          correo: valores.correo.trim().toLowerCase(),
          password: valores.password,
          rol: valores.rol,
          estado,
        });
        notificar(
          estado === 'activo'
            ? 'Usuario creado. Ya puede iniciar sesión con su cédula o correo.'
            : 'Usuario creado como pendiente. Podrá iniciar sesión cuando lo actives.',
        );
        setModalAbierto(false);
        recargar();
      } catch (err) {
        setErrorServidor(err);
        setErrores(erroresDeCampos(err));
      } finally {
        setGuardando(false);
      }
      return;
    }

    const cambios = {};
    if (valores.cedula.trim() !== editado.cedula) cambios.cedula = valores.cedula.trim();
    if (valores.nombre.trim() !== editado.nombre) cambios.nombre = valores.nombre.trim();
    if (valores.correo.trim().toLowerCase() !== (editado.correo ?? '').toLowerCase()) {
      cambios.correo = valores.correo.trim().toLowerCase();
    }
    if (valores.password) cambios.password = valores.password;
    if (!esPropio) {
      if (!esEstudianteEditado && valores.rol !== editado.rol) cambios.rol = valores.rol;
      if (valores.estado !== editado.estado) cambios.estado = valores.estado;
    }
    if (Object.keys(cambios).length === 0) {
      setModalAbierto(false);
      return;
    }

    if (cambios.rol === 'estudiante' && editado.rol !== 'estudiante') {
      setCambiosPendientes(cambios);
      setErrorServidor(null);
      setConfirmarRevertir(true);
      return;
    }

    await ejecutarActualizacion(cambios);
  }

  function abrirAccionUsuario(usuario, accion) {
    setUsuarioAccion(usuario);
    setTipoAccion(accion);
    setErrorAccion(null);
  }

  async function confirmarAccionUsuario() {
    if (!usuarioAccion || procesandoAccion) return;
    setProcesandoAccion(true);
    setErrorAccion(null);
    try {
      if (tipoAccion === 'reactivar') {
        await api.usuarios.actualizar(usuarioAccion.id, { estado: 'activo' });
        notificar('Usuario reactivado.');
      } else {
        await api.usuarios.eliminar(usuarioAccion.id);
        notificar('Usuario inactivado.');
      }
      setUsuarioAccion(null);
      setTipoAccion(null);
      recargar();
    } catch (err) {
      setErrorAccion(err);
    } finally {
      setProcesandoAccion(false);
    }
  }

  const columnas = [
    { clave: 'nombre', encabezado: 'Nombre' },
    { clave: 'correo', encabezado: 'Correo' },
    { clave: 'rol', encabezado: 'Rol' },
    { clave: 'estado', encabezado: 'Estado' },
    { clave: 'acciones', encabezado: 'Acciones', alineacion: 'derecha' },
  ];

  function renderCelda(fila, clave) {
    if (clave === 'nombre') {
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
    if (clave === 'rol') return NOMBRE_ROL[fila.rol] ?? fila.rol;
    if (clave === 'estado') {
      const estado = etiquetaDe(ESTADO_CUENTA, fila.estado);
      return <Badge tono={estado.tono}>{estado.texto}</Badge>;
    }
    if (clave === 'acciones') {
      const esPropioFila = usuarioActual?.id === fila.id;
      const inactivo = fila.estado === 'inactivo';
      return (
        <span className={estilos.tablaAcciones}>
          <Button
            variante="secondary"
            tamano="sm"
            iconoIzquierda={Pencil}
            aria-label={`Editar a ${fila.nombre}`}
            onClick={() => abrirEditar(fila)}
          >
            Editar
          </Button>
          <Button
            variante="secondary"
            tamano="sm"
            aria-label={
              inactivo ? `Reactivar a ${fila.nombre}` : `Inactivar a ${fila.nombre}`
            }
            onClick={() => abrirAccionUsuario(fila, inactivo ? 'reactivar' : 'inactivar')}
            disabled={esPropioFila}
          >
            {inactivo ? 'Reactivar' : 'Inactivar'}
          </Button>
        </span>
      );
    }
    return null;
  }

  const lista = usuarios ?? [];

  return (
    <div className="pila pila--holgada">
      <PageHeader
        titulo="Usuarios"
        descripcion="Profesores y administradores con acceso al sistema."
        acciones={
          <Button iconoIzquierda={UserPlus} onClick={abrirCrear}>
            Crear usuario
          </Button>
        }
      />

      <div className={estilos.barra}>
        <div className={estilos.barraCrece}>
          <Select
            label="Rol"
            value={rolFiltro}
            onChange={(evento) => cambiarFiltro('rol', evento.target.value)}
          >
            <option value="">Todos</option>
            <option value="admin">Administrador</option>
            <option value="profesor">Profesor</option>
            <option value="estudiante">Estudiante</option>
          </Select>
        </div>
        <div className={estilos.barraCrece}>
          <Select
            label="Estado"
            value={estadoFiltro}
            onChange={(evento) => cambiarFiltro('estado', evento.target.value)}
          >
            <option value="">Todos</option>
            <option value="activo">Activo</option>
            <option value="pendiente">Pendiente de registro</option>
            <option value="inactivo">Inactivo</option>
          </Select>
        </div>
      </div>

      {cargando && !usuarios ? (
        <div className="pila" aria-busy="true">
          <span className="solo-lectores">Cargando los usuarios…</span>
          <Skeleton variante="bloque" />
          <Skeleton variante="bloque" />
          <Skeleton variante="bloque" />
        </div>
      ) : error && !usuarios ? (
        <ErrorState
          error={error}
          titulo="No pudimos cargar los usuarios."
          onReintentar={recargar}
        />
      ) : lista.length === 0 ? (
        hayFiltros ? (
          <EmptyState
            icono={UsersIcon}
            titulo="No hay usuarios con estos filtros."
            accion={
              <Button variante="secondary" onClick={limpiarFiltros}>
                Limpiar filtros
              </Button>
            }
          />
        ) : (
          <EmptyState
            icono={UsersIcon}
            titulo="Aún no hay usuarios"
            accion={
              <Button iconoIzquierda={UserPlus} onClick={abrirCrear}>
                Crear usuario
              </Button>
            }
          >
            Crea el primer profesor para que pueda configurar sus materias.
          </EmptyState>
        )
      ) : (
        <Tabla
          etiqueta="Usuarios del sistema"
          columnas={columnas}
          filas={lista}
          claveFila={(fila) => fila.id}
          renderCelda={renderCelda}
        />
      )}

      <Modal
        abierto={modalAbierto}
        titulo={modo === 'crear' ? 'Crear usuario' : 'Editar usuario'}
        descripcion={
          modo === 'crear'
            ? 'Crea una cuenta para un profesor o administrador.'
            : 'Actualiza los datos de la cuenta.'
        }
        onCerrar={guardando ? () => {} : () => setModalAbierto(false)}
      >
        <form className="pila" onSubmit={guardar} noValidate>
          {errorServidor && (
            <Alert
              tono="peligro"
              titulo={
                modo === 'crear' ? 'No pudimos crear el usuario.' : 'No pudimos actualizar el usuario.'
              }
            >
              {mensajeDeError(errorServidor)}
            </Alert>
          )}

          <Input
            label="Cédula"
            inputMode="numeric"
            autoComplete="off"
            value={valores.cedula}
            onChange={(evento) => cambiar('cedula', evento.target.value)}
            error={errores.cedula ?? mensajeDeCampo(errorServidor, 'cedula')}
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
            label="Correo"
            type="email"
            autoComplete="off"
            value={valores.correo}
            onChange={(evento) => cambiar('correo', evento.target.value)}
            error={errores.correo ?? mensajeDeCampo(errorServidor, 'correo')}
            disabled={guardando}
          />
          <div className={estilos.campoPassword}>
            <Input
              label={modo === 'crear' ? 'Contraseña' : 'Nueva contraseña (opcional)'}
              type={mostrarPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={valores.password}
              onChange={(evento) => cambiar('password', evento.target.value)}
              hint={
                modo === 'crear'
                  ? 'Entre 6 y 72 caracteres. El usuario puede cambiarla después.'
                  : 'Déjala vacía para no cambiarla.'
              }
              error={errores.password ?? mensajeDeCampo(errorServidor, 'password')}
              disabled={guardando}
            />
            <button
              type="button"
              className={estilos.botonVer}
              aria-label={mostrarPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              onClick={() => setMostrarPassword((actual) => !actual)}
            >
              {mostrarPassword ? (
                <EyeOff size={18} aria-hidden="true" />
              ) : (
                <Eye size={18} aria-hidden="true" />
              )}
            </button>
          </div>

          <Select
            label="Rol"
            value={valores.rol}
            onChange={(evento) => cambiar('rol', evento.target.value)}
            error={errores.rol ?? mensajeDeCampo(errorServidor, 'rol')}
            disabled={guardando || rolBloqueado}
            hint={
              esPropio
                ? 'No puedes cambiar tu propio rol ni desactivar tu cuenta.'
                : esEstudianteEditado
                  ? 'El rol de estudiante se gestiona desde la inscripción en una materia.'
                  : 'Los estudiantes se crean al inscribirlos en una materia.'
            }
          >
            {(esEstudianteEditado || modo === 'editar') && (
              <option value="estudiante">Estudiante</option>
            )}
            <option value="admin">Administrador</option>
            <option value="profesor">Profesor</option>
          </Select>

          {modo === 'editar' && !esEstudianteEditado && valores.rol === 'estudiante' && (
            <Alert tono="aviso" titulo="Vas a cambiar el rol a estudiante.">
              El usuario perderá acceso a las funciones de gestión. Se pedirá confirmación antes de
              guardar.
            </Alert>
          )}

          <Select
            label="Estado"
            value={valores.estado}
            onChange={(evento) => cambiar('estado', evento.target.value)}
            error={errores.estado ?? mensajeDeCampo(errorServidor, 'estado')}
            disabled={guardando || esPropio}
          >
            <option value="activo">Activo</option>
            <option value="pendiente">Pendiente de registro</option>
            {modo === 'editar' && <option value="inactivo">Inactivo</option>}
          </Select>

          <div className={estilos.modalPie}>
            <Button
              variante="secondary"
              onClick={() => setModalAbierto(false)}
              disabled={guardando}
            >
              Cancelar
            </Button>
            <Button type="submit" cargando={guardando}>
              {modo === 'crear' ? 'Crear usuario' : 'Guardar cambios'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        abierto={confirmarRevertir}
        titulo="¿Volver a estudiante?"
        textoConfirmar="Volver a estudiante"
        textoCancelar="Cancelar"
        variante="peligro"
        cargando={guardando}
        onConfirmar={() => cambiosPendientes && ejecutarActualizacion(cambiosPendientes)}
        onCerrar={() => {
          if (guardando) return;
          setConfirmarRevertir(false);
          setCambiosPendientes(null);
        }}
      >
        <div className="pila">
          <p>
            El usuario pasará a tener rol estudiante y perderá el acceso a las funciones de
            gestión.
          </p>
          {errorServidor && (
            <Alert tono="peligro" titulo="No pudimos cambiar el rol.">
              {mensajeDeError(errorServidor)}
            </Alert>
          )}
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        abierto={Boolean(usuarioAccion)}
        titulo={
          tipoAccion === 'reactivar'
            ? `¿Reactivar a ${usuarioAccion?.nombre}?`
            : `¿Inactivar a ${usuarioAccion?.nombre}?`
        }
        textoConfirmar={tipoAccion === 'reactivar' ? 'Reactivar usuario' : 'Inactivar usuario'}
        textoCancelar="Cancelar"
        variante={tipoAccion === 'reactivar' ? 'primary' : 'peligro'}
        cargando={procesandoAccion}
        onConfirmar={confirmarAccionUsuario}
        onCerrar={() => {
          if (procesandoAccion) return;
          setUsuarioAccion(null);
          setTipoAccion(null);
          setErrorAccion(null);
        }}
      >
        <div className="pila">
          <p>
            {tipoAccion === 'reactivar'
              ? 'El usuario podrá volver a iniciar sesión con sus credenciales.'
              : 'El usuario no podrá iniciar sesión, pero su historial académico se conserva.'}
          </p>
          {errorAccion && (
            <Alert tono="peligro" titulo="No pudimos completar la acción.">
              {mensajeDeError(errorAccion)}
            </Alert>
          )}
        </div>
      </ConfirmDialog>
    </div>
  );
}
