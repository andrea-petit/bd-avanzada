import { useParams } from 'react-router';
import { BarChart3 } from 'lucide-react';
import { PageHeader } from '../../components/layout/PageHeader.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { ErrorState } from '../../components/ui/ErrorState.jsx';
import { ProgressBar } from '../../components/ui/ProgressBar.jsx';
import { Sheet } from '../../components/ui/Sheet.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { Tabla } from '../../components/ui/Tabla.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { useResource } from '../../hooks/useResource.js';
import { api } from '../../services/api.js';
import { formatearNota } from '../../services/formato.js';
import estilos from '../../styles/paginas.module.css';

export function DetalleMateria() {
  useDocumentTitle('Notas de la materia');
  const { id } = useParams();
  const { data, cargando, error, recargar } = useResource(
    (signal) => api.estudiante.misNotas(id, { signal }),
    [id],
  );

  if (cargando && !data) {
    return (
      <div className="pila pila--holgada" aria-busy="true">
        <span className="solo-lectores">Cargando tus notas…</span>
        <Skeleton variante="titulo" />
        <Skeleton variante="bloque" />
        <Skeleton variante="bloque" />
      </div>
    );
  }

  if (error && !data) {
    const sinAcceso = error.status === 404 || error.status === 403;
    return (
      <div className="pila pila--holgada">
        <PageHeader
          volver={{ a: '/estudiante/materias', etiqueta: 'Mis materias' }}
          titulo="Notas de la materia"
        />
        {sinAcceso ? (
          <ErrorState
            error={error}
            titulo="No encontramos esta materia o no estás inscrito en ella."
          />
        ) : (
          <ErrorState
            error={error}
            titulo="No pudimos cargar tus notas."
            onReintentar={recargar}
          />
        )}
      </div>
    );
  }

  if (!data) return null;

  const { materia, cortes: cortesBase, nota_final: notaFinal, estado_final: estadoFinal } = data;
  const cortes = [...(cortesBase ?? [])].sort(
    (a, b) => Number(a.numero_corte) - Number(b.numero_corte),
  );
  const enRI = estadoFinal === 'RI';
  const enRiesgo = notaFinal != null && Number(notaFinal) < Number(materia.nota_aprobatoria);
  const hayCortesIncompletos = cortes.some((corte) => !corte.completa);

  return (
    <div className="pila pila--holgada">
      <PageHeader
        volver={{ a: '/estudiante/materias', etiqueta: 'Mis materias' }}
        titulo={materia.nombre}
        descripcion={materia.codigo}
      />

      <section className={estilos.hero} aria-label="Nota final">
        <div className={estilos.heroDatos}>
          <p className={estilos.etiqueta}>Nota final</p>
          <div className={estilos.heroCifra}>
            {enRI ? (
              <p className={[estilos.cifraGrande, 'marcador marcadorNota'].join(' ')}>RI</p>
            ) : notaFinal != null ? (
              <p
                className={[estilos.cifraGrande, enRiesgo ? 'marcador marcadorNota' : '']
                  .filter(Boolean)
                  .join(' ')}
              >
                {formatearNota(notaFinal)}
                <span className={estilos.cifraEscala}> / {materia.escala_maxima}</span>
              </p>
            ) : (
              <p className={estilos.cifraTexto}>Sin nota todavía</p>
            )}
            {enRI ? (
              <Badge tono="peligro">RI</Badge>
            ) : (
              notaFinal != null &&
              (enRiesgo ? (
                <Badge tono="peligro">En riesgo</Badge>
              ) : (
                <Badge tono="ok">Aprobada</Badge>
              ))
            )}
          </div>
          <p>
            Apruebas con {materia.nota_aprobatoria} de {materia.escala_maxima}.
          </p>
          {enRI ? (
            <p className={estilos.ayuda}>
              La nota final queda en RI porque el corte 4 no alcanzó el mínimo requerido.
            </p>
          ) : notaFinal == null ? (
            <p className={estilos.ayuda}>
              Se calcula cuando tengas al menos una evaluación calificada.
            </p>
          ) : (
            hayCortesIncompletos && (
              <p className={estilos.ayuda}>
                Es una nota proyectada con los cortes que ya tienen notas.
              </p>
            )
          )}
        </div>
      </section>

      {cortes.length === 0 ? (
        <EmptyState icono={BarChart3} titulo="Esta materia aún no tiene cortes configurados">
          Tu profesor los publicará pronto.
        </EmptyState>
      ) : (
        cortes.map((corte) => {
          const evaluaciones = corte.evaluaciones ?? [];
          const columnas = [
            { clave: 'evaluacion', encabezado: 'Evaluación' },
            { clave: 'ponderacion', encabezado: 'Ponderación', alineacion: 'derecha' },
            { clave: 'maxima', encabezado: 'Nota máxima', alineacion: 'derecha' },
            { clave: 'calificacion', encabezado: 'Calificación', alineacion: 'derecha' },
          ];

          function renderCelda(fila, clave) {
            if (clave === 'evaluacion') return <strong>{fila.titulo}</strong>;
            if (clave === 'ponderacion') return `${fila.ponderacion}%`;
            if (clave === 'maxima') return fila.nota_maxima;
            if (clave === 'calificacion') {
              if (fila.calificacion_obtenida == null) {
                return <span className={estilos.celdaSecundaria}>Sin calificar</span>;
              }
              return (
                <span className={estilos.notaCorte}>
                  <strong>{formatearNota(fila.calificacion_obtenida)}</strong>
                  <ProgressBar
                    valor={fila.calificacion_obtenida}
                    maximo={fila.nota_maxima}
                    etiqueta={`Calificación ${formatearNota(fila.calificacion_obtenida)} de ${fila.nota_maxima}`}
                  />
                </span>
              );
            }
            return null;
          }

          return (
            <Sheet
              key={corte.id ?? corte.numero_corte}
              titulo={`Corte ${corte.numero_corte}: ${corte.nombre_corte}`}
              descripcion={`Ponderación ${corte.ponderacion_corte}% del curso.`}
              acciones={
                <div className={estilos.filaAcciones}>
                  <Badge tono={corte.completa ? 'ok' : 'aviso'}>
                    {corte.completa ? 'Completo' : 'En curso'}
                  </Badge>
                  <div className={estilos.notaCorte}>
                    {corte.nota_corte != null ? (
                      <>
                        <p className={estilos.notaCorteCabecera}>
                          Nota del corte: <strong>{formatearNota(corte.nota_corte)}</strong>
                        </p>
                        <ProgressBar
                          valor={corte.nota_corte}
                          maximo={materia.escala_maxima}
                          umbral={materia.nota_aprobatoria}
                          etiqueta={`Nota del corte ${formatearNota(corte.nota_corte)} de ${materia.escala_maxima}`}
                        />
                      </>
                    ) : (
                      <span className={estilos.celdaSecundaria}>Sin notas todavía</span>
                    )}
                  </div>
                </div>
              }
            >
              {evaluaciones.length === 0 ? (
                <p className={estilos.ayuda}>Este corte aún no tiene evaluaciones.</p>
              ) : (
                <Tabla
                  etiqueta={`Evaluaciones del corte ${corte.numero_corte}: ${corte.nombre_corte}`}
                  columnas={columnas}
                  filas={evaluaciones}
                  claveFila={(fila) => fila.id}
                  renderCelda={renderCelda}
                />
              )}
            </Sheet>
          );
        })
      )}
    </div>
  );
}
