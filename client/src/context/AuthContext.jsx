import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, configurarExpiracionSesion, guardarToken, obtenerToken } from '../services/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(null);
  const [cargando, setCargando] = useState(() => Boolean(obtenerToken()));

  const logout = useCallback(() => {
    guardarToken(null);
    setUsuario(null);
  }, []);

  useEffect(() => {
    configurarExpiracionSesion(logout);
    return () => configurarExpiracionSesion(null);
  }, [logout]);

  useEffect(() => {
    if (!obtenerToken()) {
      setCargando(false);
      return undefined;
    }
    let activo = true;
    api.auth
      .me()
      .then((datos) => {
        if (activo) setUsuario(datos);
      })
      .catch(() => {
        if (!activo) return;
        guardarToken(null);
        setUsuario(null);
      })
      .finally(() => {
        if (activo) setCargando(false);
      });
    return () => {
      activo = false;
    };
  }, []);

  const login = useCallback(async (credenciales) => {
    const { token, usuario: datosUsuario } = await api.auth.login(credenciales);
    guardarToken(token);
    setUsuario(datosUsuario);
    return datosUsuario;
  }, []);

  const value = useMemo(
    () => ({ usuario, cargando, login, logout }),
    [usuario, cargando, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

const AUTH_PREDETERMINADO = {
  usuario: null,
  cargando: false,
  login: async () => null,
  logout: () => {},
};

export function useAuth() {
  return useContext(AuthContext) ?? AUTH_PREDETERMINADO;
}
