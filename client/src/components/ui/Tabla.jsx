import styles from './Tabla.module.css';

export function Tabla({ columnas, filas, claveFila, renderCelda, etiqueta }) {
  return (
    <div className={styles.marco} role="region" aria-label={etiqueta} tabIndex={0}>
      <table className={styles.tabla}>
        <caption className="solo-lectores">{etiqueta}</caption>
        <thead>
          <tr>
            {columnas.map((columna) => (
              <th
                key={columna.clave}
                scope="col"
                className={columna.alineacion === 'derecha' ? styles.derecha : undefined}
                style={columna.ancho ? { width: columna.ancho } : undefined}
              >
                {columna.encabezado}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((fila) => (
            <tr key={claveFila(fila)}>
              {columnas.map((columna, indice) => (
                <td
                  key={columna.clave}
                  className={[
                    indice === 0 ? styles.primera : '',
                    columna.alineacion === 'derecha' ? styles.derecha : '',
                  ].filter(Boolean).join(' ')}
                >
                  {renderCelda(fila, columna.clave)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
