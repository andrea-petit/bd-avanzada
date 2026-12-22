import { Navigate, Outlet, useLocation } from 'react-router';
import { Spinner } from '../components/ui/Spinner.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { inicioPorRol } from './inicioPorRol.js';

export function RequireAuth({ rol }) {
  const { usuario, cargando } = useAuth();
  const ubicacion = useLocation();

  if (cargando) {
    return (
      <div className="cargando-sesion">
        <Spinner etiqueta="Cargando tu sesión" tamano={28} />
      </div>
    );
  }
  if (!usuario) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ desde: `${ubicacion.pathname}${ubicacion.search}`, motivo: 'sesion-expirada' }}
      />
    );
  }
  if (rol && usuario.rol !== rol) {
    return <Navigate to={inicioPorRol(usuario.rol)} replace />;
  }
  return <Outlet />;
}
