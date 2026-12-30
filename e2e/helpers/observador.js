import { expect } from '@playwright/test';

/**
 * Recoge errores de consola y errores no capturados de la página.
 * Ignora el ruido conocido del navegador (favicon) para no dar falsos positivos.
 */
export function observarConsola(page) {
  const errores = [];
  page.on('console', (mensaje) => {
    if (mensaje.type() !== 'error') return;
    const texto = mensaje.text();
    if (/favicon/i.test(texto)) return;
    errores.push(`console: ${texto}`);
  });
  page.on('pageerror', (error) => {
    errores.push(`pageerror: ${error.message}`);
  });

  return {
    errores,
    assertSinErrores() {
      expect(errores, `Se encontraron errores en el navegador:\n${errores.join('\n')}`).toEqual([]);
    },
  };
}

/**
 * Vigila la red de una prueba de camino feliz: ninguna petición debe fallar ni
 * responder con error. Se ignoran el favicon y las navegaciones canceladas por
 * el propio test (ERR_ABORTED).
 */
export function observarRed(page) {
  const fallos = [];
  page.on('requestfailed', (peticion) => {
    const url = peticion.url();
    if (/favicon/i.test(url)) return;
    const motivo = peticion.failure()?.errorText ?? '';
    if (/ERR_ABORTED/i.test(motivo)) return;
    fallos.push(`requestfailed: ${peticion.method()} ${url} (${motivo})`);
  });
  page.on('response', (respuesta) => {
    const url = respuesta.url();
    if (/favicon/i.test(url)) return;
    if (respuesta.status() >= 400) {
      fallos.push(
        `respuesta ${respuesta.status()}: ${respuesta.request().method()} ${url}`,
      );
    }
  });

  return {
    fallos,
    assertSinFallos() {
      expect(fallos, `Se encontraron fallos de red:\n${fallos.join('\n')}`).toEqual([]);
    },
  };
}
