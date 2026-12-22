import { useId, useRef, useState } from 'react';
import { LogOut } from 'lucide-react';
import { useNavigate } from 'react-router';
import { useAuth } from '../../context/AuthContext.jsx';
import { NOMBRE_ROL } from '../dominio/etiquetas.js';
import styles from './MenuCuenta.module.css';

function iniciales(nombre = '') {
  return (
    nombre
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((parte) => parte[0]?.toUpperCase() ?? '')
      .join('') || '?'
  );
}

export function MenuCuenta({ compacto = false, lateral = false }) {
  const { usuario, logout } = useAuth();
  const navegar = useNavigate();
  const menuId = useId().replace(/:/g, '');
  const botonRef = useRef(null);
  const [posicion, setPosicion] = useState({ left: 12, top: 64 });

  function abrir() {
    const rect = botonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const ancho = 240;
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - ancho - 12));
    const abreArriba = rect.top > window.innerHeight / 2;
    setPosicion(
      abreArriba
        ? { left, bottom: window.innerHeight - rect.top + 8 }
        : { left, top: rect.bottom + 8 },
    );
  }

  function salir() {
    const menu = document.getElementById(menuId);
    if (menu && typeof menu.hidePopover === 'function') {
      try {
        menu.hidePopover();
      } catch {
        // El menú ya estaba cerrado.
      }
    }
    logout();
    navegar('/login', { replace: true });
  }

  if (!usuario) return null;

  return (
    <>
      <button
        ref={botonRef}
        type="button"
        popoverTarget={menuId}
        onClick={abrir}
        className={[styles.boton, lateral ? styles.botonLateral : '', compacto ? styles.compacto : '']
          .filter(Boolean)
          .join(' ')}
        aria-label={`Cuenta de ${usuario.nombre}`}
      >
        <span className={styles.avatar} aria-hidden="true">
          {iniciales(usuario.nombre)}
        </span>
        {!compacto && (
          <span className={styles.datos}>
            <span className={styles.nombre}>{usuario.nombre}</span>
            <span className={styles.rol}>{NOMBRE_ROL[usuario.rol] ?? usuario.rol}</span>
          </span>
        )}
      </button>
      <div id={menuId} popover="auto" className={styles.menu} style={posicion}>
        <div className={styles.menuCuenta}>
          <p className={styles.menuNombre}>{usuario.nombre}</p>
          <p className={styles.menuCorreo}>{usuario.correo}</p>
        </div>
        <button type="button" className={styles.salir} onClick={salir}>
          <LogOut size={18} aria-hidden="true" />
          Cerrar sesión
        </button>
      </div>
    </>
  );
}
