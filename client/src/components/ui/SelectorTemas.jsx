import { Checkbox } from './Checkbox.jsx';
import styles from './SelectorTemas.module.css';

export function SelectorTemas({
  temas,
  seleccionados,
  onCambiar,
  maximo = 50,
  disabled = false,
  leyenda = 'Temas para la tutoría',
}) {
  const porCorte = new Map();
  for (const tema of temas) {
    const clave = tema.numero_corte ?? 0;
    if (!porCorte.has(clave)) {
      porCorte.set(clave, { nombre: tema.nombre_corte ?? 'Temas generales', temas: [] });
    }
    porCorte.get(clave).temas.push(tema);
  }

  function alternar(id) {
    if (seleccionados.includes(id)) {
      onCambiar(seleccionados.filter((actual) => actual !== id));
    } else if (seleccionados.length < maximo) {
      onCambiar([...seleccionados, id]);
    }
  }

  return (
    <fieldset className={styles.grupo} disabled={disabled}>
      <legend className={styles.leyenda}>{leyenda}</legend>
      <p className={styles.contador} aria-live="polite">
        {seleccionados.length} de {maximo} seleccionados
      </p>
      {[...porCorte.entries()]
        .sort((a, b) => a[0] - b[0])
        .map(([numero, grupo]) => (
          <div key={numero} className={styles.corte}>
            <p className={styles.corteTitulo}>
              {numero ? `Corte ${numero}: ${grupo.nombre}` : grupo.nombre}
            </p>
            <div className={styles.lista}>
              {grupo.temas.map((tema) => (
                <Checkbox
                  key={tema.id}
                  label={tema.titulo}
                  descripcion={tema.descripcion || undefined}
                  checked={seleccionados.includes(tema.id)}
                  onChange={() => alternar(tema.id)}
                />
              ))}
            </div>
          </div>
        ))}
    </fieldset>
  );
}
