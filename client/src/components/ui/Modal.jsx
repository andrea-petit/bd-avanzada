import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import { IconButton } from './IconButton.jsx';
import styles from './Modal.module.css';

export function Modal({ abierto, titulo, descripcion, onCerrar, children, pie }) {
  const ref = useRef(null);
  const disparadorRef = useRef(null);
  const tituloId = useId();
  const descripcionId = useId();

  useEffect(() => {
    const dialogo = ref.current;
    if (!dialogo) return;
    if (abierto && !dialogo.open) {
      disparadorRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dialogo.showModal();
      const destino = dialogo.querySelector('[data-autofocus]');
      if (destino instanceof HTMLElement) destino.focus();
    } else if (!abierto && dialogo.open) {
      dialogo.close();
      const disparador = disparadorRef.current;
      disparadorRef.current = null;
      if (disparador && disparador.isConnected) disparador.focus();
    }
  }, [abierto]);

  return (
    <dialog
      ref={ref}
      className={styles.dialogo}
      aria-labelledby={tituloId}
      aria-describedby={descripcion ? descripcionId : undefined}
      onCancel={(evento) => {
        evento.preventDefault();
        onCerrar();
      }}
      onClick={(evento) => {
        if (evento.target === ref.current) onCerrar();
      }}
      onClose={() => {
        if (abierto) onCerrar();
      }}
    >
      <div className={styles.hoja}>
        <header className={styles.cabecera}>
          <div className={styles.titulos}>
            <h2 id={tituloId} className={styles.titulo}>{titulo}</h2>
            {descripcion && <p id={descripcionId} className={styles.descripcion}>{descripcion}</p>}
          </div>
          <IconButton etiqueta="Cerrar ventana" icono={X} onClick={onCerrar} />
        </header>
        <div className={styles.cuerpo}>{children}</div>
        {pie && <footer className={styles.pie}>{pie}</footer>}
      </div>
    </dialog>
  );
}
