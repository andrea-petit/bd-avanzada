import { test, expect } from '@playwright/test';
import {
  CREDENCIALES,
  PASSWORD_DEMO,
  TOKENS,
  prepararPagina,
  prepararSesion,
} from './helpers/mock-api.js';
import { observarConsola } from './helpers/observador.js';

test.describe('Autenticación y acceso', () => {
  test('sin sesión redirige a /login con aviso de sesión expirada', async ({ page }) => {
    await prepararPagina(page);
    await page.goto('/profesor/materias');
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { name: 'Inicia sesión' })).toBeVisible();
    await expect(page.getByText('Tu sesión expiró.')).toBeVisible();
  });

  test('el formulario de login valida campos vacíos', async ({ page }) => {
    await prepararPagina(page);
    await page.goto('/login');
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();
    await expect(page.getByText('Escribe tu cédula o correo.')).toBeVisible();
    await expect(page.getByText('Escribe tu contraseña.')).toBeVisible();
  });

  test('credenciales inválidas muestran el error del servidor', async ({ page }) => {
    await prepararPagina(page);
    await page.goto('/login');
    await page.getByLabel('Cédula o correo').fill('admin@utp.edu.co');
    await page.getByLabel('Contraseña', { exact: true }).fill('incorrecta');
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();
    await expect(page.getByRole('alert')).toContainText('No pudimos iniciar sesión.');
    await expect(page.getByRole('alert')).toContainText(
      'La cédula, el correo o la contraseña no son correctos.',
    );
    expect(await page.evaluate(() => localStorage.getItem('tutoria.token'))).toBeNull();
  });

  const destinos = [
    { rol: 'profesor', url: /\/profesor\/materias$/, saludo: 'Hola, Laura' },
    { rol: 'estudiante', url: /\/estudiante\/materias$/, saludo: 'Hola, Ana' },
    { rol: 'admin', url: /\/admin\/materias$/, saludo: 'Hola, Carlos' },
  ];

  for (const { rol, url, saludo } of destinos) {
    test(`login como ${rol} entra a su panel`, async ({ page }) => {
      const consola = observarConsola(page);
      await prepararPagina(page);
      await page.goto('/login');
      await page.getByLabel('Cédula o correo').fill(CREDENCIALES[rol].identificador);
      await page.getByLabel('Contraseña', { exact: true }).fill(CREDENCIALES[rol].password);
      await page.getByRole('button', { name: 'Iniciar sesión' }).click();
      await expect(page).toHaveURL(url);
      await expect(page.getByRole('heading', { level: 1, name: saludo })).toBeVisible();
      expect(await page.evaluate(() => localStorage.getItem('tutoria.token'))).toBe(
        TOKENS[rol],
      );
      consola.assertSinErrores();
    });
  }

  test('muestra la animación de bienvenida al iniciar sesión y luego desaparece', async ({
    page,
  }) => {
    const consola = observarConsola(page);
    await prepararPagina(page);
    await page.goto('/login');
    await page.getByLabel('Cédula o correo').fill(CREDENCIALES.estudiante.identificador);
    await page.getByLabel('Contraseña', { exact: true }).fill(CREDENCIALES.estudiante.password);
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();

    await expect(page).toHaveURL(/\/estudiante\/materias$/);
    const bienvenida = page.getByRole('status').filter({ hasText: /Bienvenido/ });
    await expect(bienvenida).toBeVisible();
    await expect(bienvenida).toContainText('Ana');
    await expect(page.getByRole('heading', { level: 1, name: 'Hola, Ana' })).toBeVisible();
    await expect(bienvenida).toHaveCount(0, { timeout: 5000 });

    consola.assertSinErrores();
  });

  test('el menú de cuenta cierra sesión y limpia el token', async ({ page }) => {
    await prepararSesion(page, 'profesor');
    await page.goto('/profesor/materias');
    await expect(page.getByRole('heading', { level: 1, name: 'Hola, Laura' })).toBeVisible();

    await page.getByRole('button', { name: 'Cuenta de Laura Gómez' }).click();
    await page.getByRole('button', { name: 'Cerrar sesión' }).click();

    await expect(page).toHaveURL(/\/login$/);
    expect(await page.evaluate(() => localStorage.getItem('tutoria.token'))).toBeNull();

    await page.goto('/profesor/materias');
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByText('Tu sesión expiró.')).toBeVisible();
  });

  test('un rol no puede entrar a las rutas de otro rol', async ({ page }) => {
    await prepararSesion(page, 'estudiante');
    await page.goto('/admin/materias');
    await expect(page).toHaveURL(/\/estudiante\/materias$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Hola, Ana' })).toBeVisible();
  });

  test('con sesión activa /login redirige al inicio del rol', async ({ page }) => {
    await prepararSesion(page, 'admin');
    await page.goto('/login');
    await expect(page).toHaveURL(/\/admin\/materias$/);
  });

  test('la raíz redirige al inicio del rol', async ({ page }) => {
    await prepararSesion(page, 'profesor');
    await page.goto('/');
    await expect(page).toHaveURL(/\/profesor\/materias$/);
  });
});

