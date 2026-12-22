import styles from './Badge.module.css';

const TONOS = new Set(['neutral', 'info', 'ok', 'aviso', 'peligro', 'ia']);

export function Badge({ tono = 'neutral', children, className = '' }) {
  return (
    <span className={[styles.badge, styles[TONOS.has(tono) ? tono : 'neutral'], className].filter(Boolean).join(' ')}>
      {children}
    </span>
  );
}
