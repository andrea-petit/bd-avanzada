import styles from './Sheet.module.css';

export function Sheet({ titulo, descripcion, acciones, tono, children, className = '' }) {
  return (
    <section className={[styles.hoja, tono ? styles[`lomo_${tono}`] : '', className].filter(Boolean).join(' ')}>
      {(titulo || acciones) && (
        <header className={styles.cabecera}>
          <div className={styles.titulos}>
            {titulo && <h2 className={styles.titulo}>{titulo}</h2>}
            {descripcion && <p className={styles.descripcion}>{descripcion}</p>}
          </div>
          {acciones && <div className={styles.acciones}>{acciones}</div>}
        </header>
      )}
      <div className={styles.cuerpo}>{children}</div>
    </section>
  );
}
