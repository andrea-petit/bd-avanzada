import { Link, useNavigate } from 'react-router';
import { ArrowRight, BookOpen, MessageSquare, PlusCircle, TrendingUp } from 'lucide-react';
import { TarjetaMateria } from '../../components/dominio/TarjetaMateria.jsx';
import { PageHeader } from '../../components/layout/PageHeader.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { ErrorState } from '../../components/ui/ErrorState.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { useResource } from '../../hooks/useResource.js';
import { api } from '../../services/api.js';
import { formatearNota } from '../../services/formato.js';
import dash from '../../styles/dashboard.module.css';
import estilos from '../../styles/paginas.module.css';

export function MisMaterias() {
  useDocumentTitle('Mis materias');
  const navigate = useNavigate();
  const { usuario } = useAuth();

  const { data, cargando, error, recargar } = useResource(async (signal) => {
    const materias = await api.materias.listar({ signal });
    const [notas, tutorias] = await Promise.all([
      Promise.all(
        materias.map((materia) => api.estudiante.misNotas(materia.id, { signal })),
      ),
      api.tutorias.listar({}, { signal }),
    ]);
    return {
      materias: materias.map((materia, indice) => ({ ...materia, notas: notas[indice] })),
      tutorias,
    };
  }, []);

  if (cargando && !data) {
    return (
      <div className="pila pila--holgada" aria-busy="true">
        <span className="solo-lectores">Cargando tus materias…</span>
        <PageHeader titulo="Mis materias" />
        <div className={estilos.franja}>
          <Skeleton variante="bloque" />
          <Skeleton variante="bloque" />
          <Skeleton variante="bloque" />
        </div>
        <div className="rejilla">
          <Skeleton variante="bloque" />
          <Skeleton variante="bloque" />
          <Skeleton variante="bloque" />
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="pila pila--holgada">
        <PageHeader titulo="Mis materias" />
        <ErrorState
          error={error}
          titulo="No pudimos cargar tus materias."
          onReintentar={recargar}
        />
      </div>
    );
  }

  const materiasBase = data?.materias ?? [];
  const tutorias = data?.tutorias ?? [];

  if (materiasBase.length === 0) {
    return (
      <div className="pila pila--holgada">
        <PageHeader titulo="Mis materias" />
        <EmptyState
          icono={BookOpen}
          titulo="Aún no tienes materias inscritas"
          accion={
            <Button onClick={() => navigate('/estudiante/tutorias')}>Ver mis tutorías</Button>
          }
        >
          Cuando tu profesor te inscriba, aparecerán aquí.
        </EmptyState>
      </div>
    );
  }

  const materias = materiasBase.map((materia) => {
    const promedio = materia.notas?.nota_final ?? null;
    return {
      ...materia,
      promedio,
      enRiesgo: promedio != null && promedio < materia.nota_aprobatoria,
    };
  });

  const conNotas = materias.filter((materia) => materia.promedio != null);
  const promedioGeneral =
    conNotas.length > 0
      ? conNotas.reduce((total, materia) => total + Number(materia.promedio), 0) / conNotas.length
      : null;
  const tutoriasAbiertas = tutorias.filter(
    (tutoria) => tutoria.estado === 'asignada' || tutoria.estado === 'en_progreso',
  ).length;

  const enRiesgo = materias.filter((materia) => materia.enRiesgo);
  const materiaMasBaja =
    enRiesgo.length > 0
      ? enRiesgo.reduce((peor, materia) =>
          Number(materia.promedio) < Number(peor.promedio) ? materia : peor,
        )
      : null;
  const resaltarId = materiaMasBaja ? materiaMasBaja.id : null;
  const resaltarTutorias = !materiaMasBaja && tutoriasAbiertas > 0;
  const periodo = materias[0]?.periodo;
  const escala = Number(materias[0]?.escala_maxima) || 20;
  const progresoAnillo =
    promedioGeneral != null
      ? Math.min(100, Math.max(0, (Number(promedioGeneral) / escala) * 100))
      : 0;
  const nombre = usuario?.nombre?.split(/\s+/)[0] || 'estudiante';

  return (
    <div className="pila pila--holgada">
      <section className={dash.hero} aria-labelledby="titulo-panel">
        <div className={dash.heroContenido}>
          <h1 id="titulo-panel" className={dash.heroTitulo} tabIndex={-1}>
            Hola, {nombre}
          </h1>
          <p className={dash.heroDescripcion}>
            {periodo
              ? `Tu periodo ${periodo} y el avance de cada materia, en un solo lugar.`
              : 'Tu avance académico y tus tutorías, en un solo lugar.'}
          </p>
          <div className={dash.heroAcciones}>
            <Link to="/estudiante/solicitar" className={dash.botonPrimario}>
              Solicitar tutoría
              <ArrowRight size={18} aria-hidden="true" />
            </Link>
            <Link to="/estudiante/tutorias" className={dash.botonSecundario}>
              Mis tutorías
            </Link>
          </div>
        </div>

        <div className={dash.heroVisual} aria-hidden="true">
          <div className={`${dash.aro} ${dash.aroProgreso}`}>
            <svg className={dash.aroSvg} viewBox="0 0 120 120" focusable="false">
              <circle className={dash.aroPista} cx="60" cy="60" r="52" pathLength="100" />
              <circle
                className={dash.aroArco}
                cx="60"
                cy="60"
                r="52"
                pathLength="100"
                style={{ strokeDashoffset: Math.round((100 - progresoAnillo) * 10) / 10 }}
              />
            </svg>
            <div className={dash.aroInterior}>
              <span className={dash.aroCifra}>
                {promedioGeneral != null ? formatearNota(promedioGeneral) : '—'}
              </span>
              <span className={dash.aroTexto}>promedio general</span>
            </div>
          </div>
          <span className={dash.aroPunto} />
          <span className={dash.aroPuntoDos} />
        </div>
      </section>

      <div className={dash.stats}>
        <article className={dash.stat}>
          <span className={`${dash.statIcono} ${dash.statIconoOk}`}>
            <TrendingUp size={22} aria-hidden="true" />
          </span>
          <div className={dash.statCuerpo}>
            <p className={dash.statEtiqueta}>Promedio general</p>
            <p className={dash.statValor}>
              {promedioGeneral != null ? formatearNota(promedioGeneral) : '—'}
            </p>
            <p className={dash.statAyuda}>Calculado con las materias que ya tienen notas</p>
          </div>
        </article>

        <article className={dash.stat}>
          <span className={`${dash.statIcono} ${dash.statIconoRosa}`}>
            <MessageSquare size={22} aria-hidden="true" />
          </span>
          <div className={dash.statCuerpo}>
            <p className={dash.statEtiqueta}>Tutorías abiertas</p>
            <p className={dash.statValor}>
              {resaltarTutorias ? (
                <span className="marcador">{tutoriasAbiertas}</span>
              ) : (
                tutoriasAbiertas
              )}
            </p>
            {tutoriasAbiertas > 0 ? (
              <Link to="/estudiante/tutorias" className={dash.statEnlace}>
                Ver mis tutorías
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            ) : (
              <p className={dash.statAyuda}>Sin tutorías pendientes</p>
            )}
          </div>
        </article>

        <article className={dash.stat}>
          <span className={dash.statIcono}>
            <BookOpen size={22} aria-hidden="true" />
          </span>
          <div className={dash.statCuerpo}>
            <p className={dash.statEtiqueta}>Materias en curso</p>
            <p className={dash.statValor}>{materias.length}</p>
            <p className={dash.statAyuda}>
              {enRiesgo.length > 0
                ? `${enRiesgo.length} ${enRiesgo.length === 1 ? 'materia en riesgo' : 'materias en riesgo'}`
                : 'Sin materias en riesgo'}
            </p>
          </div>
        </article>
      </div>

      <section className={dash.seccion} aria-labelledby="titulo-materias">
        <div className={dash.seccionCabecera}>
          <div>
            <h2 id="titulo-materias" className={dash.seccionTitulo}>
              Mis materias
            </h2>
            <p className={dash.seccionDescripcion}>
              Consulta tus notas por corte y tu avance en cada materia.
            </p>
          </div>
          <Link to="/estudiante/solicitar" className={dash.pildora}>
            <PlusCircle size={14} aria-hidden="true" />
            Nueva tutoría
          </Link>
        </div>

        <div className={dash.grid}>
          {materias.map((materia) => (
            <TarjetaMateria
              key={materia.id}
              materia={materia}
              rol="estudiante"
              a={`/estudiante/materias/${materia.id}`}
              resumen={{ promedio: materia.promedio, enRiesgo: materia.enRiesgo }}
              resaltar={materia.id === resaltarId}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
