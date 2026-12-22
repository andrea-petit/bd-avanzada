import { CloudOff, RotateCw } from 'lucide-react';
import { mensajeDeError } from '../../services/codigosError.js';
import { Button } from './Button.jsx';
import styles from './Estados.module.css';

export function ErrorState({ error, titulo = 'No pudimos cargar esta sección', onReintentar, accion }) {
  return (
    <div className={styles.estado} role="alert">
      <span className={styles.icono} aria-hidden="true">
        <CloudOff size={28} strokeWidth={1.5} />
      </span>
      <h2 className={styles.titulo}>{titulo}</h2>
      <p className={styles.texto}>{mensajeDeError(error)}</p>
      {onReintentar && (
        <div className={styles.accion}>
          <Button variante="secondary" iconoIzquierda={RotateCw} onClick={onReintentar}>
            Reintentar
          </Button>
        </div>
      )}
      {accion && <div className={styles.accion}>{accion}</div>}
    </div>
  );
}
