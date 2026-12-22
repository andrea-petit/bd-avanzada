import { useCallback, useRef, useState } from 'react';

export function useMutation(fn) {
  const [estado, setEstado] = useState({ cargando: false, error: null });
  const fnRef = useRef(fn);
  fnRef.current = fn;

  const ejecutar = useCallback(async (...args) => {
    setEstado({ cargando: true, error: null });
    try {
      const data = await fnRef.current(...args);
      setEstado({ cargando: false, error: null });
      return { ok: true, data };
    } catch (error) {
      setEstado({ cargando: false, error });
      return { ok: false, error };
    }
  }, []);

  const limpiarError = useCallback(() => setEstado((previo) => ({ ...previo, error: null })), []);

  return { ...estado, ejecutar, limpiarError };
}
