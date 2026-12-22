import { useId, useRef, useState } from 'react';
import { FileSpreadsheet, Upload, X } from 'lucide-react';
import { formatearTamano } from '../../services/formato.js';
import { IconButton } from './IconButton.jsx';
import styles from './FileDropzone.module.css';

export function FileDropzone({
  etiqueta,
  ayuda,
  accept = '.xlsx',
  maxMB = 5,
  archivo,
  onArchivo,
  disabled = false,
}) {
  const inputId = useId();
  const inputRef = useRef(null);
  const [error, setError] = useState(null);
  const [arrastrando, setArrastrando] = useState(false);
  const extensiones = accept.split(',').map((ext) => ext.trim().toLowerCase()).filter(Boolean);

  function validar(file) {
    if (!file) return 'Selecciona un archivo.';
    if (!extensiones.some((ext) => file.name.toLowerCase().endsWith(ext))) {
      return `El archivo debe ser ${extensiones.join(', ')}.`;
    }
    if (file.size > maxMB * 1024 * 1024) {
      return `El archivo supera el máximo de ${maxMB} MB.`;
    }
    return null;
  }

  function elegir(file) {
    const problema = validar(file);
    if (problema) {
      setError(problema);
      onArchivo(null);
      if (inputRef.current) inputRef.current.value = '';
      return;
    }
    setError(null);
    onArchivo(file);
  }

  function limpiar() {
    setError(null);
    onArchivo(null);
    if (inputRef.current) inputRef.current.value = '';
  }

  return (
    <div className={styles.campo}>
      <span className={styles.etiqueta}>{etiqueta}</span>
      {archivo ? (
        <div className={styles.archivo}>
          <FileSpreadsheet size={20} aria-hidden="true" />
          <span className={styles.nombre}>{archivo.name}</span>
          <span className={styles.tamano}>{formatearTamano(archivo.size)}</span>
          {!disabled && <IconButton etiqueta="Quitar archivo" icono={X} onClick={limpiar} />}
        </div>
      ) : (
        <label
          htmlFor={inputId}
          className={[
            styles.zona,
            arrastrando ? styles.arrastrando : '',
            disabled ? styles.deshabilitada : '',
          ].filter(Boolean).join(' ')}
          onDragOver={(evento) => {
            if (disabled) return;
            evento.preventDefault();
            setArrastrando(true);
          }}
          onDragLeave={() => setArrastrando(false)}
          onDrop={(evento) => {
            if (disabled) return;
            evento.preventDefault();
            setArrastrando(false);
            elegir(evento.dataTransfer.files?.[0]);
          }}
        >
          <Upload size={22} aria-hidden="true" />
          <span className={styles.principal}>Arrastra el archivo aquí o elige uno</span>
          {ayuda && <span className={styles.ayuda}>{ayuda}</span>}
          <input
            ref={inputRef}
            id={inputId}
            type="file"
            accept={accept}
            className="solo-lectores"
            disabled={disabled}
            onChange={(evento) => elegir(evento.target.files?.[0])}
          />
        </label>
      )}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
