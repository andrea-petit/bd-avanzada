import { LoaderCircle } from 'lucide-react';
import styles from './Button.module.css';

export function Button({
  variante = 'primary',
  tamano = 'md',
  cargando = false,
  iconoIzquierda: IconoIzquierda,
  iconoDerecha: IconoDerecha,
  children,
  disabled,
  type = 'button',
  className = '',
  ref,
  ...props
}) {
  const clases = [styles.boton, styles[variante], styles[tamano], className].filter(Boolean).join(' ');

  return (
    <button
      ref={ref}
      type={type}
      className={clases}
      disabled={disabled || cargando}
      aria-busy={cargando || undefined}
      {...props}
    >
      {cargando ? (
        <LoaderCircle className={styles.spinner} size={18} aria-hidden="true" />
      ) : (
        IconoIzquierda && <IconoIzquierda size={18} aria-hidden="true" />
      )}
      <span>{children}</span>
      {!cargando && IconoDerecha && <IconoDerecha size={18} aria-hidden="true" />}
    </button>
  );
}
