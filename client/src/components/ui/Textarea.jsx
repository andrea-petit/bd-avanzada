import { useId } from 'react';
import styles from './Field.module.css';

export function Textarea({ label, hint, error, id, className = '', ...props }) {
  const generado = useId();
  const campoId = id ?? generado;
  const ayudaId = hint ? `${campoId}-ayuda` : undefined;
  const errorId = error ? `${campoId}-error` : undefined;

  return (
    <div className={styles.campo}>
      <label className={styles.etiqueta} htmlFor={campoId}>
        {label}
      </label>
      <textarea
        id={campoId}
        className={[styles.control, error ? styles.controlError : '', className].filter(Boolean).join(' ')}
        aria-invalid={error ? true : undefined}
        aria-describedby={[ayudaId, errorId].filter(Boolean).join(' ') || undefined}
        {...props}
      />
      {hint && !error && (
        <p id={ayudaId} className={styles.ayuda}>
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className={styles.error}>
          {error}
        </p>
      )}
    </div>
  );
}
