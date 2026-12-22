import { formatearHora } from '../../services/formato.js';
import styles from './BurbujaChat.module.css';

export function BurbujaChat({ mensaje }) {
  if (mensaje.emisor === 'sistema') {
    return (
      <li className={styles.sistema}>
        <p>{mensaje.contenido}</p>
        <time dateTime={mensaje.created_at}>{formatearHora(mensaje.created_at)}</time>
      </li>
    );
  }

  const esEstudiante = mensaje.emisor === 'estudiante';
  return (
    <li className={[styles.burbuja, esEstudiante ? styles.estudiante : styles.ia].join(' ')}>
      {!esEstudiante && <span className={styles.autor}>Tutora IA</span>}
      <p className={styles.contenido}>{mensaje.contenido}</p>
      <time className={styles.hora} dateTime={mensaje.created_at}>
        {mensaje.enviando ? 'Enviando…' : formatearHora(mensaje.created_at)}
      </time>
    </li>
  );
}
