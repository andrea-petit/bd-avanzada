import { useEffect, useId, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import { Button } from '../ui/Button.jsx';
import styles from './CampoMensaje.module.css';

const MAXIMO = 2000;

export function CampoMensaje({ onEnviar, deshabilitado = false, restantes = null, maximo = MAXIMO }) {
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const areaRef = useRef(null);
  const pendienteFoco = useRef(false);
  const campoId = useId();
  const ayudaId = useId();
  const bloqueado = deshabilitado || enviando;

  useEffect(() => {
    if (!enviando && pendienteFoco.current) {
      pendienteFoco.current = false;
      areaRef.current?.focus();
    }
  }, [enviando]);

  async function enviar() {
    const limpio = texto.trim();
    if (!limpio || bloqueado) return;
    setEnviando(true);
    setTexto('');
    let resultado;
    try {
      resultado = await onEnviar(limpio);
    } catch {
      resultado = false;
    }
    if (resultado === false) {
      setTexto(limpio);
      pendienteFoco.current = true;
    }
    setEnviando(false);
  }

  function manejarTecla(evento) {
    if (evento.key !== 'Enter' || evento.shiftKey || evento.nativeEvent.isComposing) return;
    if (!window.matchMedia('(pointer: fine)').matches) return;
    evento.preventDefault();
    enviar();
  }

  return (
    <form
      className={styles.formulario}
      onSubmit={(evento) => {
        evento.preventDefault();
        enviar();
      }}
    >
      <label htmlFor={campoId} className="solo-lectores">
        Escribe tu mensaje a la tutora
      </label>
      <textarea
        ref={areaRef}
        id={campoId}
        className={styles.area}
        value={texto}
        onChange={(evento) => setTexto(evento.target.value.slice(0, maximo))}
        onKeyDown={manejarTecla}
        placeholder={deshabilitado ? 'La conversación está cerrada' : 'Escribe tu pregunta'}
        rows={1}
        maxLength={maximo}
        disabled={bloqueado}
        aria-describedby={ayudaId}
        enterKeyHint="send"
      />
      <div className={styles.pie}>
        <p id={ayudaId} className={styles.ayuda}>
          {restantes != null && `Quedan ${restantes} mensajes en esta tutoría. `}
          <span className={styles.atajo}>Enter envía. Shift+Enter agrega una línea.</span>
        </p>
        <span className={styles.contador} aria-hidden="true">
          {texto.length}/{maximo}
        </span>
        <Button
          type="submit"
          iconoDerecha={Send}
          cargando={enviando}
          disabled={deshabilitado || !texto.trim()}
        >
          Enviar
        </Button>
      </div>
    </form>
  );
}
