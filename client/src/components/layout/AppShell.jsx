import { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useOutletContext } from 'react-router';
import {
  AlertTriangle,
  BookOpen,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  PlusCircle,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { api } from '../../services/api.js';
import { BotonTema } from '../ui/BotonTema.jsx';
import { BienvenidaOverlay } from './BienvenidaOverlay.jsx';
import { MenuCuenta } from './MenuCuenta.jsx';
import styles from './AppShell.module.css';

const NAVEGACION = {
  profesor: [
    { a: '/profesor/materias', etiqueta: 'Materias', icono: BookOpen },
    { a: '/profesor/tutorias', etiqueta: 'Tutorías', icono: MessageSquare, contador: 'tutorias' },
    { a: '/profesor/alertas', etiqueta: 'Alertas', icono: AlertTriangle, contador: 'alertas' },
  ],
  estudiante: [
    { a: '/estudiante/materias', etiqueta: 'Materias', icono: BookOpen },
    { a: '/estudiante/tutorias', etiqueta: 'Tutorías', icono: MessageSquare, contador: 'tutorias' },
    { a: '/estudiante/solicitar', etiqueta: 'Solicitar', icono: PlusCircle },
  ],
  admin: [
    { a: '/admin/usuarios', etiqueta: 'Usuarios', icono: Users },
    { a: '/admin/materias', etiqueta: 'Materias', icono: BookOpen },
  ],
};

const PANEL = {
  profesor: 'Profesor',
  estudiante: 'Estudiante',
  admin: 'Administración',
};

const CONTEXTO_PREDETERMINADO = {
  contadores: null,
  refrescarContadores: () => {},
};

const CLAVE_BARRA = 'tutoria.barra-plegada';
const CLAVE_BIENVENIDA = 'tutoria.bienvenida';

function leerBienvenida() {
  try {
    const valor = sessionStorage.getItem(CLAVE_BIENVENIDA);
    if (!valor) return null;
    sessionStorage.removeItem(CLAVE_BIENVENIDA);
    return JSON.parse(valor);
  } catch {
    return null;
  }
}

function leerBarraPlegada() {
  try {
    return localStorage.getItem(CLAVE_BARRA) === '1';
  } catch {
    return false;
  }
}

export function useAppShell() {
  return useOutletContext() ?? CONTEXTO_PREDETERMINADO;
}

export function AppShell() {
  const { usuario } = useAuth();
  const ubicacion = useLocation();
  const [contadores, setContadores] = useState({ tutorias: 0, alertas: 0 });
  const [plegada, setPlegada] = useState(leerBarraPlegada);
  const [bienvenida, setBienvenida] = useState(leerBienvenida);
  const primeraRuta = useRef(true);
  const destinos = NAVEGACION[usuario.rol] ?? [];

  useEffect(() => {
    try {
      localStorage.setItem(CLAVE_BARRA, plegada ? '1' : '0');
    } catch {
      // Sin almacenamiento, la barra conserva su estado durante la sesión.
    }
  }, [plegada]);

  const refrescarContadores = useCallback(async () => {
    try {
      if (usuario.rol === 'profesor') {
        const [sugeridas, alertas] = await Promise.all([
          api.tutorias.listar({ estado: 'sugerida' }),
          api.alertas.listar({ leida: false }),
        ]);
        setContadores({ tutorias: sugeridas.length, alertas: alertas.length });
      } else if (usuario.rol === 'estudiante') {
        const tutorias = await api.tutorias.listar();
        setContadores({
          tutorias: tutorias.filter((t) => t.estado === 'asignada' || t.estado === 'en_progreso').length,
          alertas: 0,
        });
      }
    } catch {
      // Los contadores son informativos; un fallo no bloquea la navegación.
    }
  }, [usuario.rol]);

  useEffect(() => {
    refrescarContadores();
  }, [refrescarContadores]);

  useEffect(() => {
    if (!bienvenida) return undefined;
    const temporizador = window.setTimeout(() => setBienvenida(null), 2100);
    return () => window.clearTimeout(temporizador);
  }, [bienvenida]);

  useEffect(() => {
    function refrescarSiVisible() {
      if (document.visibilityState === 'hidden') return;
      refrescarContadores();
    }
    const intervalo = window.setInterval(refrescarSiVisible, 30000);
    window.addEventListener('focus', refrescarSiVisible);
    document.addEventListener('visibilitychange', refrescarSiVisible);
    return () => {
      window.clearInterval(intervalo);
      window.removeEventListener('focus', refrescarSiVisible);
      document.removeEventListener('visibilitychange', refrescarSiVisible);
    };
  }, [refrescarContadores]);

  useEffect(() => {
    if (primeraRuta.current) {
      primeraRuta.current = false;
      return;
    }
    refrescarContadores();
    document.querySelector('#contenido-principal h1')?.focus();
  }, [ubicacion.pathname, refrescarContadores]);

  function renderizarDestinos() {
    return (
      <ul className={styles.lista}>
        {destinos.map((destino) => {
          const Icono = destino.icono;
          const cantidad = destino.contador ? contadores[destino.contador] : 0;
          return (
            <li key={destino.a}>
              <NavLink
                to={destino.a}
                title={plegada ? destino.etiqueta : undefined}
                className={({ isActive }) =>
                  [styles.enlace, isActive ? styles.activo : ''].filter(Boolean).join(' ')
                }
              >
                <Icono size={20} aria-hidden="true" />
                <span className={styles.etiqueta}>{destino.etiqueta}</span>
                {cantidad > 0 && (
                  <span className={styles.contador}>
                    {cantidad}
                    <span className="solo-lectores"> pendientes</span>
                  </span>
                )}
              </NavLink>
            </li>
          );
        })}
      </ul>
    );
  }

  const etiquetaPlegar = plegada ? 'Desplegar barra lateral' : 'Plegar barra lateral';

  return (
    <div className={[styles.shell, plegada ? styles.shellPlegada : ''].filter(Boolean).join(' ')}>
      <a href="#contenido-principal" className="saltar-contenido">
        Saltar al contenido
      </a>

      <aside className={[styles.lateral, plegada ? styles.plegada : ''].filter(Boolean).join(' ')}>
        <div className={styles.marca}>
          <div className={styles.marcaPrincipal}>
            <span className={styles.logoMarca} aria-hidden="true">
              <BookOpen size={20} strokeWidth={2.4} />
            </span>
            {plegada ? (
              <span className="solo-lectores">Tutorías</span>
            ) : (
              <div className={styles.marcaTexto}>
                <span className={styles.logo}>Tutorías</span>
                <span className={styles.panel}>{PANEL[usuario.rol]}</span>
              </div>
            )}
          </div>
          <button
            type="button"
            className={styles.botonPlegar}
            onClick={() => setPlegada((actual) => !actual)}
            aria-label={etiquetaPlegar}
            aria-expanded={!plegada}
            title={etiquetaPlegar}
          >
            {plegada ? (
              <PanelLeftOpen size={18} aria-hidden="true" />
            ) : (
              <PanelLeftClose size={18} aria-hidden="true" />
            )}
          </button>
        </div>
        <nav aria-label="Navegación principal" className={styles.navLateral}>
          {renderizarDestinos()}
        </nav>
        <div className={styles.cuentaLateral}>
          <BotonTema
            variante="lateral"
            mostrarTexto={!plegada}
            className={plegada ? styles.temaPlegado : ''}
          />
          <MenuCuenta lateral compacto={plegada} />
        </div>
      </aside>

      <header className={styles.barraSuperior}>
        <div className={styles.marcaSuperior}>
          <span className={styles.logoMarca} aria-hidden="true">
            <BookOpen size={18} strokeWidth={2.4} />
          </span>
          <span className={styles.logo}>Tutorías</span>
        </div>
        <div className={styles.barraAcciones}>
          <BotonTema variante="superficie" />
          <MenuCuenta compacto />
        </div>
      </header>

      <main id="contenido-principal" className={styles.contenido} tabIndex={-1}>
        <div className="contenedor">
          <div key={ubicacion.pathname} className={styles.pagina}>
            <Outlet context={{ contadores, refrescarContadores }} />
          </div>
        </div>
      </main>

      <nav aria-label="Navegación principal" className={styles.navInferior}>
        {renderizarDestinos()}
      </nav>

      {bienvenida && <BienvenidaOverlay nombre={bienvenida.nombre} />}
    </div>
  );
}
