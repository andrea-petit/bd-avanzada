import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const CLAVE = 'tutoria.tema';
const TemaContext = createContext({ tema: 'claro', alternarTema: () => {} });

function leerGuardado() {
  try {
    const valor = localStorage.getItem(CLAVE);
    if (valor === 'claro' || valor === 'oscuro') return valor;
  } catch {
    // Sin acceso a localStorage: seguimos con la preferencia del sistema.
  }
  return null;
}

function leerSistema() {
  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  ) {
    return 'oscuro';
  }
  return 'claro';
}

export function TemaProvider({ children }) {
  const [tema, setTema] = useState(() => leerGuardado() ?? leerSistema());

  useEffect(() => {
    const raiz = document.documentElement;
    if (tema === 'oscuro') raiz.dataset.tema = 'oscuro';
    else delete raiz.dataset.tema;
    raiz.style.colorScheme = tema === 'oscuro' ? 'dark' : 'light';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', tema === 'oscuro' ? '#070D1F' : '#0F1B3D');
    try {
      localStorage.setItem(CLAVE, tema);
    } catch {
      // La preferencia solo dura la sesión actual si no hay almacenamiento.
    }
  }, [tema]);

  const alternarTema = useCallback(() => {
    setTema((actual) => (actual === 'oscuro' ? 'claro' : 'oscuro'));
  }, []);

  const valor = useMemo(() => ({ tema, alternarTema }), [tema, alternarTema]);

  return <TemaContext.Provider value={valor}>{children}</TemaContext.Provider>;
}

export function useTema() {
  return useContext(TemaContext);
}
