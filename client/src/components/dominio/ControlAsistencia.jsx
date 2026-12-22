import { useId } from 'react';
import styles from './ControlAsistencia.module.css';

const OPCIONES = [
  { valor: 'presente', texto: 'Presente' },
  { valor: 'ausente', texto: 'Ausente' },
  { valor: 'justificado', texto: 'Justificado' },
];

export function ControlAsistencia({ valor, onCambiar, etiqueta, disabled = false }) {
  const nombre = useId();

  function manejarTecla(evento, indice) {
    const pasos = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    if (!(evento.key in pasos)) return;
    evento.preventDefault();
    const siguiente = (indice + pasos[evento.key] + OPCIONES.length) % OPCIONES.length;
    onCambiar(OPCIONES[siguiente].valor);
    const radios = evento.currentTarget
      .closest('fieldset')
      ?.querySelectorAll('input[type="radio"]');
    radios?.[siguiente]?.focus();
  }

  return (
    <fieldset className={styles.grupo} disabled={disabled}>
      <legend className="solo-lectores">Asistencia de {etiqueta}</legend>
      <div className={styles.opciones}>
        {OPCIONES.map((opcion, indice) => (
          <label
            key={opcion.valor}
            className={[
              styles.opcion,
              styles[opcion.valor],
              valor === opcion.valor ? styles.activa : '',
            ].filter(Boolean).join(' ')}
          >
            <input
              type="radio"
              name={nombre}
              value={opcion.valor}
              checked={valor === opcion.valor}
              onChange={() => onCambiar(opcion.valor)}
              onKeyDown={(evento) => manejarTecla(evento, indice)}
              className="solo-lectores"
            />
            <span>{opcion.texto}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
