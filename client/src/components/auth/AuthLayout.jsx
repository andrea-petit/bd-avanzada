import { BotonTema } from '../ui/BotonTema.jsx';
import styles from './AuthLayout.module.css';

export function AuthLayout({ titulo, descripcion, children }) {
  return (
    <main className={styles.pagina}>
      <div className={styles.fondo} aria-hidden="true">
        <span className={styles.orbeUno} />
        <span className={styles.orbeDos} />
        <span className={styles.trama} />
      </div>

      <BotonTema variante="sobreOscuro" className={styles.tema} />

      <section className={styles.tarjeta}>
        <div className={styles.marca}>
          <span className={styles.logo}>Tutorías</span>
          <span className={styles.lema}>Sala de estudio</span>
        </div>

        <header className={styles.encabezado}>
          <h1 className={styles.titulo}>{titulo}</h1>
          {descripcion && <p className={styles.descripcion}>{descripcion}</p>}
        </header>

        <div className="pila">{children}</div>
      </section>

      <p className={styles.piePagina}>
        Notas, tutorías con IA y seguimiento docente en un solo lugar.
      </p>
    </main>
  );
}
