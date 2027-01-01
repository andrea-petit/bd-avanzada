import { Users } from 'lucide-react';
import { formatearNota } from '../../services/formato.js';
import { Alert } from '../ui/Alert.jsx';
import { BarraGuardado } from '../ui/BarraGuardado.jsx';
import { EmptyState } from '../ui/EmptyState.jsx';
import { ProgressBar } from '../ui/ProgressBar.jsx';
import { Tabla } from '../ui/Tabla.jsx';
import { CeldaNota } from './CeldaNota.jsx';
import styles from './HojaNotas.module.css';

export function claveNota(inscripcionId, evaluacionId) {
  return `${inscripcionId}:${evaluacionId}`;
}

export function HojaNotas({
  materia,
  corte,
  evaluaciones,
  estudiantes,
  valores,
  errores,
  onCambiar,
  onBlur,
  pendientes = 0,
  onGuardar,
  onDescartar,
  guardando = false,
  errorGuardado = null,
  disabled = false,
}) {
  const mensajesError = Object.entries(errores ?? {});

  const columnas = [
    { clave: 'estudiante', encabezado: 'Estudiante' },
    ...evaluaciones.map((evaluacion) => ({
      clave: `eval-${evaluacion.id}`,
      alineacion: 'derecha',
      encabezado: (
        <span className={styles.encabezadoEval}>
          <strong>{evaluacion.titulo}</strong>
          <span>
            {evaluacion.ponderacion}%, sobre {evaluacion.nota_maxima}
          </span>
        </span>
      ),
    })),
    { clave: 'nota', encabezado: 'Nota del corte', alineacion: 'derecha' },
  ];

  function renderCelda(fila, clave) {
    if (clave === 'estudiante') {
      return (
        <span className={styles.estudiante}>
          <strong>{fila.nombre}</strong>
          <span>{fila.cedula}</span>
        </span>
      );
    }
    if (clave === 'nota') {
      const tieneNotas = (fila.evaluaciones_calificadas ?? 0) > 0 || fila.nota_corte != null;
      if (!tieneNotas) return <span className={styles.sinNotas}>Sin notas</span>;
      return (
        <span className={styles.notaCorte}>
          <strong>{formatearNota(fila.nota_corte)}</strong>
          <ProgressBar
            valor={fila.nota_corte}
            maximo={materia.escala_maxima}
            umbral={materia.nota_aprobatoria}
            etiqueta={`Nota del corte ${formatearNota(fila.nota_corte)} de ${materia.escala_maxima}`}
          />
        </span>
      );
    }
    const evaluacionId = Number(clave.slice('eval-'.length));
    const evaluacion = evaluaciones.find((item) => item.id === evaluacionId);
    const calificacion = fila.evaluaciones?.find((item) => item.evaluacion_id === evaluacionId);
    const claveCelda = claveNota(fila.inscripcion_id, evaluacionId);
    const valor =
      valores[claveCelda] !== undefined
        ? valores[claveCelda]
        : calificacion?.calificacion_obtenida != null
          ? String(calificacion.calificacion_obtenida)
          : '';
    return (
      <CeldaNota
        valor={valor}
        etiqueta={`${evaluacion?.titulo ?? 'Evaluación'} de ${fila.nombre}`}
        error={errores[claveCelda]}
        onCambiar={(texto) => onCambiar(claveCelda, texto)}
        onBlur={() => onBlur?.(claveCelda)}
        disabled={disabled}
      />
    );
  }

  return (
    <div className={styles.hoja}>
      <div className={styles.titulos}>
        <h2 className={styles.titulo}>
          Corte {corte.numero_corte}: {corte.nombre_corte}
        </h2>
        <p className={styles.meta}>
          Ponderación del corte: {corte.ponderacion_corte}%. Haz clic en cualquier celda para
          cargar o corregir una nota sobre la nota máxima de cada evaluación; se acepta coma o
          punto decimal.
        </p>
      </div>

      {mensajesError.length > 0 && (
        <Alert tono="peligro" titulo="Revisa las celdas marcadas antes de guardar.">
          <ul className={styles.listaErrores}>
            {mensajesError.map(([clave, mensaje]) => (
              <li key={clave}>{mensaje}</li>
            ))}
          </ul>
        </Alert>
      )}

      {errorGuardado && (
        <Alert tono="peligro" titulo="No pudimos guardar las notas.">
          {errorGuardado}
        </Alert>
      )}

      {estudiantes.length === 0 ? (
        <EmptyState icono={Users} titulo="No hay estudiantes inscritos">
          Inscribe estudiantes en la pestaña Estudiantes para poder registrar notas.
        </EmptyState>
      ) : (
        <>
          <Tabla
            etiqueta={`Notas del corte ${corte.numero_corte}: ${corte.nombre_corte}`}
            columnas={columnas}
            filas={estudiantes}
            claveFila={(fila) => fila.inscripcion_id}
            renderCelda={renderCelda}
          />
          <p className={styles.ayuda}>
            Escribe la calificación sobre la nota máxima de cada evaluación. Deja una celda vacía
            para borrar una nota existente; las celdas vacías nuevas no se envían.
          </p>
        </>
      )}

      <BarraGuardado
        pendientes={pendientes}
        onGuardar={onGuardar}
        onDescartar={onDescartar}
        guardando={guardando}
        texto={pendientes === 1 ? 'nota sin guardar' : 'notas sin guardar'}
      />
    </div>
  );
}
