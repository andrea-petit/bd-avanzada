import { diferenciaEnDias, formatearFechaCorta } from '../../services/formato.js';
import styles from './PlazoTexto.module.css';

const CON_PLAZO = new Set(['asignada', 'en_progreso']);

export function PlazoTexto({ fechaLimite, estado, resaltar = false }) {
  if (!fechaLimite || !CON_PLAZO.has(estado)) return null;
  const dias = diferenciaEnDias(fechaLimite);
  let texto;
  if (dias === 0) texto = 'Vence hoy';
  else if (dias === 1) texto = 'Vence mañana';
  else if (dias > 1) texto = `Vence en ${dias} días`;
  else texto = `Venció hace ${Math.abs(dias)} ${Math.abs(dias) === 1 ? 'día' : 'días'}`;
  const urgente = dias <= 2;

  return (
    <p
      className={[
        styles.plazo,
        urgente ? styles.urgente : '',
        urgente && resaltar ? 'marcador' : '',
      ].filter(Boolean).join(' ')}
    >
      <time dateTime={fechaLimite}>{texto}</time>
      <span className={styles.fecha}> ({formatearFechaCorta(fechaLimite)})</span>
    </p>
  );
}
