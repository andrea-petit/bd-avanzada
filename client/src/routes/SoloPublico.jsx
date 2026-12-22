import { Navigate, Outlet } from 'react-router';
import { Spinner } from '../components/ui/Spinner.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { inicioPorRol } from './inicioPorRol.js';

export function SoloPublico() {
  const { usuario, cargando } = useAuth();
  if (cargando) {
    return (
      <div className="cargando-sesion">
        <Spinner etiqueta="Cargando tu sesión" tamano={28} />
      </div>
    );
  }
  if (usuario) return <Navigate to={inicioPorRol(usuario.rol)} replace />;
  return <Outlet />;
}
