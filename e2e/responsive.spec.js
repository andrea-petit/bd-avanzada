import { test, expect } from '@playwright/test';
import { prepararPagina, prepararSesion } from './helpers/mock-api.js';
import { observarConsola, observarRed } from './helpers/observador.js';

async function sinDesbordeHorizontal(page) {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(
    scrollWidth,
    `La página desborda horizontalmente (${scrollWidth}px > ${innerWidth}px)`,
  ).toBeLessThanOrEqual(innerWidth + 1);
}

test.describe('Móvil (390 × 844)', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('el login se ve completo y sin desborde horizontal', async ({ page }) => {
    const consola = observarConsola(page);
    const red = observarRed(page);
    await prepararPagina(page);
    await page.goto('/login');

    await expect(page.getByRole('heading', { level: 1, name: 'Inicia sesión' })).toBeVisible();
    await expect(page.getByLabel('Cédula o correo')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Iniciar sesión' })).toBeVisible();
    await sinDesbordeHorizontal(page);

    consola.assertSinErrores();
    red.assertSinFallos();
  });

  test('el estudiante navega con la barra inferior y ve su contador', async ({ page }) => {
    const consola = observarConsola(page);
    const red = observarRed(page);
    await prepararSesion(page, 'estudiante');
    await page.goto('/estudiante/materias');

    await expect(page.getByRole('heading', { level: 1, name: 'Hola, Ana' })).toBeVisible();

    const barraLateral = page.locator('aside');
    await expect(barraLateral).toBeHidden();
    const barraSuperior = page.getByRole('banner');
    await expect(barraSuperior).toBeVisible();
    const navInferior = page.getByRole('navigation', { name: 'Navegación principal' });
    await expect(navInferior).toBeVisible();
    await expect(navInferior.getByRole('link', { name: /Tutorías/ })).toContainText('2');
    await expect(navInferior.getByRole('link', { name: 'Solicitar' })).toBeVisible();
    await sinDesbordeHorizontal(page);

    await navInferior.getByRole('link', { name: /Tutorías/ }).click();
    await expect(page).toHaveURL(/\/estudiante\/tutorias$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Mis tutorías' })).toBeVisible();
    await sinDesbordeHorizontal(page);

    consola.assertSinErrores();
    red.assertSinFallos();
  });

  test('el menú de cuenta se abre desde la barra superior y cierra sesión', async ({ page }) => {
    await prepararSesion(page, 'profesor');
    await page.goto('/profesor/materias');
    await expect(page.getByRole('heading', { level: 1, name: 'Hola, Laura' })).toBeVisible();

    await page.getByRole('button', { name: 'Cuenta de Laura Gómez' }).click();
    await page.getByRole('button', { name: 'Cerrar sesión' }).click();

    await expect(page).toHaveURL(/\/login$/);
    expect(await page.evaluate(() => localStorage.getItem('tutoria.token'))).toBeNull();
  });

  test('el profesor ve sus contadores en la barra inferior y navega a alertas', async ({
    page,
  }) => {
    const consola = observarConsola(page);
    const red = observarRed(page);
    await prepararSesion(page, 'profesor');
    await page.goto('/profesor/materias');

    await expect(page.getByRole('heading', { level: 1, name: 'Hola, Laura' })).toBeVisible();
    const navInferior = page.getByRole('navigation', { name: 'Navegación principal' });
    await expect(navInferior).toBeVisible();
    await expect(navInferior.getByRole('link', { name: /Tutorías/ })).toContainText('1');
    await expect(navInferior.getByRole('link', { name: /Alertas/ })).toContainText('2');

    await navInferior.getByRole('link', { name: /Alertas/ }).click();
    await expect(page).toHaveURL(/\/profesor\/alertas$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Alertas' })).toBeVisible();
    await sinDesbordeHorizontal(page);

    consola.assertSinErrores();
    red.assertSinFallos();
  });

  test('el admin ve la tabla de materias sin desbordar la página', async ({ page }) => {
    const consola = observarConsola(page);
    const red = observarRed(page);
    await prepararSesion(page, 'admin');
    await page.goto('/admin/materias');

    await expect(page.getByRole('heading', { level: 1, name: 'Hola, Carlos' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Materias del sistema' })).toBeVisible();
    const navInferior = page.getByRole('navigation', { name: 'Navegación principal' });
    await expect(navInferior.getByRole('link', { name: 'Usuarios' })).toBeVisible();
    await expect(navInferior.getByRole('link', { name: 'Materias' })).toBeVisible();
    await sinDesbordeHorizontal(page);

    await navInferior.getByRole('link', { name: 'Usuarios' }).click();
    await expect(page).toHaveURL(/\/admin\/usuarios$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Usuarios' })).toBeVisible();
    await sinDesbordeHorizontal(page);

    consola.assertSinErrores();
    red.assertSinFallos();
  });

  test('el detalle de materia y el chat se adaptan al ancho móvil', async ({ page }) => {
    const consola = observarConsola(page);
    await prepararSesion(page, 'estudiante');
    await page.goto('/estudiante/materias/10');

    await expect(
      page.getByRole('heading', { level: 1, name: 'Cálculo Diferencial' }),
    ).toBeVisible();
    await expect(page.getByRole('region', { name: 'Nota final' })).toBeVisible();
    await sinDesbordeHorizontal(page);

    await page.goto('/estudiante/tutorias/3');
    await expect(page.getByLabel('Escribe tu mensaje a la tutora')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Enviar' })).toBeVisible();
    await sinDesbordeHorizontal(page);

    const scrollInterno = await page.getByRole('log', { name: 'Mensajes de la tutoría' }).evaluate((nodo) => {
      const estilos = getComputedStyle(nodo);
      return { overflowY: estilos.overflowY, maxHeight: estilos.maxHeight };
    });
    expect(scrollInterno.overflowY).toBe('visible');
    expect(scrollInterno.maxHeight).toBe('none');

    await page.getByLabel('Escribe tu mensaje a la tutora').fill('Prueba móvil');
    await page.getByRole('button', { name: 'Enviar' }).click();
    await expect(page.getByText('Prueba móvil', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Escribe tu mensaje a la tutora')).toBeVisible();
    await sinDesbordeHorizontal(page);

    consola.assertSinErrores();
  });
});

test.describe('Tablet (768 × 1024)', () => {
  test.use({ viewport: { width: 768, height: 1024 } });

  test('mantiene la barra inferior y oculta la lateral', async ({ page }) => {
    await prepararSesion(page, 'estudiante');
    await page.goto('/estudiante/materias');

    await expect(page.getByRole('heading', { level: 1, name: 'Hola, Ana' })).toBeVisible();
    await expect(page.locator('aside')).toBeHidden();
    await expect(
      page.getByRole('navigation', { name: 'Navegación principal' }),
    ).toBeVisible();
    await sinDesbordeHorizontal(page);
  });
});

test.describe('Escritorio (1280 × 800)', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('muestra la barra lateral y oculta las barras móviles', async ({ page }) => {
    const consola = observarConsola(page);
    await prepararSesion(page, 'profesor');
    await page.goto('/profesor/materias');

    await expect(page.getByRole('heading', { level: 1, name: 'Hola, Laura' })).toBeVisible();
    await expect(page.locator('aside')).toBeVisible();
    await expect(page.getByRole('banner')).toBeHidden();
    const nav = page.getByRole('navigation', { name: 'Navegación principal' });
    await expect(nav).toBeVisible();
    await expect(nav.getByRole('link', { name: /Tutorías/ })).toContainText('1');
    await expect(nav.getByRole('link', { name: /Alertas/ })).toContainText('2');

    consola.assertSinErrores();
  });

  test('muestra el botón de volver en detalle de tutoría y de materia en escritorio', async ({
    page,
  }) => {
    const consola = observarConsola(page);
    await prepararSesion(page, 'profesor');

    await page.goto('/profesor/tutorias/1');
    const volverTutoria = page.locator('main header').getByRole('link', { name: 'Tutorías' });
    await expect(volverTutoria).toBeVisible();
    await volverTutoria.click();
    await expect(page).toHaveURL(/\/profesor\/tutorias$/);

    await page.goto('/profesor/materias/10');
    const volverMateria = page.locator('main header').getByRole('link', { name: 'Mis materias' });
    await expect(volverMateria).toBeVisible();
    await volverMateria.click();
    await expect(page).toHaveURL(/\/profesor\/materias$/);

    consola.assertSinErrores();
  });
});
