import styles from './Button.module.css';

export function IconButton({
  etiqueta,
  icono: Icono,
  variante = 'ghost',
  cargando = false,
  disabled,
  className = '',
  ...props
}) {
  return (
    <button
      type="button"
      className={[styles.boton, styles[variante], styles.icono, className].filter(Boolean).join(' ')}
      aria-label={etiqueta}
      title={etiqueta}
      disabled={disabled || cargando}
      aria-busy={cargando || undefined}
      {...props}
    >
      <Icono size={20} aria-hidden="true" className={cargando ? styles.spinner : undefined} />
    </button>
  );
}
