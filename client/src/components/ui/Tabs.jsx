import { useRef } from 'react';
import styles from './Tabs.module.css';

export function Tabs({ idBase, items, value, onChange, label, conPaneles = false }) {
  const refs = useRef([]);

  function manejarTecla(evento, indice) {
    const total = items.length;
    const destinos = {
      ArrowRight: (indice + 1) % total,
      ArrowLeft: (indice - 1 + total) % total,
      Home: 0,
      End: total - 1,
    };
    if (!(evento.key in destinos)) return;
    evento.preventDefault();
    const siguiente = destinos[evento.key];
    onChange(items[siguiente].id);
    refs.current[siguiente]?.focus();
  }

  return (
    <div role="tablist" aria-label={label} className={styles.lista}>
      {items.map((item, indice) => {
        const activo = item.id === value;
        return (
          <button
            key={item.id}
            ref={(elemento) => { refs.current[indice] = elemento; }}
            type="button"
            role="tab"
            id={`${idBase}-tab-${item.id}`}
            aria-selected={activo}
            aria-controls={conPaneles && activo ? `${idBase}-panel-${item.id}` : undefined}
            tabIndex={activo ? 0 : -1}
            className={styles.tab}
            onClick={() => onChange(item.id)}
            onKeyDown={(evento) => manejarTecla(evento, indice)}
          >
            {item.etiqueta}
            {item.contador != null && <span className={styles.contador}>{item.contador}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function TabPanel({ idBase, id, value, children }) {
  if (id !== value) return null;
  return (
    <div
      role="tabpanel"
      id={`${idBase}-panel-${id}`}
      aria-labelledby={`${idBase}-tab-${id}`}
      tabIndex={0}
      className={styles.panel}
    >
      {children}
    </div>
  );
}
