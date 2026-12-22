import { Link } from 'react-router';
import { Badge } from '../ui/Badge.jsx';
import { formatearFechaHora } from '../../services/formato.js';
import { ESTADO_TUTORIA, ORIGEN_TUTORIA, etiquetaDe } from './etiquetas.js';
import { PlazoTexto } from './PlazoTexto.jsx';
import styles from './TarjetaTutoria.module.css';

const LOMO = {
  sugerida: 'aviso',
  asignada: 'info',
  en_progreso: 'ia',
  completada: 'ok',
  vencida: 'peligro',
  rechazada: 'neutral',
};

export function TarjetaTutoria({ tutoria, a, rol = 'profesor', resaltarPlazo = false }) {
  const estado = etiquetaDe(ESTADO_TUTORIA, tutoria.estado);
  const esProfesor = rol === 'profesor';
  const titulo = esProfesor ? tutoria.estudiante_nombre : tutoria.materia_nombre;
  const corte = tutoria.numero_corte
    ? `Corte ${tutoria.numero_corte}: ${tutoria.nombre_corte}`
    : 'Sin corte específico';
  const contexto = esProfesor
    ? `${tutoria.materia_nombre} (${tutoria.materia_codigo}), ${corte}`
    : `${tutoria.materia_codigo}, ${corte}`;

  return (
    <article className={[styles.tarjeta, styles[`lomo_${LOMO[tutoria.estado] ?? 'neutral'}`]].join(' ')}>
      <header className={styles.cabecera}>
        <div>
          <h2 className={styles.titulo}>
            <Link to={a} className={styles.enlace}>{titulo}</Link>
          </h2>
          <p className={styles.contexto}>{contexto}</p>
        </div>
        <Badge tono={estado.tono}>{estado.texto}</Badge>
      </header>
      {tutoria.motivo && <p className={styles.motivo}>{tutoria.motivo}</p>}
      <footer className={styles.pie}>
        <span>{ORIGEN_TUTORIA[tutoria.origen] ?? 'Tutoría'}</span>
        <span>{formatearFechaHora(tutoria.created_at)}</span>
        <PlazoTexto
          fechaLimite={tutoria.fecha_limite}
          estado={tutoria.estado}
          resaltar={resaltarPlazo}
        />
      </footer>
    </article>
  );
}
