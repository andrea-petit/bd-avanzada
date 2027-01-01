import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { Eye, EyeOff, LogIn } from 'lucide-react';
import { AuthLayout } from '../../components/auth/AuthLayout.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { inicioPorRol } from '../../routes/inicioPorRol.js';
import { mensajeDeError } from '../../services/codigosError.js';
import styles from './Login.module.css';

export function Login() {
  useDocumentTitle('Iniciar sesión');
  const { login } = useAuth();
  const navegar = useNavigate();
  const ubicacion = useLocation();
  const motivo = ubicacion.state?.motivo;
  const [identificador, setIdentificador] = useState(ubicacion.state?.identificador ?? '');
  const [password, setPassword] = useState('');
  const [verPassword, setVerPassword] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState(null);
  const [errores, setErrores] = useState({});

  async function enviar(evento) {
    evento.preventDefault();
    const nuevos = {};
    if (!identificador.trim()) nuevos.identificador = 'Escribe tu cédula o correo.';
    if (!password) nuevos.password = 'Escribe tu contraseña.';
    setErrores(nuevos);
    if (Object.keys(nuevos).length > 0) return;

    setCargando(true);
    setError(null);
    try {
      const usuario = await login({ identificador: identificador.trim(), password });
      const desde = ubicacion.state?.desde;
      const destino =
        typeof desde === 'string' && desde.startsWith('/') && !desde.startsWith('//')
          ? desde
          : inicioPorRol(usuario.rol);
      try {
        sessionStorage.setItem(
          'tutoria.bienvenida',
          JSON.stringify({ nombre: usuario?.nombre ?? '' }),
        );
      } catch {
        // Si no hay almacenamiento, la animación simplemente no se muestra.
      }
      navegar(destino, { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setCargando(false);
    }
  }

  return (
    <AuthLayout
      titulo="Inicia sesión"
      descripcion="Entra con tu cédula o correo institucional para ver tus materias y tutorías."
      introMovil
    >
      {motivo === 'sesion-expirada' && (
        <Alert tono="aviso" titulo="Tu sesión expiró.">
          Inicia sesión de nuevo para continuar.
        </Alert>
      )}
      {motivo === 'cuenta-activada' && (
        <Alert tono="ok" titulo="Cuenta activa.">
          Ya puedes iniciar sesión con tu correo y contraseña.
        </Alert>
      )}
      {error && (
        <Alert tono="peligro" titulo="No pudimos iniciar sesión.">
          {mensajeDeError(error)}
        </Alert>
      )}

      <form className="pila" onSubmit={enviar} noValidate>
        <Input
          label="Cédula o correo"
          name="identificador"
          autoComplete="username"
          inputMode="email"
          value={identificador}
          onChange={(evento) => setIdentificador(evento.target.value)}
          error={errores.identificador}
          autoFocus
        />
        <div className={styles.campoPassword}>
          <Input
            label="Contraseña"
            name="password"
            type={verPassword ? 'text' : 'password'}
            autoComplete="current-password"
            value={password}
            onChange={(evento) => setPassword(evento.target.value)}
            error={errores.password}
          />
          <button
            type="button"
            className={styles.ver}
            onClick={() => setVerPassword((valor) => !valor)}
            aria-label={verPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
            aria-pressed={verPassword}
          >
            {verPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
          </button>
        </div>
        <Button type="submit" tamano="lg" cargando={cargando} iconoIzquierda={LogIn} className={styles.enviar}>
          Iniciar sesión
        </Button>
      </form>

      <p className={styles.pie}>
        ¿Primera vez? <Link to="/activar">Activa tu cuenta</Link>
      </p>
    </AuthLayout>
  );
}
