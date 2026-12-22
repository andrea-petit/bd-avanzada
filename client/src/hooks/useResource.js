import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Carga un recurso con cancelación. `dependencias` es el contrato explícito de recarga:
 * la función `cargar` puede cambiar en cada render sin disparar un bucle.
 */
export function useResource(cargar, dependencias = [], { habilitado = true } = {}) {
  const [estado, setEstado] = useState({ data: null, cargando: habilitado, error: null });
  const [version, setVersion] = useState(0);
  const cargarRef = useRef(cargar);
  cargarRef.current = cargar;

  useEffect(() => {
    if (!habilitado) {
      setEstado({ data: null, cargando: false, error: null });
      return undefined;
    }
    const control = new AbortController();
    let activo = true;
    setEstado((previo) => ({ ...previo, cargando: true, error: null }));

    Promise.resolve(cargarRef.current(control.signal))
      .then((data) => {
        if (activo) setEstado({ data, cargando: false, error: null });
      })
      .catch((error) => {
        if (!activo || error?.name === 'AbortError') return;
        setEstado((previo) => ({ ...previo, cargando: false, error }));
      });

    return () => {
      activo = false;
      control.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dependencias declaradas por la página
  }, [...dependencias, habilitado, version]);

  const recargar = useCallback(() => setVersion((actual) => actual + 1), []);

  const setData = useCallback((actualizador) => {
    setEstado((previo) => ({
      ...previo,
      data: typeof actualizador === 'function' ? actualizador(previo.data) : actualizador,
    }));
  }, []);

  return { ...estado, recargar, setData };
}
