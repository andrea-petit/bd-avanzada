import { useId } from 'react';
import styles from './Field.module.css';

export function Input({ label, hint, error, id, className = '', ...props }) {
  const generado = useId();
  const inputId = id ?? generado;
  const ayudaId = hint ? `${inputId}-ayuda` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;

  return (
    <div className={styles.campo}>
      <label className={styles.etiqueta} htmlFor={inputId}>
        {label}
      </label>
      <input
        id={inputId}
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
