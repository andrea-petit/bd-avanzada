import styles from './BienvenidaOverlay.module.css';

export function BienvenidaOverlay({ nombre }) {
  const primerNombre = String(nombre ?? '').trim().split(/\s+/)[0];
  return (
    <div className={styles.overlay} role="status" aria-live="polite">
      <div className={styles.escena}>
        <span className={styles.aro} aria-hidden="true" />
        <span className={`${styles.destello} ${styles.destelloUno}`} aria-hidden="true" />
        <span className={`${styles.destello} ${styles.destelloDos}`} aria-hidden="true" />
        <span className={`${styles.destello} ${styles.destelloTres}`} aria-hidden="true" />
        <div className={styles.libros} aria-hidden="true">
          <span className={`${styles.libro} ${styles.libroUno}`} />
          <span className={`${styles.libro} ${styles.libroDos}`} />
          <span className={`${styles.libro} ${styles.libroTres}`} />
        </div>
      </div>
      <p className={styles.texto}>
        ¡Bienvenido{primerNombre ? `, ${primerNombre}` : ''}!
      </p>
    </div>
  );
}
