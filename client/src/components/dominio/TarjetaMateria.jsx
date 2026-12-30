import { Link } from 'react-router';
import { ArrowRight, BookOpen } from 'lucide-react';
import { Badge } from '../ui/Badge.jsx';
import { ProgressBar } from '../ui/ProgressBar.jsx';
import { formatearNota } from '../../services/formato.js';
import styles from './TarjetaMateria.module.css';

export function TarjetaMateria({ materia, a, rol, resumen = null, resaltar = false }) {
  const esEstudiante = rol === 'estudiante';
  const promedio = resumen?.promedio ?? null;
  const enRiesgo = Boolean(resumen?.enRiesgo);

  return (
    <article className={[styles.tarjeta, enRiesgo ? styles.riesgo : ''].filter(Boolean).join(' ')}>
      <header className={styles.cabecera}>
        <span className={styles.icono} aria-hidden="true">
          <BookOpen size={20} strokeWidth={2.3} />
        </span>
        {esEstudiante && promedio != null && (
          <Badge tono={enRiesgo ? 'peligro' : 'ok'}>{enRiesgo ? 'En riesgo' : 'Aprobada'}</Badge>
        )}
      </header>

      <div className={styles.titulos}>
        <p className={styles.codigo}>{materia.codigo}</p>
        <h2 className={styles.titulo}>
          <Link to={a} className={styles.enlace}>{materia.nombre}</Link>
        </h2>
        <p className={styles.periodo}>Periodo {materia.periodo}</p>
      </div>

      {esEstudiante ? (
        promedio == null ? (
          <p className={styles.sinDatos}>Sin calificaciones todavía</p>
        ) : (
          <div className={styles.promedio}>
            <p className={styles.cifra}>
              <strong className={resaltar && enRiesgo ? 'marcador marcadorNota' : undefined}>
                {formatearNota(promedio)}
              </strong>
              <span> / {materia.escala_maxima}</span>
            </p>
            <ProgressBar
              valor={promedio}
              maximo={materia.escala_maxima}
              umbral={materia.nota_aprobatoria}
              etiqueta={`Promedio ${formatearNota(promedio)} de ${materia.escala_maxima}. Apruebas con ${materia.nota_aprobatoria}.`}
            />
            <p className={styles.umbral}>Apruebas con {materia.nota_aprobatoria}</p>
          </div>
        )
      ) : (
        <dl className={styles.datos}>
          <div>
            <dt>Escala</dt>
            <dd>0 a {materia.escala_maxima}</dd>
          </div>
          <div>
            <dt>Nota aprobatoria</dt>
            <dd>{materia.nota_aprobatoria}</dd>
          </div>
          <div>
            <dt>Asistencia mínima</dt>
            <dd>{materia.porcentaje_min_asistencia}%</dd>
          </div>
        </dl>
      )}

      <footer className={styles.pie}>
        <p className={styles.accion} aria-hidden="true">
          {esEstudiante ? 'Ver notas por corte' : 'Gestionar materia'}
        </p>
        <span className={styles.flecha} aria-hidden="true">
          <ArrowRight size={18} strokeWidth={2.4} />
        </span>
      </footer>
    </article>
  );
}
