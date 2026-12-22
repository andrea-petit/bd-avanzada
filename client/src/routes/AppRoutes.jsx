import { Navigate, Route, Routes } from 'react-router';
import { AppShell } from '../components/layout/AppShell.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { ActivarCuenta } from '../pages/auth/ActivarCuenta.jsx';
import { Login } from '../pages/auth/Login.jsx';
import { Materias as MateriasAdmin } from '../pages/admin/Materias.jsx';
import { ProgramacionMateria } from '../pages/admin/ProgramacionMateria.jsx';
import { Usuarios } from '../pages/admin/Usuarios.jsx';
import { ChatTutoria } from '../pages/estudiante/ChatTutoria.jsx';
import { DetalleMateria } from '../pages/estudiante/DetalleMateria.jsx';
import { MisMaterias as MisMateriasEstudiante } from '../pages/estudiante/MisMaterias.jsx';
import { MisTutorias } from '../pages/estudiante/MisTutorias.jsx';
import { SolicitarTutoria } from '../pages/estudiante/SolicitarTutoria.jsx';
import { NoEncontrada } from '../pages/NoEncontrada.jsx';
import { Alertas } from '../pages/profesor/Alertas.jsx';
import { BandejaTutorias } from '../pages/profesor/BandejaTutorias.jsx';
import { DetalleTutoria } from '../pages/profesor/DetalleTutoria.jsx';
import { Materia } from '../pages/profesor/Materia.jsx';
import { MisMaterias as MisMateriasProfesor } from '../pages/profesor/MisMaterias.jsx';
import { RequireAuth } from './RequireAuth.jsx';
import { SoloPublico } from './SoloPublico.jsx';
import { inicioPorRol } from './inicioPorRol.js';

function Inicio() {
  const { usuario } = useAuth();
  return <Navigate to={inicioPorRol(usuario.rol)} replace />;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<SoloPublico />}>
        <Route path="/login" element={<Login />} />
        <Route path="/activar" element={<ActivarCuenta />} />
      </Route>

      <Route element={<RequireAuth />}>
        <Route element={<AppShell />}>
          <Route path="/" element={<Inicio />} />

          <Route element={<RequireAuth rol="profesor" />}>
            <Route path="/profesor" element={<Navigate to="/profesor/materias" replace />} />
            <Route path="/profesor/materias" element={<MisMateriasProfesor />} />
            <Route path="/profesor/materias/:id" element={<Materia />} />
            <Route path="/profesor/tutorias" element={<BandejaTutorias />} />
            <Route path="/profesor/tutorias/:id" element={<DetalleTutoria />} />
            <Route path="/profesor/alertas" element={<Alertas />} />
          </Route>

          <Route element={<RequireAuth rol="estudiante" />}>
            <Route path="/estudiante" element={<Navigate to="/estudiante/materias" replace />} />
            <Route path="/estudiante/materias" element={<MisMateriasEstudiante />} />
            <Route path="/estudiante/materias/:id" element={<DetalleMateria />} />
            <Route path="/estudiante/tutorias" element={<MisTutorias />} />
            <Route path="/estudiante/tutorias/:id" element={<ChatTutoria />} />
            <Route path="/estudiante/solicitar" element={<SolicitarTutoria />} />
          </Route>

          <Route element={<RequireAuth rol="admin" />}>
            <Route path="/admin" element={<Navigate to="/admin/materias" replace />} />
            <Route path="/admin/usuarios" element={<Usuarios />} />
            <Route path="/admin/materias" element={<MateriasAdmin />} />
            <Route path="/admin/materias/:id/programacion" element={<ProgramacionMateria />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<NoEncontrada />} />
    </Routes>
  );
}
