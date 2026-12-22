import { Alert } from '../ui/Alert.jsx';
import { Badge } from '../ui/Badge.jsx';
import { Button } from '../ui/Button.jsx';
import { formatearFechaHora } from '../../services/formato.js';
import { NIVEL_COMPRENSION, etiquetaDe } from './etiquetas.js';
import styles from './TarjetaReporte.module.css';

export function TarjetaReporte({
  reporte,
  onMarcarLeido,
  marcando = false,
  mostrarLectura = false,
}) {
  if (!reporte) return null;
  const nivel = etiquetaDe(NIVEL_COMPRENSION, reporte.nivel_comprension);
  const puntos = Array.isArray(reporte.puntos_debiles) ? reporte.puntos_debiles : [];

  return (
    <article className={styles.reporte} aria-labelledby={`reporte-${reporte.id}`}>
      <header className={styles.cabecera}>
        <div>
          <p className={styles.antetitulo}>Informe de la tutoría</p>
          <h2 id={`reporte-${reporte.id}`} className={styles.titulo}>
            Resumen de la conversación
          </h2>
        </div>
        <Badge tono={nivel.tono}>{nivel.texto}</Badge>
      </header>

      <section className={styles.bloque}>
        <h3 className={styles.subtitulo}>Resumen</h3>
        <p className={styles.parrafo}>{reporte.resumen_ejecutivo}</p>
      </section>

      {puntos.length > 0 && (
        <section className={styles.bloque}>
          <h3 className={styles.subtitulo}>Puntos por reforzar</h3>
          <ul className={styles.lista}>
            {puntos.map((punto, indice) => (
              <li key={`${punto.tema}-${indice}`}>
                <strong>{punto.tema}</strong>
                <span>{punto.detalle}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={styles.bloque}>
        <h3 className={styles.subtitulo}>Recomendaciones</h3>
        <p className={styles.parrafo}>{reporte.recomendaciones}</p>
      </section>

      {reporte.requiere_alerta && (
        <Alert tono="aviso" titulo="El docente recibirá una alerta de seguimiento.">
          El informe indica que conviene acompañar este tema en clase.
        </Alert>
      )}

      <footer className={styles.pie}>
        <span className={styles.meta}>{formatearFechaHora(reporte.created_at)}</span>
        {mostrarLectura &&
          (reporte.leido_por_profesor ? (
            <Badge tono="ok">Leído</Badge>
          ) : (
            <Button variante="secondary" tamano="sm" onClick={onMarcarLeido} cargando={marcando}>
              Marcar como leído
            </Button>
          ))}
      </footer>
    </article>
  );
}
