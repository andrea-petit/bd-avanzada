import styles from './Estados.module.css';

export function EmptyState({ icono: Icono, titulo, children, accion }) {
  return (
    <div className={styles.estado}>
      {Icono && (
        <span className={styles.icono} aria-hidden="true">
          <Icono size={28} strokeWidth={1.5} />
        </span>
      )}
      <h2 className={styles.titulo}>{titulo}</h2>
      {children && <p className={styles.texto}>{children}</p>}
      {accion && <div className={styles.accion}>{accion}</div>}
    </div>
  );
}
