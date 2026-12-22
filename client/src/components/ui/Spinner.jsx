import { LoaderCircle } from 'lucide-react';
import styles from './Spinner.module.css';

export function Spinner({ etiqueta = 'Cargando', tamano = 20, className = '' }) {
  return (
    <span className={[styles.envoltura, className].filter(Boolean).join(' ')} role="status">
      <LoaderCircle size={tamano} className={styles.girar} aria-hidden="true" />
      <span className="solo-lectores">{etiqueta}</span>
    </span>
  );
}
