import { Moon, Sun } from 'lucide-react';
import { useTema } from '../../context/TemaContext.jsx';
import styles from './BotonTema.module.css';

export function BotonTema({ variante = 'superficie', className = '', mostrarTexto = false }) {
  const { tema, alternarTema } = useTema();
  const esOscuro = tema === 'oscuro';
  const Icono = esOscuro ? Sun : Moon;
  const etiqueta = esOscuro ? 'Activar modo claro' : 'Activar modo oscuro';

  return (
    <button
      type="button"
      className={[styles.boton, styles[variante], mostrarTexto ? styles.conTexto : '', className]
        .filter(Boolean)
        .join(' ')}
      onClick={alternarTema}
      aria-label={etiqueta}
      title={etiqueta}
      aria-pressed={esOscuro}
    >
      <Icono size={18} aria-hidden="true" />
      {mostrarTexto && <span>{esOscuro ? 'Modo claro' : 'Modo oscuro'}</span>}
    </button>
  );
}
