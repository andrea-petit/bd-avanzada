import styles from './Skeleton.module.css';

export function Skeleton({ variante = 'linea', lineas = 3, className = '' }) {
  if (variante === 'parrafo') {
    return (
      <div className={[styles.parrafo, className].filter(Boolean).join(' ')} aria-hidden="true">
        {Array.from({ length: lineas }, (_, indice) => (
          <span key={indice} className={styles.hueso} style={{ width: `${100 - indice * 12}%` }} />
        ))}
      </div>
    );
  }
  return <span className={[styles.hueso, styles[variante], className].filter(Boolean).join(' ')} aria-hidden="true" />;
}
