import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Info, TriangleAlert, X } from 'lucide-react';
import styles from './Toast.module.css';

const ToastContext = createContext(null);
let siguienteId = 0;

const ICONOS = { ok: CheckCircle2, info: Info, error: TriangleAlert };

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const temporizadores = useRef(new Map());

  const descartar = useCallback((id) => {
    setToasts((lista) => lista.filter((toast) => toast.id !== id));
    const temporizador = temporizadores.current.get(id);
    if (temporizador) {
      clearTimeout(temporizador);
      temporizadores.current.delete(id);
    }
  }, []);

  const notificar = useCallback((mensaje, { tono = 'ok', duracion = 5000 } = {}) => {
    const id = ++siguienteId;
    setToasts((lista) => [...lista.slice(-2), { id, mensaje, tono }]);
    if (duracion > 0) {
      temporizadores.current.set(id, setTimeout(() => descartar(id), duracion));
    }
    return id;
  }, [descartar]);

  const value = useMemo(() => ({ notificar, descartar }), [notificar, descartar]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className={styles.region}>
        <ol className={styles.lista} aria-live="polite" aria-relevant="additions">
          {toasts.map((toast) => {
            const Icono = ICONOS[toast.tono] ?? Info;
            return (
              <li key={toast.id} className={`${styles.toast} ${styles[toast.tono]}`}>
                <Icono size={18} className={styles.icono} aria-hidden="true" />
                <p className={styles.mensaje}>{toast.mensaje}</p>
                <button
                  type="button"
                  className={styles.cerrar}
                  onClick={() => descartar(toast.id)}
                  aria-label="Descartar notificación"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const contexto = useContext(ToastContext);
  if (!contexto) throw new Error('useToast debe usarse dentro de ToastProvider');
  return contexto;
}
