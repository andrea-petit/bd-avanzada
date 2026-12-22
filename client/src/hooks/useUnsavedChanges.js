import { useEffect } from 'react';

/** Avisa al cerrar o recargar la pestaña si hay cambios sin guardar. */
export function useUnsavedChanges(activo) {
  useEffect(() => {
    if (!activo) return undefined;
    const manejar = (evento) => {
      evento.preventDefault();
      evento.returnValue = '';
    };
    window.addEventListener('beforeunload', manejar);
    return () => window.removeEventListener('beforeunload', manejar);
  }, [activo]);
}
