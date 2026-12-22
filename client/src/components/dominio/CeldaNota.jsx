import { useId } from 'react';
import styles from './CeldaNota.module.css';

export function CeldaNota({ valor, onCambiar, onBlur, etiqueta, error, disabled = false }) {
  const errorId = useId();
  return (
    <span className={styles.envoltura}>
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        className={[styles.celda, error ? styles.error : ''].filter(Boolean).join(' ')}
        value={valor ?? ''}
        onChange={(evento) => onCambiar(evento.target.value)}
        onBlur={onBlur}
        aria-label={etiqueta}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        title={error || undefined}
        placeholder="—"
        maxLength={8}
        disabled={disabled}
      />
      {error && <span id={errorId} className="solo-lectores">{error}</span>}
    </span>
  );
}
