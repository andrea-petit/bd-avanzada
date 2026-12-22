import { EditorProgramacion } from '../../../components/dominio/EditorProgramacion.jsx';
import { ErrorState } from '../../../components/ui/ErrorState.jsx';
import { Skeleton } from '../../../components/ui/Skeleton.jsx';
import { useResource } from '../../../hooks/useResource.js';
import { api } from '../../../services/api.js';

export function TabProgramacion({ materia }) {
  const { data, cargando, error, recargar, setData } = useResource(
    (signal) => api.programacion.obtener(materia.id, { signal }),
    [materia.id],
  );

  if (cargando && !data) {
    return (
      <div className="pila" aria-busy="true">
        <span className="solo-lectores">Cargando la programación…</span>
        <Skeleton variante="bloque" />
        <Skeleton variante="bloque" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <ErrorState
        error={error}
        titulo="No pudimos cargar la programación."
        onReintentar={recargar}
      />
    );
  }

  return (
    <EditorProgramacion
      materiaId={materia.id}
      programacionInicial={data}
      onGuardada={(nueva) => setData(nueva)}
    />
  );
}