test.describe('Activación de cuenta', () => {
  test('valida los campos del formulario', async ({ page }) => {
    await prepararPagina(page);
    await page.goto('/activar');
    await page.getByRole('button', { name: 'Activar cuenta' }).click();
    await expect(page.getByText('Escribe tu cédula.')).toBeVisible();
    await expect(page.getByText('Escribe un correo válido.')).toBeVisible();
    await expect(page.getByText('Escribe una contraseña.')).toBeVisible();
  });

  test('valida formato de correo, longitud y confirmación de contraseña', async ({ page }) => {
    await prepararPagina(page);
    await page.goto('/activar');
    await page.getByLabel('Cédula').fill('2000000002');
    await page.getByLabel('Correo').fill('correo-malo');
    await page.getByLabel('Contraseña', { exact: true }).fill('123');
    await page.getByLabel('Repite la contraseña').fill('1234');
    await page.getByRole('button', { name: 'Activar cuenta' }).click();
    await expect(page.getByText('Escribe un correo válido.')).toBeVisible();
    await expect(page.getByText('Usa al menos 6 caracteres.')).toBeVisible();
    await expect(page.getByText('Las contraseñas no coinciden.')).toBeVisible();
  });

  test('activación exitosa vuelve a /login con aviso y correo precargado', async ({ page }) => {
    const consola = observarConsola(page);
    const db = await prepararPagina(page);
    await page.goto('/activar');
    await page.getByLabel('Cédula').fill('2000000002');
    await page.getByLabel('Correo').fill('nuevo@utp.edu.co');
    await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD_DEMO);
    await page.getByLabel('Repite la contraseña').fill(PASSWORD_DEMO);
    await page.getByRole('button', { name: 'Activar cuenta' }).click();

    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByText('Cuenta activa.')).toBeVisible();
    await expect(page.getByLabel('Cédula o correo')).toHaveValue('nuevo@utp.edu.co');
    expect(db.nomina['2000000002'].estado).toBe('activo');
    consola.assertSinErrores();
  });

  test('cuenta ya activa muestra enlace para iniciar sesión', async ({ page }) => {
    await prepararPagina(page);
    await page.goto('/activar');
    await page.getByLabel('Cédula').fill('2000000003');
    await page.getByLabel('Correo').fill('activo@utp.edu.co');
    await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD_DEMO);
    await page.getByLabel('Repite la contraseña').fill(PASSWORD_DEMO);
    await page.getByRole('button', { name: 'Activar cuenta' }).click();

    const alerta = page.getByRole('alert');
    await expect(alerta).toContainText('No pudimos activar tu cuenta.');
    await expect(alerta).toContainText('Esta cuenta ya está activa.');
    await alerta.getByRole('link', { name: 'Ir a iniciar sesión' }).click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByLabel('Cédula o correo')).toHaveValue('activo@utp.edu.co');
  });

  test('cédula fuera de nómina muestra el error correspondiente', async ({ page }) => {
    await prepararPagina(page);
    await page.goto('/activar');
    await page.getByLabel('Cédula').fill('9999999999');
    await page.getByLabel('Correo').fill('nadie@utp.edu.co');
    await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD_DEMO);
    await page.getByLabel('Repite la contraseña').fill(PASSWORD_DEMO);
    await page.getByRole('button', { name: 'Activar cuenta' }).click();

    await expect(page.getByRole('alert')).toContainText(
      'No encontramos tu cédula en la nómina.',
    );
  });

  test('correo que no coincide con la nómina muestra el error correspondiente', async ({
    page,
  }) => {
    await prepararPagina(page);
    await page.goto('/activar');
    await page.getByLabel('Cédula').fill('2000000002');
    await page.getByLabel('Correo').fill('otro@utp.edu.co');
    await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD_DEMO);
    await page.getByLabel('Repite la contraseña').fill(PASSWORD_DEMO);
    await page.getByRole('button', { name: 'Activar cuenta' }).click();

    await expect(page.getByRole('alert')).toContainText(
      'El correo no coincide con el que registró tu profesor.',
    );
  });
});

test.describe('Página no encontrada', () => {
  test('muestra 404 con enlace a login sin sesión', async ({ page }) => {
    await prepararPagina(page);
    await page.goto('/ruta-inexistente');
    await expect(
      page.getByRole('heading', { name: 'No encontramos esta página.' }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ir a iniciar sesión' })).toBeVisible();
  });

  test('muestra 404 con enlace al inicio con sesión activa', async ({ page }) => {
    await prepararSesion(page, 'estudiante');
    await page.goto('/ruta-inexistente');
    await expect(
      page.getByRole('heading', { name: 'No encontramos esta página.' }),
    ).toBeVisible();
    await page.getByRole('link', { name: 'Volver al inicio' }).click();
    await expect(page).toHaveURL(/\/estudiante\/materias$/);
  });
});
