import { test, expect } from '@playwright/test';
import { prepararSesion } from './helpers/mock-api.js';
import { observarConsola } from './helpers/observador.js';

test.describe('Estudiante: panel y materias', () => {
  test('muestra el panel con promedio, materias y tutorías abiertas', async ({ page }) => {
    const consola = observarConsola(page);
    await prepararSesion(page, 'estudiante');
    await page.goto('/estudiante/materias');

    await expect(page.getByRole('heading', { level: 1, name: 'Hola, Ana' })).toBeVisible();

    const statPromedio = page.locator('article', { hasText: 'Promedio general' });
    await expect(statPromedio).toContainText('12,25');
    const statTutorias = page.locator('article', { hasText: 'Tutorías abiertas' });
    await expect(statTutorias).toContainText('2');
    const statMaterias = page.locator('article', { hasText: 'Materias en curso' });
    await expect(statMaterias).toContainText('2');

    const tarjetaCalculo = page.locator('article', { hasText: 'Cálculo Diferencial' });
    await expect(tarjetaCalculo).toContainText('8,50');
    await expect(tarjetaCalculo).toContainText('/ 20');
    await expect(tarjetaCalculo).toContainText('En riesgo');

    const tarjetaAlgebra = page.locator('article', { hasText: 'Álgebra Lineal' });
    await expect(tarjetaAlgebra).toContainText('16,00');
    await expect(tarjetaAlgebra).toContainText('Aprobada');

    await expect(
      page.getByRole('link', { name: 'Cálculo Diferencial' }),
    ).toHaveAttribute('href', '/estudiante/materias/10');
    await expect(
      page.getByRole('link', { name: 'Álgebra Lineal' }),
    ).toHaveAttribute('href', '/estudiante/materias/11');

    consola.assertSinErrores();
  });

  test('muestra las notas por corte de una materia en riesgo', async ({ page }) => {
    const consola = observarConsola(page);
    await prepararSesion(page, 'estudiante');
    await page.goto('/estudiante/materias/10');

    await expect(
      page.getByRole('heading', { level: 1, name: 'Cálculo Diferencial' }),
    ).toBeVisible();

    const notaFinal = page.getByRole('region', { name: 'Nota final' });
    await expect(notaFinal).toContainText('8,50');
    await expect(notaFinal).toContainText('/ 20');
    await expect(notaFinal).toContainText('En riesgo');
    await expect(notaFinal).toContainText('Apruebas con 10 de 20.');

    const corte1 = page.getByRole('region', { name: 'Evaluaciones del corte 1: Fundamentos' });
    await expect(corte1).toBeVisible();
    await expect(corte1).toContainText('Parcial 1');
    await expect(corte1).toContainText('8,50');
    await expect(corte1).toContainText('100%');

    await expect(page.getByText('Sin notas todavía')).toHaveCount(3);
    await expect(page.getByText('Sin calificar').first()).toBeVisible();

    consola.assertSinErrores();
  });

  test('muestra una materia aprobada', async ({ page }) => {
    await prepararSesion(page, 'estudiante');
    await page.goto('/estudiante/materias/11');

    const notaFinal = page.getByRole('region', { name: 'Nota final' });
    await expect(notaFinal).toContainText('16,00');
    await expect(notaFinal).toContainText('Aprobada');
  });

  test('avisa cuando la materia no existe o no está inscrita', async ({ page }) => {
    await prepararSesion(page, 'estudiante');
    await page.goto('/estudiante/materias/999');

    await expect(
      page.getByRole('heading', {
        level: 2,
        name: 'No encontramos esta materia o no estás inscrito en ella.',
      }),
    ).toBeVisible();
  });

  test('muestra error de carga y permite reintentar', async ({ page }) => {
    const db = await prepararSesion(page, 'estudiante');
    db.opciones.fallos['GET /materias'] = {
      status: 500,
      code: 'ERROR_INTERNO',
      message: 'Fallo de prueba',
    };
    await page.goto('/estudiante/materias');

    await expect(
      page.getByRole('heading', { level: 2, name: 'No pudimos cargar tus materias.' }),
    ).toBeVisible();

    delete db.opciones.fallos['GET /materias'];
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Hola, Ana' })).toBeVisible();
  });

  test('muestra estado vacío si no tiene materias inscritas', async ({ page }) => {
    const db = await prepararSesion(page, 'estudiante');
    db.materias = [];
    await page.goto('/estudiante/materias');

    await expect(
      page.getByRole('heading', { level: 2, name: 'Aún no tienes materias inscritas' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Ver mis tutorías' }).click();
    await expect(page).toHaveURL(/\/estudiante\/tutorias$/);
  });
});

test.describe('Estudiante: mis tutorías', () => {
  test('filtra las tutorías por estado', async ({ page }) => {
    const consola = observarConsola(page);
    await prepararSesion(page, 'estudiante');
    await page.goto('/estudiante/tutorias');

    await expect(page.getByRole('heading', { level: 1, name: 'Mis tutorías' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Cálculo Diferencial' })).toHaveCount(2);
    await expect(page.getByText('Asignada', { exact: true })).toBeVisible();
    await expect(page.getByText('En progreso', { exact: true })).toBeVisible();

    await page.getByRole('tab', { name: 'Completadas' }).click();
    await expect(page).toHaveURL(/estado=completadas/);
    await expect(page.getByRole('link', { name: 'Álgebra Lineal' })).toHaveCount(1);
    await expect(page.getByText('Completada', { exact: true })).toBeVisible();

    await page.getByRole('tab', { name: 'Vencidas y rechazadas' }).click();
    await expect(page).toHaveURL(/estado=cerradas/);
    await expect(page.getByRole('link', { name: 'Cálculo Diferencial' })).toHaveCount(1);
    await expect(page.getByRole('link', { name: 'Álgebra Lineal' })).toHaveCount(1);
    await expect(page.getByText('Vencida', { exact: true })).toBeVisible();
    await expect(page.getByText('Rechazada', { exact: true })).toBeVisible();

    await page.getByRole('tab', { name: 'Todas' }).click();
    await expect(page).toHaveURL(/estado=todas/);
    await expect(page.getByRole('link', { name: 'Cálculo Diferencial' })).toHaveCount(3);
    await expect(page.getByRole('link', { name: 'Álgebra Lineal' })).toHaveCount(2);

    consola.assertSinErrores();
  });

  test('muestra estado vacío si no tiene tutorías', async ({ page }) => {
    const db = await prepararSesion(page, 'estudiante');
    db.tutorias = [];
    await page.goto('/estudiante/tutorias');

    await expect(
      page.getByRole('heading', { level: 2, name: 'Todavía no tienes tutorías' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Solicitar tutoría' }).first().click();
    await expect(page).toHaveURL(/\/estudiante\/solicitar$/);
  });
});

test.describe('Estudiante: solicitar tutoría', () => {
  test('valida materia y temas antes de enviar', async ({ page }) => {
    await prepararSesion(page, 'estudiante');
    await page.goto('/estudiante/solicitar');

    await expect(
      page.getByRole('heading', { level: 1, name: 'Solicitar tutoría' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Solicitar tutoría' }).click();
    await expect(page.getByText('Elige una materia.')).toBeVisible();

    await page.getByLabel('Materia', { exact: true }).selectOption('10');
    await expect(
      page.getByRole('group', { name: 'Temas que quieres trabajar' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Solicitar tutoría' }).click();
    await expect(page.getByText('Selecciona al menos un tema.')).toBeVisible();
  });

  test('crea una solicitud y abre el chat de la tutoría', async ({ page }) => {
    const consola = observarConsola(page);
    const db = await prepararSesion(page, 'estudiante');
    await page.goto('/estudiante/solicitar');

    await page.getByLabel('Materia', { exact: true }).selectOption('10');
    await page.getByRole('checkbox', { name: /Tema 1\.1/ }).check();
    await page.getByLabel('Motivo (opcional)').fill('Quiero repasar límites antes del parcial.');
    await page.getByRole('button', { name: 'Solicitar tutoría' }).click();

    await expect(
      page.getByText('Tutoría creada. Ya puedes escribirle a la tutora.'),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/estudiante\/tutorias\/100$/);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Tutoría de Cálculo Diferencial' }),
    ).toBeVisible();
    await expect(page.getByText('Asignada', { exact: true })).toBeVisible();
    await expect(page.getByText('Empieza la conversación.')).toBeVisible();
    await expect(
      page.getByText(/^Aún no hay mensajes\. Cuéntale a la tutora/),
    ).toBeVisible();

    const creada = db.tutorias.find((tutoria) => tutoria.id === 100);
    expect(creada.estado).toBe('asignada');
    expect(creada.motivo).toBe('Quiero repasar límites antes del parcial.');
    expect(creada.temas).toEqual([{ id: 1012, titulo: 'Tema 1.1' }]);

    consola.assertSinErrores();
  });

  test('avisa cuando ya existe una solicitud activa', async ({ page }) => {
    const db = await prepararSesion(page, 'estudiante');
    db.opciones.errorSolicitud = {
      status: 409,
      code: 'SOLICITUD_ACTIVA',
      message: 'Ya tienes una solicitud activa.',
    };
    await page.goto('/estudiante/solicitar');

    await page.getByLabel('Materia', { exact: true }).selectOption('10');
    await page.getByRole('checkbox', { name: /Tema 1\.1/ }).check();
    await page.getByRole('button', { name: 'Solicitar tutoría' }).click();

    await expect(page.getByText('Ya tienes una solicitud activa', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Ir a mis tutorías' }).click();
    await expect(page).toHaveURL(/\/estudiante\/tutorias$/);
  });
});

test.describe('Estudiante: chat de tutoría', () => {
  test('empieza a escribir en una tutoría asignada y pasa a en progreso', async ({ page }) => {
    const consola = observarConsola(page);
    const db = await prepararSesion(page, 'estudiante');
    await page.goto('/estudiante/tutorias/2');

    await expect(
      page.getByRole('heading', { level: 1, name: 'Tutoría de Cálculo Diferencial' }),
    ).toBeVisible();
    await expect(page.getByText('Asignada', { exact: true })).toBeVisible();
    await expect(page.getByText('Empieza la conversación.')).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Finalizar y generar informe' }),
    ).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Enviar' })).toBeDisabled();

    const campo = page.getByLabel('Escribe tu mensaje a la tutora');
    await campo.fill('¿Cómo empiezo con los límites?');
    await expect(page.getByRole('button', { name: 'Enviar' })).toBeEnabled();
    await page.getByRole('button', { name: 'Enviar' }).click();

    const mensajes = page.getByRole('log', { name: 'Mensajes de la tutoría' });
    await expect(mensajes).toContainText('¿Cómo empiezo con los límites?');
    await expect(mensajes).toContainText(
      'He revisado tu mensaje sobre "¿Cómo empiezo con los límites?".',
    );
    await expect(page.getByText('En progreso', { exact: true })).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Finalizar y generar informe' }),
    ).toBeVisible();
    await expect(page.getByText('Quedan 38 mensajes en esta tutoría.')).toBeVisible();

    const tutoria = db.tutorias.find((item) => item.id === 2);
    expect(tutoria.estado).toBe('en_progreso');
    expect(tutoria.mensajes).toHaveLength(2);

    consola.assertSinErrores();
  });

  test('finaliza una tutoría en progreso y muestra el informe', async ({ page }) => {
    const consola = observarConsola(page);
    const db = await prepararSesion(page, 'estudiante');
    await page.goto('/estudiante/tutorias/3');

    const mensajes = page.getByRole('log', { name: 'Mensajes de la tutoría' });
    await expect(mensajes).toContainText('No entiendo la derivada de una función compuesta.');
    await expect(mensajes).toContainText('Empecemos por la regla de la cadena.');
    await expect(page.getByText('Quedan 38 mensajes en esta tutoría.')).toBeVisible();

    await page.getByRole('button', { name: 'Finalizar y generar informe' }).click();
    const dialogo = page.getByRole('dialog', { name: '¿Finalizar la tutoría?' });
    await expect(dialogo).toBeVisible();
    await dialogo.getByRole('button', { name: 'Seguir conversando' }).click();
    await expect(dialogo).toBeHidden();
    expect(db.tutorias.find((item) => item.id === 3).estado).toBe('en_progreso');

    await page.getByRole('button', { name: 'Finalizar y generar informe' }).click();
    await expect(dialogo).toBeVisible();
    await dialogo.getByRole('button', { name: 'Finalizar y generar informe' }).click();

    await expect(page.getByText('Tutoría finalizada. Tu informe está listo.')).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 2, name: 'Resumen de la conversación' }),
    ).toBeVisible();
    await expect(
      page.getByText('La estudiante comprendió la regla de la cadena con ejemplos guiados.'),
    ).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: 'Puntos por reforzar' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: 'Recomendaciones' })).toBeVisible();
    await expect(page.getByText('Completada', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Escribe tu mensaje a la tutora')).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: 'Finalizar y generar informe' }),
    ).toHaveCount(0);

    const tutoria = db.tutorias.find((item) => item.id === 3);
    expect(tutoria.estado).toBe('completada');
    expect(tutoria.reporte.resumen_ejecutivo).toBe(
      'La estudiante comprendió la regla de la cadena con ejemplos guiados.',
    );

    consola.assertSinErrores();
  });

  test('muestra el informe de una tutoría completada en solo lectura', async ({ page }) => {
    await prepararSesion(page, 'estudiante');
    await page.goto('/estudiante/tutorias/4');

    await expect(page.getByText('Completada', { exact: true })).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 2, name: 'Resumen de la conversación' }),
    ).toBeVisible();
    await expect(
      page.getByText('Repasamos la regla de la cadena y los límites laterales.'),
    ).toBeVisible();
    await expect(page.getByText('Regla de la cadena', { exact: true })).toBeVisible();
    await expect(page.getByText('Confunde la derivada interna con la externa.')).toBeVisible();
    await expect(
      page.getByText('Practica cinco ejercicios y explica cada paso en voz alta.'),
    ).toBeVisible();
    await expect(page.getByLabel('Escribe tu mensaje a la tutora')).toHaveCount(0);
  });

  test('muestra una tutoría vencida sin permitir escribir', async ({ page }) => {
    await prepararSesion(page, 'estudiante');
    await page.goto('/estudiante/tutorias/5');

    await expect(page.getByText('Vencida', { exact: true })).toBeVisible();
    await expect(page.getByText('El plazo de esta tutoría terminó.', { exact: true })).toBeVisible();
    const mensajes = page.getByRole('log', { name: 'Mensajes de la tutoría' });
    await expect(mensajes).toContainText('Tengo dudas con la regla del producto.');
    await expect(page.getByLabel('Escribe tu mensaje a la tutora')).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: 'Finalizar y generar informe' }),
    ).toHaveCount(0);
  });

  test('muestra una tutoría rechazada como informativa', async ({ page }) => {
    await prepararSesion(page, 'estudiante');
    await page.goto('/estudiante/tutorias/6');

    await expect(page.getByText('Rechazada', { exact: true })).toBeVisible();
    await expect(page.getByText('Esta tutoría fue rechazada.', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Conversación' })).toHaveCount(0);
    await expect(page.getByLabel('Escribe tu mensaje a la tutora')).toHaveCount(0);
  });

  test('el estudiante rechaza una tutoría asignada y aparece en Vencidas y rechazadas', async ({
    page,
  }) => {
    const consola = observarConsola(page);
    const db = await prepararSesion(page, 'estudiante');
    await page.goto('/estudiante/tutorias/2');

    await expect(
      page.getByRole('heading', { level: 1, name: 'Tutoría de Cálculo Diferencial' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Rechazar tutoría' }).click();
    const dialogo = page.getByRole('dialog', { name: '¿Rechazar la tutoría?' });
    await expect(dialogo).toBeVisible();
    await dialogo.getByRole('button', { name: 'Rechazar tutoría' }).click();

    await expect(page.getByText('Tutoría rechazada.')).toBeVisible();
    await expect(page.getByText('Rechazada', { exact: true })).toBeVisible();
    await expect(page.getByText('Esta tutoría fue rechazada.', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Escribe tu mensaje a la tutora')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Finalizar y generar informe' })).toHaveCount(0);
    expect(db.tutorias.find((tutoria) => tutoria.id === 2).estado).toBe('rechazada');

    await page.goto('/estudiante/tutorias?estado=cerradas');
    const tarjeta = page
      .locator('article', { hasText: 'Cálculo Diferencial' })
      .filter({ hasText: 'Rechazada' });
    await expect(tarjeta).toBeVisible();

    consola.assertSinErrores();
  });

  test('muestra error y permite reintentar si la tutoría no se puede abrir', async ({ page }) => {
    const db = await prepararSesion(page, 'estudiante');
    db.opciones.fallos['GET /tutorias/3'] = {
      status: 500,
      code: 'ERROR_INTERNO',
      message: 'Fallo de prueba',
    };
    await page.goto('/estudiante/tutorias/3');

    await expect(
      page.getByRole('heading', { level: 2, name: 'No pudimos abrir esta tutoría.' }),
    ).toBeVisible();

    delete db.opciones.fallos['GET /tutorias/3'];
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Tutoría de Cálculo Diferencial' }),
    ).toBeVisible();
  });
});
