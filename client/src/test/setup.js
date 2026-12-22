import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

// jsdom no implementa matchMedia.
if (!window.matchMedia) {
  window.matchMedia = (consulta) => ({
    matches: false,
    media: consulta,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => false,
  });
}

// Algunas versiones de jsdom no implementan showModal/close de <dialog>.
// La emulación replica lo esencial del comportamiento nativo: abrir, enfocar
// el primer control (o el marcado con autofocus) y devolver el foco al cerrar.
if (!HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.__disparador = document.activeElement;
    this.setAttribute('open', '');
    const destino =
      this.querySelector('[autofocus]') ||
      this.querySelector('button, [href], input, select, textarea');
    destino?.focus?.();
  };
  HTMLDialogElement.prototype.close = function close(valor) {
    const estabaAbierto = this.hasAttribute('open');
    this.removeAttribute('open');
    if (valor !== undefined) this.returnValue = valor;
    if (estabaAbierto) this.dispatchEvent(new Event('close'));
    const disparador = this.__disparador;
    this.__disparador = null;
    if (disparador && typeof disparador.focus === 'function') disparador.focus();
  };
}

// jsdom no implementa scrollTo.
if (!window.scrollTo) {
  window.scrollTo = () => {};
}
