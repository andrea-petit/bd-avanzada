import { ChevronLeft } from 'lucide-react';
import { Link } from 'react-router';
import styles from './PageHeader.module.css';

export function PageHeader({ titulo, descripcion, acciones, volver }) {
  return (
    <header className={styles.encabezado}>
      {volver && (
        <Link to={volver.a} className={styles.volver}>
          <ChevronLeft size={18} aria-hidden="true" />
          {volver.etiqueta}
        </Link>
      )}
      <div className={styles.fila}>
        <div className={styles.titulos}>
          <h1 className={styles.titulo} tabIndex={-1}>{titulo}</h1>
          {descripcion && <p className={styles.descripcion}>{descripcion}</p>}
        </div>
        {acciones && <div className={styles.acciones}>{acciones}</div>}
      </div>
    </header>
  );
}
