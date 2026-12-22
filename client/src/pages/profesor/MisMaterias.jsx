import { Link } from 'react-router';
import { AlertTriangle, ArrowRight, BookOpen, MessageSquare } from 'lucide-react';
import { TarjetaMateria } from '../../components/dominio/TarjetaMateria.jsx';
import { useAppShell } from '../../components/layout/AppShell.jsx';
import { PageHeader } from '../../components/layout/PageHeader.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { ErrorState } from '../../components/ui/ErrorState.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { useResource } from '../../hooks/useResource.js';
import { api } from '../../services/api.js';
import dash from '../../styles/dashboard.module.css';
import styles from '../../styles/paginas.module.css';

export function MisMaterias() {
  useDocumentTitle('Mis materias');
  const { usuario } = useAuth();
  const { contadores } = useAppShell();
  const { data: materias, cargando, error, recargar } = useResource(
    (signal) => api.materias.listar({ signal }),
    [],
  );

  const porRevisar = contadores?.tutorias ?? 0;
  const alertasSinLeer = contadores?.alertas ?? 0;
  const nombre = usuario?.nombre?.split(/\s+/)[0] || 'docente';

  if (cargando && !materias) {
    return (
      <div className="pila pila--holgada" aria-busy="true">
        <span className="solo-lectores">Cargando tus materias…</span>
        <PageHeader
          titulo="Mis materias"
          descripcion="Materias que tienes asignadas en este periodo."
        />
        <div className={styles.franja}>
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

  if (error && !materias) {
    return (
      <div className="pila pila--holgada">
        <PageHeader
          titulo="Mis materias"
          descripcion="Materias que tienes asignadas en este periodo."
        />
        <ErrorState
          error={error}
          titulo="No pudimos cargar tus materias."
          onReintentar={recargar}
        />
      </div>
    );
  }

  if (!materias || materias.length === 0) {
    return (
      <div className="pila pila--holgada">
        <PageHeader
          titulo="Mis materias"
          descripcion="Materias que tienes asignadas en este periodo."
        />
        <EmptyState icono={BookOpen} titulo="Aún no tienes materias asignadas">
          Pide al administrador que te asigne una materia en este periodo.
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="pila pila--holgada">
      <section className={dash.hero} aria-labelledby="titulo-panel">
        <div className={dash.heroContenido}>
          <p className={dash.heroSaludo}>Panel del profesor</p>
          <h1 id="titulo-panel" className={dash.heroTitulo} tabIndex={-1}>
            Hola, {nombre}
          </h1>
          <p className={dash.heroDescripcion}>
            Revisa tus materias, acompaña a tus estudiantes y mantén al día las tutorías y alertas
            del periodo.
          </p>
          <div className={dash.heroAcciones}>
            <Link to="/profesor/tutorias?estado=por-revisar" className={dash.botonPrimario}>
              Revisar tutorías
              <ArrowRight size={18} aria-hidden="true" />
            </Link>
            <Link to="/profesor/alertas" className={dash.botonSecundario}>
              Ver alertas
            </Link>
          </div>
        </div>

        <div className={dash.heroVisual} aria-hidden="true">
          <div className={dash.aro}>
            <div className={dash.aroInterior}>
              <span className={dash.aroCifra}>{materias.length}</span>
              <span className={dash.aroTexto}>
                {materias.length === 1 ? 'materia activa' : 'materias activas'}
              </span>
            </div>
          </div>
          <span className={dash.aroPunto} />
          <span className={dash.aroPuntoDos} />
        </div>
      </section>

      <div className={dash.stats}>
        <article className={dash.stat}>
          <span className={dash.statIcono}>
            <BookOpen size={22} aria-hidden="true" />
          </span>
          <div className={dash.statCuerpo}>
            <p className={dash.statEtiqueta}>Materias asignadas</p>
            <p className={dash.statValor}>{materias.length}</p>
            <p className={dash.statAyuda}>En este periodo</p>
          </div>
        </article>

        <article className={dash.stat}>
          <span className={`${dash.statIcono} ${dash.statIconoRosa}`}>
            <MessageSquare size={22} aria-hidden="true" />
          </span>
          <div className={dash.statCuerpo}>
            <p className={dash.statEtiqueta}>Tutorías por revisar</p>
            {porRevisar > 0 ? (
              <>
                <p className={dash.statValor}>
                  <span className="marcador">{porRevisar}</span>
                </p>
                <Link to="/profesor/tutorias?estado=por-revisar" className={dash.statEnlace}>
                  Revisar tutorías
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </>
            ) : (
              <>
                <p className={dash.statValor}>0</p>
                <p className={dash.statAyuda}>Nada por revisar</p>
              </>
            )}
          </div>
        </article>

        <article className={dash.stat}>
          <span className={`${dash.statIcono} ${dash.statIconoAviso}`}>
            <AlertTriangle size={22} aria-hidden="true" />
          </span>
          <div className={dash.statCuerpo}>
            <p className={dash.statEtiqueta}>Alertas sin leer</p>
            <p className={dash.statValor}>{alertasSinLeer}</p>
            {alertasSinLeer > 0 ? (
              <Link to="/profesor/alertas" className={dash.statEnlace}>
                Ver alertas
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            ) : (
              <p className={dash.statAyuda}>Todo al día</p>
            )}
          </div>
        </article>
      </div>

      <section className={dash.seccion} aria-labelledby="titulo-materias">
        <div className={dash.seccionCabecera}>
          <div>
            <h2 id="titulo-materias" className={dash.seccionTitulo}>
              Tus materias
            </h2>
            <p className={dash.seccionDescripcion}>
              Entra a cada materia para gestionar programación, notas y asistencia.
            </p>
          </div>
          <span className={dash.pildora}>
            {materias.length} {materias.length === 1 ? 'materia' : 'materias'}
          </span>
        </div>

        <div className={dash.grid}>
          {materias.map((materia) => (
            <TarjetaMateria
              key={materia.id}
              materia={materia}
              rol="profesor"
              a={`/profesor/materias/${materia.id}`}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
