import { Link } from 'react-router';
import { Pencil, RotateCw } from 'lucide-react';
import { useAppShell } from '../../../components/layout/AppShell.jsx';
import { Alert } from '../../../components/ui/Alert.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import { ErrorState } from '../../../components/ui/ErrorState.jsx';
import { Sheet } from '../../../components/ui/Sheet.jsx';
import { Skeleton } from '../../../components/ui/Skeleton.jsx';
import { useToast } from '../../../context/ToastContext.jsx';
import { useMutation } from '../../../hooks/useMutation.js';
import { useResource } from '../../../hooks/useResource.js';
import { api } from '../../../services/api.js';
import { mensajeDeError } from '../../../services/codigosError.js';
import estilos from '../../../styles/paginas.module.css';

export function TabResumen({ materia, onEditar }) {
  const { refrescarContadores } = useAppShell();
  const { notificar } = useToast();
  const { data, cargando, error, recargar } = useResource(async (signal) => {
    const [estudiantes, tutorias] = await Promise.all([
      api.materias.estudiantes(materia.id, { signal }),
      api.tutorias.listar({ materia_id: materia.id }, { signal }),
    ]);
    return { estudiantes, tutorias };
  }, [materia.id]);
  const evaluar = useMutation(() => api.materias.evaluarRiesgo(materia.id));

  async function recalcular() {
    const resultado = await evaluar.ejecutar();
    if (!resultado.ok) return;
    const tutorias = Number(resultado.data?.tutoriasCreadas) || 0;
    const alertas = Number(resultado.data?.alertasCreadas) || 0;
    if (tutorias > 0 || alertas > 0) {
      notificar(`Revisión lista: ${tutorias} tutorías sugeridas y ${alertas} alertas nuevas.`);
    } else {
      notificar('Revisión lista. No hay tutorías ni alertas nuevas.');
    }
    refrescarContadores();
    recargar();
  }

  if (cargando && !data) {
    return (
      <div className="pila" aria-busy="true">
        <span className="solo-lectores">Cargando el resumen de la materia…</span>
        <Skeleton variante="bloque" />
        <Skeleton variante="bloque" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <ErrorState
        error={error}
        titulo="No pudimos cargar esta materia."
        onReintentar={recargar}
      />
    );
  }

  if (!data) return null;

  const estudiantes = data.estudiantes ?? [];
  const tutorias = data.tutorias ?? [];
  const abiertas = tutorias.filter(
    (tutoria) => tutoria.estado === 'asignada' || tutoria.estado === 'en_progreso',
  ).length;
  const sugeridas = tutorias.filter((tutoria) => tutoria.estado === 'sugerida').length;

  return (
    <div className="pila pila--holgada">
      <div className={estilos.franja}>
        <div className={estilos.bloque}>
          <p className={estilos.etiqueta}>Estudiantes</p>
          <p className={estilos.cifra}>{estudiantes.length}</p>
        </div>
        <div className={estilos.bloque}>
          <p className={estilos.etiqueta}>Tutorías abiertas</p>
          <p className={estilos.cifra}>{abiertas}</p>
        </div>
        <div className={estilos.bloque}>
          <p className={estilos.etiqueta}>Sugerencias por revisar</p>
          <p className={estilos.cifra}>
            {sugeridas > 0 ? <span className="marcador">{sugeridas}</span> : sugeridas}
          </p>
        </div>
      </div>

      {estudiantes.length === 0 && (
        <Alert tono="info" titulo="Aún no hay estudiantes en esta materia.">
          Inscríbelos en la pestaña Estudiantes para empezar a registrar notas y asistencia.
        </Alert>
      )}

      <Sheet
        titulo="Configuración de la materia"
        acciones={
          <Button variante="secondary" tamano="sm" iconoIzquierda={Pencil} onClick={onEditar}>
            Editar materia
          </Button>
        }
      >
        <dl className={estilos.dl}>
          <div>
            <dt>Escala</dt>
            <dd>0 a {materia.escala_maxima}</dd>
          </div>
          <div>
            <dt>Nota aprobatoria</dt>
            <dd>{materia.nota_aprobatoria}</dd>
          </div>
          <div>
            <dt>Asistencia mínima</dt>
            <dd>{materia.porcentaje_min_asistencia}%</dd>
          </div>
          <div>
            <dt>Máximo de ausencias</dt>
            <dd>{materia.max_ausencias}</dd>
          </div>
        </dl>
      </Sheet>

      <Sheet
        titulo="Revisión de riesgo"
        acciones={
          <Button
            iconoIzquierda={RotateCw}
            onClick={recalcular}
            cargando={evaluar.cargando}
          >
            Recalcular riesgo
          </Button>
        }
      >
        <div className="pila">
          <p>
            Revisa las notas y asistencias registradas. El sistema sugiere tutorías y crea alertas
            para los estudiantes que lo necesiten.
          </p>
          {evaluar.error && (
            <Alert tono="peligro" titulo="No pudimos recalcular el riesgo.">
              {mensajeDeError(evaluar.error)}
            </Alert>
          )}
          <p>
            <Link
              to={`/profesor/tutorias?materia=${materia.id}`}
              className={estilos.enlaceBloque}
            >
              Ver tutorías de esta materia
            </Link>
          </p>
        </div>
      </Sheet>
    </div>
  );
}
