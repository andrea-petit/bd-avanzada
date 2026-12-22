import { CheckCircle2, Info, TriangleAlert } from 'lucide-react';
import styles from './Alert.module.css';

const ICONOS = { info: Info, ok: CheckCircle2, aviso: TriangleAlert, peligro: TriangleAlert };

export function Alert({ tono = 'info', titulo, children, accion, className = '' }) {
  const Icono = ICONOS[tono] ?? Info;
  return (
    <div
      className={[styles.alerta, styles[tono], className].filter(Boolean).join(' ')}
      role={tono === 'peligro' ? 'alert' : undefined}
    >
      <Icono size={20} className={styles.icono} aria-hidden="true" />
      <div className={styles.contenido}>
        {titulo && <p className={styles.titulo}>{titulo}</p>}
        {children && <div className={styles.texto}>{children}</div>}
        {accion && <div className={styles.accion}>{accion}</div>}
      </div>
    </div>
  );
}
