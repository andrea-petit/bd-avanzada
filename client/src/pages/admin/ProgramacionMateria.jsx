import { useParams } from 'react-router';
import { EditorProgramacion } from '../../components/dominio/EditorProgramacion.jsx';
import { PageHeader } from '../../components/layout/PageHeader.jsx';
import { ErrorState } from '../../components/ui/ErrorState.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { useResource } from '../../hooks/useResource.js';
import { api } from '../../services/api.js';

export function ProgramacionMateria() {
  useDocumentTitle('Programación de la materia');
  const { id } = useParams();
  const { data, cargando, error, recargar, setData } = useResource(async (signal) => {
    const [materia, programacion] = await Promise.all([
      api.materias.obtener(id, { signal }),
      api.programacion.obtener(id, { signal }),
    ]);
    return { materia, programacion };
  }, [id]);

  if (cargando && !data) {
    return (
      <div className="pila pila--holgada" aria-busy="true">
        <span className="solo-lectores">Cargando la programación…</span>
        <Skeleton variante="titulo" />
        <Skeleton variante="bloque" />
        <Skeleton variante="bloque" />
      </div>
    );
  }

  if (error && !data) {
    const sinSalida = error.status === 404 || error.status === 403;
    return (
      <div className="pila pila--holgada">
        <PageHeader
          volver={{ a: '/admin/materias', etiqueta: 'Materias' }}
          titulo="Programación de la materia"
        />
        <ErrorState
          error={error}
          titulo="No pudimos cargar la programación de esta materia."
          onReintentar={sinSalida ? undefined : recargar}
        />
      </div>
    );
  }

  if (!data) return null;
  const { materia, programacion } = data;

  return (
    <div className="pila pila--holgada">
      <PageHeader
        volver={{ a: '/admin/materias', etiqueta: 'Materias' }}
        titulo={`Programación de ${materia.nombre}`}
        descripcion={`${materia.codigo}, periodo ${materia.periodo}`}
      />
      <EditorProgramacion
        materiaId={materia.id}
        programacionInicial={programacion}
        onGuardada={(nueva) => {
          setData((previa) => ({ ...previa, programacion: nueva }));
        }}
      />
    </div>
  );
}
