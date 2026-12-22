import { Save, Undo2 } from 'lucide-react';
import { Button } from './Button.jsx';
import styles from './BarraGuardado.module.css';

export function BarraGuardado({
  pendientes,
  onGuardar,
  onDescartar,
  guardando = false,
  deshabilitarGuardar = false,
  texto = 'cambios sin guardar',
  textoGuardar = 'Guardar cambios',
}) {
  if (!pendientes) return null;
  return (
    <div className={styles.barra} role="region" aria-label="Cambios sin guardar">
      <p className={styles.texto} aria-live="polite">
        {pendientes} {texto}
      </p>
      <div className={styles.acciones}>
        <Button variante="ghost" tamano="sm" iconoIzquierda={Undo2} onClick={onDescartar} disabled={guardando}>
          Descartar
        </Button>
        <Button
          tamano="sm"
          iconoIzquierda={Save}
          onClick={onGuardar}
          cargando={guardando}
          disabled={deshabilitarGuardar}
        >
          {textoGuardar}
        </Button>
      </div>
    </div>
  );
}
