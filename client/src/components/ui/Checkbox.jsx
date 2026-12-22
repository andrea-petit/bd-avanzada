import { useId } from 'react';
import styles from './Field.module.css';

export function Checkbox({ label, descripcion, id, className = '', ...props }) {
  const generado = useId();
  const inputId = id ?? generado;
  return (
    <label htmlFor={inputId} className={[styles.opcion, className].filter(Boolean).join(' ')}>
      <input id={inputId} type="checkbox" className={styles.casilla} {...props} />
      <span className={styles.opcionTexto}>
        <span className={styles.opcionTitulo}>{label}</span>
        {descripcion && <span className={styles.opcionDescripcion}>{descripcion}</span>}
      </span>
    </label>
  );
}
