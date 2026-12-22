import { Link } from 'react-router';
import { Badge } from '../ui/Badge.jsx';
import { Button } from '../ui/Button.jsx';
import { formatearFechaHora } from '../../services/formato.js';
import { SEVERIDAD_ALERTA, TIPO_ALERTA, etiquetaDe } from './etiquetas.js';
import styles from './ItemAlerta.module.css';

const LOMO = { alta: 'peligro', media: 'aviso', baja: 'neutral' };

export function ItemAlerta({ alerta, onMarcarLeida, marcando = false }) {
  const severidad = etiquetaDe(SEVERIDAD_ALERTA, alerta.severidad);

  return (
    <article
      className={[
        styles.item,
        styles[`lomo_${LOMO[alerta.severidad] ?? 'neutral'}`],
        alerta.leida ? styles.leida : '',
      ].filter(Boolean).join(' ')}
    >
      <header className={styles.cabecera}>
        <div className={styles.etiquetas}>
          <Badge tono={severidad.tono}>{severidad.texto}</Badge>
          <span className={styles.tipo}>{TIPO_ALERTA[alerta.tipo] ?? 'Alerta académica'}</span>
        </div>
        <time className={styles.fecha} dateTime={alerta.created_at}>
          {formatearFechaHora(alerta.created_at)}
        </time>
      </header>
      <p className={styles.mensaje}>{alerta.mensaje}</p>
      <footer className={styles.pie}>
        {alerta.tutoria_id && (
          <Link to={`/profesor/tutorias/${alerta.tutoria_id}`} className={styles.enlace}>
            Ver tutoría relacionada
          </Link>
        )}
        {alerta.leida ? (
          <span className={styles.leidaTexto}>
            Leída{alerta.leida_en ? ` el ${formatearFechaHora(alerta.leida_en)}` : ''}
          </span>
        ) : (
          <Button
            variante="secondary"
            tamano="sm"
            onClick={() => onMarcarLeida(alerta.id)}
            cargando={marcando}
          >
            Marcar como leída
          </Button>
        )}
      </footer>
    </article>
  );
}
