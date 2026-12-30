import { test, expect } from '@playwright/test';
import { observarConsola } from './helpers/observador.js';

/**
 * Pruebas de humo contra el sistema real (backend + frontend + base de datos).
 * No usan el mock: se ejecutan con `npm run verify:e2e:live`.
 * El login real solo se prueba si se definen E2E_LIVE_USER y E2E_LIVE_PASSWORD.
 */

const API_URL = process.env.E2E_API_URL ?? 'http://localhost:3000';
const USUARIO_REAL = process.env.E2E_LIVE_USER;
const PASSWORD_REAL = process.env.E2E_LIVE_PASSWORD;

test.describe('Sistema real: salud y rutas públicas', () => {
  test('GET /api/health responde ok', async ({ request }) => {
    const respuesta = await request.get(`${API_URL}/api/health`);
    expect(respuesta.status()).toBe(200);
    const cuerpo = await respuesta.json();
    expect(cuerpo).toMatchObject({ ok: true, data: { status: 'ok' } });
  });

  test('un endpoint protegido rechaza peticiones sin token', async ({ request }) => {
    const respuesta = await request.get(`${API_URL}/api/materias`);
    expect(respuesta.status()).toBe(401);
    const cuerpo = await respuesta.json();
    expect(cuerpo.ok).toBe(false);
  });

  test('la pantalla de login carga sin errores de consola', async ({ page }) => {
    const consola = observarConsola(page);
    await page.goto('/login');

    await expect(page.getByRole('heading', { level: 1, name: 'Inicia sesión' })).toBeVisible();
    await expect(page.getByLabel('Cédula o correo')).toBeVisible();
    await expect(page.getByLabel('Contraseña', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Iniciar sesión' })).toBeVisible();

    consola.assertSinErrores();
  });

  test('la pantalla de activación carga sin errores de consola', async ({ page }) => {
    const consola = observarConsola(page);
    await page.goto('/activar');

    await expect(page.getByRole('heading', { level: 1, name: 'Activa tu cuenta' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Activar cuenta' })).toBeVisible();

    consola.assertSinErrores();
  });

  test('una ruta protegida sin sesión redirige a /login', async ({ page }) => {
    await page.goto('/profesor/materias');
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByText('Tu sesión expiró.')).toBeVisible();
  });

  test('una ruta inexistente muestra la página 404', async ({ page }) => {
    await page.goto('/ruta-que-no-existe');
    await expect(
      page.getByRole('heading', { level: 1, name: 'No encontramos esta página.' }),
    ).toBeVisible();
  });
});

test.describe('Sistema real: login con credenciales', () => {
  test.skip(
    !USUARIO_REAL || !PASSWORD_REAL,
    'Define E2E_LIVE_USER y E2E_LIVE_PASSWORD para probar el login real.',
  );

  test('inicia sesión con un usuario real y entra a su panel', async ({ page }) => {
    const consola = observarConsola(page);
    await page.goto('/login');
    await page.getByLabel('Cédula o correo').fill(USUARIO_REAL);
    await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD_REAL);
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();

    await expect(page).not.toHaveURL(/\/login$/);
    await expect(page).toHaveURL(/\/(profesor|estudiante|admin)\//);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('tutoria.token'))).toBeTruthy();

    consola.assertSinErrores();
  });
});
