import { Button } from './Button.jsx';
import { Modal } from './Modal.jsx';

export function ConfirmDialog({
  abierto,
  titulo,
  children,
  textoConfirmar,
  textoCancelar = 'Cancelar',
  variante = 'peligro',
  cargando = false,
  onConfirmar,
  onCerrar,
}) {
  return (
    <Modal
      abierto={abierto}
      titulo={titulo}
      onCerrar={cargando ? () => {} : onCerrar}
      pie={
        <>
          <Button variante="secondary" onClick={onCerrar} disabled={cargando} data-autofocus>
            {textoCancelar}
          </Button>
          <Button variante={variante} onClick={onConfirmar} cargando={cargando}>
            {textoConfirmar}
          </Button>
        </>
      }
    >
      {children}
    </Modal>
  );
}
