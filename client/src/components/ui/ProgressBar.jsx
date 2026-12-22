import styles from './ProgressBar.module.css';

export function ProgressBar({ valor, maximo, umbral, etiqueta, tono = 'auto', className = '' }) {
  const seguro = Math.min(Math.max(Number(valor) || 0, 0), maximo);
  const porcentaje = maximo > 0 ? (seguro / maximo) * 100 : 0;
  const umbralPct = umbral != null && maximo > 0 ? Math.min(100, (umbral / maximo) * 100) : null;
  const tonoFinal = tono !== 'auto' ? tono : umbral != null && seguro < umbral ? 'peligro' : 'ok';

  return (
    <div
      className={[styles.riel, className].filter(Boolean).join(' ')}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={maximo}
      aria-valuenow={seguro}
      aria-valuetext={etiqueta ?? `${seguro} de ${maximo}`}
    >
      <span
        className={`${styles.relleno} ${styles[tonoFinal]}`}
        style={{ '--valor': `${porcentaje}%` }}
      />
      {umbralPct != null && (
        <span className={styles.umbral} style={{ left: `${umbralPct}%` }} aria-hidden="true" />
      )}
    </div>
  );
}
