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
  profesor: 'Panel del profesor',
  estudiante: 'Panel del estudiante',
  admin: 'Panel de administración',
};

const CONTEXTO_PREDETERMINADO = {
  contadores: null,
  refrescarContadores: () => {},
};

const CLAVE_BARRA = 'tutoria.barra-plegada';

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
    if (primeraRuta.current) {
      primeraRuta.current = false;
      return;
    }
    document.querySelector('#contenido-principal h1')?.focus();
  }, [ubicacion.pathname]);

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
          {plegada ? (
            <span className={styles.logoMono}>
              <span aria-hidden="true">T</span>
              <span className="solo-lectores">Tutorías</span>
            </span>
          ) : (
            <div className={styles.marcaTexto}>
              <span className={styles.logo}>Tutorías</span>
              <span className={styles.panel}>{PANEL[usuario.rol]}</span>
            </div>
          )}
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
        <span className={styles.logo}>Tutorías</span>
        <div className={styles.barraAcciones}>
          <BotonTema variante="superficie" />
          <MenuCuenta compacto />
        </div>
      </header>

      <main id="contenido-principal" className={styles.contenido} tabIndex={-1}>
        <div className="contenedor">
          <Outlet context={{ contadores, refrescarContadores }} />
        </div>
      </main>

      <nav aria-label="Navegación principal" className={styles.navInferior}>
        {renderizarDestinos()}
      </nav>
    </div>
  );
}
