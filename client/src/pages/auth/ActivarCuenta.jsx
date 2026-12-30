import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { KeyRound } from 'lucide-react';
import { AuthLayout } from '../../components/auth/AuthLayout.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { api } from '../../services/api.js';
import { mensajeDeError } from '../../services/codigosError.js';
import { esCorreo, validarPassword } from '../../services/validaciones.js';
import styles from './Login.module.css';

const VALORES_INICIALES = { cedula: '', correo: '', password: '', repetir: '' };

export function ActivarCuenta() {
  useDocumentTitle('Activar cuenta');
  const navegar = useNavigate();
  const [valores, setValores] = useState(VALORES_INICIALES);
  const [errores, setErrores] = useState({});
  const [error, setError] = useState(null);
  const [cargando, setCargando] = useState(false);

  function cambiar(campo, valor) {
    setValores((previos) => ({ ...previos, [campo]: valor }));
  }

  async function enviar(evento) {
    evento.preventDefault();
    const nuevos = {};
    if (!valores.cedula.trim()) nuevos.cedula = 'Escribe tu cédula.';
    if (!esCorreo(valores.correo)) nuevos.correo = 'Escribe un correo válido.';
    const problemaPassword = validarPassword(valores.password);
    if (problemaPassword) nuevos.password = problemaPassword;
    if (valores.repetir !== valores.password) nuevos.repetir = 'Las contraseñas no coinciden.';
    setErrores(nuevos);
    if (Object.keys(nuevos).length > 0) return;

    setCargando(true);
    setError(null);
    const correo = valores.correo.trim().toLowerCase();
    try {
      await api.auth.activar({
        cedula: valores.cedula.trim(),
        correo,
        password: valores.password,
      });
      navegar('/login', {
        replace: true,
        state: { motivo: 'cuenta-activada', identificador: correo },
      });
    } catch (err) {
      setError(err);
    } finally {
      setCargando(false);
    }
  }

  return (
    <AuthLayout
      titulo="Activa tu cuenta"
      descripcion="Usa la cédula con la que tu profesor te inscribió y elige tu contraseña."
    >
      {error && (
        <Alert tono="peligro" titulo="No pudimos activar tu cuenta.">
          {mensajeDeError(error)}
          {error.code === 'CUENTA_ACTIVA' && (
            <>
              {' '}
              <Link
                to="/login"
                state={{ identificador: valores.correo.trim().toLowerCase() }}
              >
                Ir a iniciar sesión
              </Link>
            </>
          )}
        </Alert>
      )}

      <form className="pila" onSubmit={enviar} noValidate>
        <Input
          label="Cédula"
          name="cedula"
          autoComplete="off"
          inputMode="numeric"
          value={valores.cedula}
          onChange={(evento) => cambiar('cedula', evento.target.value)}
          error={errores.cedula}
          autoFocus
        />
        <Input
          label="Correo"
          name="correo"
          type="email"
          autoComplete="email"
          value={valores.correo}
          onChange={(evento) => cambiar('correo', evento.target.value)}
          error={errores.correo}
          hint="Debe coincidir con el correo que registró tu profesor, si ya tenías uno."
        />
        <Input
          label="Contraseña"
          name="password"
          type="password"
          autoComplete="new-password"
          value={valores.password}
          onChange={(evento) => cambiar('password', evento.target.value)}
          error={errores.password}
          hint="Entre 6 y 72 caracteres."
        />
        <div className={styles.campoPassword}>
          <Input
            label="Repite la contraseña"
            name="repetir"
            type="password"
            autoComplete="new-password"
            value={valores.repetir}
            onChange={(evento) => cambiar('repetir', evento.target.value)}
            error={errores.repetir}
          />
        </div>
        <Button type="submit" tamano="lg" cargando={cargando} iconoIzquierda={KeyRound} className={styles.enviar}>
          Activar cuenta
        </Button>
      </form>

      <p className={styles.pie}>
        ¿Ya tienes cuenta? <Link to="/login">Inicia sesión</Link>
      </p>
    </AuthLayout>
  );
}
