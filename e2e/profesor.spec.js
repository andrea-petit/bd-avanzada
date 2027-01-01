import { test, expect } from '@playwright/test';
import { prepararSesion } from './helpers/mock-api.js';
import { observarConsola } from './helpers/observador.js';

test.describe('Profesor: panel y materias', () => {
  test('muestra el panel con materias, tutorías por revisar y alertas sin leer', async ({
    page,
  }) => {
    const consola = observarConsola(page);
    await prepararSesion(page, 'profesor');
    await page.goto('/profesor/materias');

    await expect(page.getByRole('heading', { level: 1, name: 'Hola, Laura' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Tus materias' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Cálculo Diferencial' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Álgebra Lineal' })).toBeVisible();

    const statTutorias = page.locator('article', { hasText: 'Tutorías por revisar' });
    await expect(statTutorias).toContainText('1');
    const statAlertas = page.locator('article', { hasText: 'Alertas sin leer' });
    await expect(statAlertas).toContainText('2');

    consola.assertSinErrores();
  });

  test('abre una materia y muestra el resumen con sus métricas', async ({ page }) => {
    const consola = observarConsola(page);
    await prepararSesion(page, 'profesor');
    await page.goto('/profesor/materias/10');

    await expect(
      page.getByRole('heading', { level: 1, name: 'Cálculo Diferencial' }),
    ).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Resumen' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    for (const nombre of ['Programación', 'Estudiantes', 'Notas', 'Asistencia']) {
      await expect(page.getByRole('tab', { name: nombre })).toBeVisible();
    }

    const panel = page.getByRole('tabpanel');
    await expect(panel.getByText('Estudiantes', { exact: true }).locator('..')).toContainText('2');
    await expect(panel.getByText('Tutorías abiertas').locator('..')).toContainText('2');
    await expect(panel.getByText('Sugerencias por revisar').locator('..')).toContainText('1');

    await expect(
      page.getByRole('heading', { level: 2, name: 'Configuración de la materia' }),
    ).toBeVisible();
    await expect(page.getByText('0 a 20')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ver tutorías de esta materia' })).toBeVisible();

    consola.assertSinErrores();
  });

  test('recalcular riesgo muestra el resultado de la revisión', async ({ page }) => {
    const consola = observarConsola(page);
    await prepararSesion(page, 'profesor');
    await page.goto('/profesor/materias/10');

    await page.getByRole('button', { name: 'Recalcular riesgo' }).click();
    await expect(
      page.getByText('Revisión lista: 1 tutorías sugeridas y 2 alertas nuevas.'),
    ).toBeVisible();

    consola.assertSinErrores();
  });

  test('edita la materia con validación y persiste los cambios', async ({ page }) => {
    const consola = observarConsola(page);
    const db = await prepararSesion(page, 'profesor');
    await page.goto('/profesor/materias/10');

    await page.getByRole('button', { name: 'Editar materia' }).first().click();
    const dialogo = page.getByRole('dialog', { name: 'Editar materia' });
    await expect(dialogo).toBeVisible();

    await dialogo.getByLabel('Nombre').fill('');
    await dialogo.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(dialogo.getByText('El nombre es obligatorio.')).toBeVisible();

    await dialogo.getByLabel('Nombre').fill('Cálculo Integral');
    await dialogo.getByRole('button', { name: 'Guardar cambios' }).click();

    await expect(page.getByText('Materia actualizada.')).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Cálculo Integral' }),
    ).toBeVisible();
    expect(db.materias.find((materia) => materia.id === 10).nombre).toBe('Cálculo Integral');

    consola.assertSinErrores();
  });

  test('muestra la nómina e inscribe un estudiante', async ({ page }) => {
    const consola = observarConsola(page);
    const db = await prepararSesion(page, 'profesor');
    await page.goto('/profesor/materias/10?tab=estudiantes');

    const nomina = page.getByRole('region', { name: 'Estudiantes inscritos en la materia' });
    await expect(nomina).toBeVisible();
    await expect(nomina).toContainText('Ana Torres');
    await expect(nomina).toContainText('Luis Pérez');

    await page.getByRole('button', { name: 'Inscribir estudiante' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Inscribir estudiante' });
    await expect(dialogo).toBeVisible();

    await dialogo.getByRole('button', { name: 'Inscribir estudiante' }).click();
    await expect(dialogo.getByText('Escribe la cédula.')).toBeVisible();
    await expect(dialogo.getByText('Escribe el nombre.')).toBeVisible();

    await dialogo.getByLabel('Cédula').fill('2000000009');
    await dialogo.getByLabel('Nombre').fill('Pedro Nuevo');
    await dialogo.getByRole('button', { name: 'Inscribir estudiante' }).click();

    await expect(
      page.getByText('Estudiante inscrito. Queda pendiente hasta que active su cuenta.'),
    ).toBeVisible();
    await expect(nomina).toContainText('Pedro Nuevo');
    await expect(nomina).toContainText('Pendiente de registro');
    expect(
      db.nominas[10].some(
        (estudiante) => estudiante.cedula === '2000000009' && estudiante.estado === 'pendiente',
      ),
    ).toBe(true);

    consola.assertSinErrores();
  });

  test('importa la nómina desde un PDF y actualiza la tabla', async ({ page }) => {
    const consola = observarConsola(page);
    await prepararSesion(page, 'profesor');
    await page.goto('/profesor/materias/10?tab=estudiantes');

    await page.getByRole('button', { name: 'Importar lista (PDF)' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Importar lista de inscripción' });
    await expect(dialogo).toBeVisible();
    await expect(dialogo.getByRole('button', { name: 'Importar lista' })).toBeDisabled();

    await dialogo.locator('input[type="file"]').setInputFiles({
      name: 'lista.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4'),
    });
    await expect(dialogo.getByText('lista.pdf')).toBeVisible();
    await dialogo.getByRole('button', { name: 'Importar lista' }).click();

    await expect(dialogo).toBeHidden();
    await expect(page.getByText('Lista de inscripción importada.')).toBeVisible();
    await expect(
      page.getByText('Se inscribieron 2 estudiantes (1 nuevo, 1 omitido).'),
    ).toBeVisible();
    const nomina = page.getByRole('region', { name: 'Estudiantes inscritos en la materia' });
    await expect(nomina).toContainText('Estudiante PDF');

    consola.assertSinErrores();
  });

  test('el botón superior lleva al importador de programación', async ({ page }) => {
    const consola = observarConsola(page);
    await prepararSesion(page, 'profesor');
    await page.goto('/profesor/materias/10?tab=programacion');

    const region = page.getByRole('region', { name: 'Importar programación desde Excel' });
    await expect(region).toBeVisible();
    const boton = page.getByRole('button', { name: 'Añadir/Editar programación' });
    await expect(boton).toBeVisible();
    await boton.click();
    await expect(region).toBeFocused();

    consola.assertSinErrores();
  });

  test('edita la programación y guarda los cambios', async ({ page }) => {
    const consola = observarConsola(page);
    const db = await prepararSesion(page, 'profesor');
    await page.goto('/profesor/materias/10?tab=programacion');

    const panelCorte1 = page.getByRole('region', { name: /^Corte 1/ });
    await expect(panelCorte1).toBeVisible();
    await expect(page.getByText('100 / 100', { exact: true })).toBeVisible();

    await panelCorte1.getByLabel('Título del tema 1').fill('Límites y continuidad');
    const barra = page.getByRole('region', { name: 'Cambios sin guardar' });
    await expect(barra).toContainText('1 cambio sin guardar');

    await barra.getByRole('button', { name: 'Guardar programación' }).click();
    await expect(
      page.getByText('Programación guardada. Las ponderaciones suman 100%.'),
    ).toBeVisible();
    expect(db.programaciones[10].cortes[0].temas[0].titulo).toBe('Límites y continuidad');

    consola.assertSinErrores();
  });

  test('cambia de corte en notas y avisa cuando aún no hay calificaciones', async ({ page }) => {
    await prepararSesion(page, 'profesor');
    await page.goto('/profesor/materias/10?tab=notas');

    await expect(
      page.getByRole('heading', { level: 2, name: 'Corte 1: Fundamentos' }),
    ).toBeVisible();
    await page.getByLabel('Corte', { exact: true }).selectOption({ label: 'Corte 2: Métodos (25%)' });

    await expect(
      page.getByRole('heading', { level: 2, name: 'Corte 2: Métodos' }),
    ).toBeVisible();
    await expect(page.getByText('Aún no hay notas en este corte.')).toBeVisible();
    await expect(page.getByLabel('Parcial 2 de Ana Torres')).toHaveValue('');
  });

  test('valida una nota, la guarda y muestra el riesgo generado', async ({ page }) => {
    const consola = observarConsola(page);
    const db = await prepararSesion(page, 'profesor');
    await page.goto('/profesor/materias/10?tab=notas');

    const celda = page.getByLabel('Parcial 1 de Luis Pérez');
    await expect(celda).toHaveValue('');
    await expect(page.getByLabel('Parcial 1 de Ana Torres')).toHaveValue('8.5');

    await celda.fill('25');
    await celda.blur();
    await expect(celda).toHaveAttribute('aria-invalid', 'true');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(
      page.getByText('Revisa las celdas marcadas antes de guardar.'),
    ).toBeVisible();
    expect(db.calificaciones['10:1011:502:1014']).toBeUndefined();

    await celda.fill('15');
    await celda.blur();
    await expect(celda).not.toHaveAttribute('aria-invalid', 'true');

    const barra = page.getByRole('region', { name: 'Cambios sin guardar' });
    await expect(barra).toContainText('1 nota sin guardar');
    await barra.getByRole('button', { name: 'Guardar cambios' }).click();

    await expect(
      page.getByText('Guardamos 1 nota. Se sugirieron 1 tutorías y 1 alertas.'),
    ).toBeVisible();
    expect(db.calificaciones['10:1011:502:1014']).toBe(15);
    await expect(page.getByLabel('Parcial 1 de Luis Pérez')).toHaveValue('15');

    consola.assertSinErrores();
  });

  test('edita una nota existente y permite borrarla dejando la celda vacía', async ({ page }) => {
    const consola = observarConsola(page);
    const db = await prepararSesion(page, 'profesor');
    await page.goto('/profesor/materias/10?tab=notas');

    const celda = page.getByLabel('Parcial 1 de Ana Torres');
    await expect(celda).toHaveValue('8.5');
    await celda.fill('12.5');
    await celda.blur();
    await page
      .getByRole('region', { name: 'Cambios sin guardar' })
      .getByRole('button', { name: 'Guardar cambios' })
      .click();

    await expect(
      page.getByText('Guardamos 1 nota. Se sugirieron 1 tutorías y 1 alertas.'),
    ).toBeVisible();
    expect(db.calificaciones['10:1011:501:1014']).toBe(12.5);
    await expect(page.getByLabel('Parcial 1 de Ana Torres')).toHaveValue('12.5');

    const editada = page.getByLabel('Parcial 1 de Ana Torres');
    await editada.fill('');
    await editada.blur();
    await expect(celda).not.toHaveAttribute('aria-invalid', 'true');
    await page
      .getByRole('region', { name: 'Cambios sin guardar' })
      .getByRole('button', { name: 'Guardar cambios' })
      .click();

    await expect(
      page.getByText('Borramos 1 nota. Se sugirieron 1 tutorías y 1 alertas.'),
    ).toBeVisible();
    expect(db.calificaciones['10:1011:501:1014']).toBeUndefined();
    await expect(page.getByLabel('Parcial 1 de Ana Torres')).toHaveValue('');

    consola.assertSinErrores();
  });

  test('descarga las notas del corte en PDF', async ({ page }) => {
    const consola = observarConsola(page);
    await prepararSesion(page, 'profesor');
    await page.goto('/profesor/materias/10?tab=notas');

    const [descarga] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Descargar PDF' }).click(),
    ]);
    expect(descarga.suggestedFilename()).toMatch(/^notas-.*-corte-\d+\.pdf$/);

    consola.assertSinErrores();
  });

  test('importa el acta provisional de notas y actualiza la matriz', async ({ page }) => {
    const consola = observarConsola(page);
    await prepararSesion(page, 'profesor');
    await page.goto('/profesor/materias/10?tab=notas');

    await page.getByRole('button', { name: 'Importar acta (Excel)' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Importar acta provisional de notas' });
    await expect(dialogo).toBeVisible();
    await expect(dialogo.getByRole('button', { name: 'Importar acta' })).toBeDisabled();

    await dialogo.locator('input[type="file"]').setInputFiles({
      name: 'acta.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: Buffer.from('xlsx'),
    });
    await expect(dialogo.getByText('acta.xlsx')).toBeVisible();
    await dialogo.getByRole('button', { name: 'Importar acta' }).click();

    await expect(dialogo).toBeHidden();
    await expect(page.getByText('Acta de notas importada.')).toBeVisible();
    await expect(
      page.getByText('Se importaron 4 notas en 4 cortes (0 estudiantes nuevos, 0 inscripciones creadas).'),
    ).toBeVisible();
    await expect(page.getByLabel('Parcial 1 de Ana Torres')).toHaveValue('17');

    consola.assertSinErrores();
  });

  test('importa notas desde un archivo Excel', async ({ page }) => {
    const consola = observarConsola(page);
    await prepararSesion(page, 'profesor');
    await page.goto('/profesor/materias/10?tab=notas');

    await page.getByRole('button', { name: 'Importar Excel' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Importar notas desde Excel' });
    await expect(dialogo).toBeVisible();
    await expect(dialogo.getByRole('button', { name: 'Importar archivo' })).toBeDisabled();

    await dialogo.locator('input[type="file"]').setInputFiles({
      name: 'notas.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: Buffer.from('xlsx'),
    });
    await expect(dialogo.getByText('notas.xlsx')).toBeVisible();
    await dialogo.getByRole('button', { name: 'Importar archivo' }).click();

    await expect(dialogo).toBeHidden();
    await expect(page.getByText('Importación completada.')).toBeVisible();
    await expect(
      page.getByText(
        'Se procesaron 2 estudiantes (2 pre-cargados) y se actualizaron 2 notas. Se sugirieron 1 tutorías y 1 alertas.',
      ),
    ).toBeVisible();

    consola.assertSinErrores();
  });

  test('registra asistencia con alerta manual y la persiste', async ({ page }) => {
    const consola = observarConsola(page);
    const db = await prepararSesion(page, 'profesor');
    await page.goto('/profesor/materias/10?tab=asistencia');

    const tabla = page.getByRole('region', { name: /^Asistencia del / });
    await expect(tabla).toBeVisible();
    const fecha = await page.getByLabel('Fecha').inputValue();

    const grupoAna = page.getByRole('group', { name: 'Asistencia de Ana Torres' });
    await expect(grupoAna.getByRole('radio', { name: 'Presente' })).toBeChecked();

    await grupoAna.getByText('Ausente', { exact: true }).click();
    await expect(grupoAna.getByRole('radio', { name: 'Ausente' })).toBeChecked();
    const filaAna = page.getByRole('row', { name: /Ana Torres/ });
    await filaAna.getByText('Alerta manual', { exact: true }).click();
    await expect(page.getByLabel('Marcar alerta manual para Ana Torres')).toBeChecked();

    await expect(page.getByLabel('Fecha')).toBeDisabled();
    const barra = page.getByRole('region', { name: 'Cambios sin guardar' });
    await expect(barra).toContainText('1 cambio sin guardar');

    await page.getByRole('button', { name: 'Guardar asistencia' }).click();
    await expect(page.getByText(/^Asistencia guardada para el /)).toBeVisible();

    const guardadas = db.asistencias[`10|${fecha}`];
    expect(guardadas).toHaveLength(2);
    const registroAna = guardadas.find((item) => item.inscripcion_id === 501);
    expect(registroAna.estado).toBe('ausente');
    expect(registroAna.alerta_manual_asistencia).toBe(true);

    await expect(grupoAna.getByRole('radio', { name: 'Ausente' })).toBeChecked();
    await expect(page.getByLabel('Marcar alerta manual para Ana Torres')).toBeChecked();
    await expect(page.getByLabel('Fecha')).toBeEnabled();

    consola.assertSinErrores();
  });

  test('muestra error de carga y permite reintentar', async ({ page }) => {
    const db = await prepararSesion(page, 'profesor');
    db.opciones.fallos['GET /materias'] = {
      status: 500,
      code: 'ERROR_INTERNO',
      message: 'Fallo de prueba',
    };
    await page.goto('/profesor/materias');

    await expect(
      page.getByRole('heading', { level: 2, name: 'No pudimos cargar tus materias.' }),
    ).toBeVisible();

    delete db.opciones.fallos['GET /materias'];
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Hola, Laura' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Cálculo Diferencial' })).toBeVisible();
  });
});

test.describe('Profesor: tutorías', () => {
  test('filtra tutorías por estado y por materia', async ({ page }) => {
    const consola = observarConsola(page);
    await prepararSesion(page, 'profesor');
    await page.goto('/profesor/tutorias');

    await expect(page.getByRole('heading', { level: 1, name: 'Tutorías' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ana Torres' })).toHaveCount(6);

    await page.getByRole('tab', { name: 'Por revisar' }).click();
    await expect(page).toHaveURL(/estado=por-revisar/);
    await expect(page.getByRole('link', { name: 'Ana Torres' })).toHaveCount(1);
    await expect(page.getByText('Sugerida', { exact: true })).toBeVisible();

    await page.getByRole('tab', { name: 'Abiertas' }).click();
    await expect(page.getByRole('link', { name: 'Ana Torres' })).toHaveCount(2);

    await page.getByRole('tab', { name: 'Completadas' }).click();
    await expect(page.getByRole('link', { name: 'Ana Torres' })).toHaveCount(1);

    await page.getByRole('tab', { name: 'Otras' }).click();
    await expect(page.getByRole('link', { name: 'Ana Torres' })).toHaveCount(2);

    await page.getByRole('tab', { name: 'Todas' }).click();
    await page.getByLabel('Materia', { exact: true }).first().selectOption('11');
    await expect(page).toHaveURL(/materia=11/);
    await expect(page.getByRole('link', { name: 'Ana Torres' })).toHaveCount(2);

    consola.assertSinErrores();
  });

  test('crea una tutoría manual y navega a su detalle', async ({ page }) => {
    const consola = observarConsola(page);
    const db = await prepararSesion(page, 'profesor');
    await page.goto('/profesor/tutorias');

    await page.getByRole('button', { name: 'Crear tutoría' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Crear tutoría manual' });
    await expect(dialogo).toBeVisible();

    await dialogo.getByLabel('Materia').selectOption('10');
    await expect(dialogo.getByLabel('Estudiante')).toBeEnabled();
    await dialogo.getByLabel('Estudiante').selectOption('501');
    await dialogo.getByLabel('Corte').selectOption('1011');
    await dialogo.getByRole('checkbox', { name: /Tema 1\.1/ }).check();
    await dialogo.getByLabel('Motivo (opcional)').fill('Refuerzo de límites');
    await dialogo.getByRole('button', { name: 'Crear tutoría' }).click();

    await expect(page.getByText('Tutoría creada y asignada al estudiante.')).toBeVisible();
    await expect(page).toHaveURL(/\/profesor\/tutorias\/100$/);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Tutoría de Ana Torres' }),
    ).toBeVisible();
    await expect(page.getByText('Asignada', { exact: true })).toBeVisible();

    const creada = db.tutorias.find((tutoria) => tutoria.id === 100);
    expect(creada.estado).toBe('asignada');
    expect(creada.motivo).toBe('Refuerzo de límites');
    expect(creada.temas).toEqual([{ id: 1012, titulo: 'Tema 1.1' }]);

    consola.assertSinErrores();
  });

  test('aprueba una tutoría sugerida y la asigna al estudiante', async ({ page }) => {
    const consola = observarConsola(page);
    const db = await prepararSesion(page, 'profesor');
    await page.goto('/profesor/tutorias/1');

    await expect(
      page.getByRole('heading', { level: 1, name: 'Tutoría de Ana Torres' }),
    ).toBeVisible();
    await expect(page.getByText('Sugerida', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Revisar y asignar' })).toBeVisible();

    const tema11 = page.getByRole('checkbox', { name: /Tema 1\.1/ });
    const tema12 = page.getByRole('checkbox', { name: /Tema 1\.2/ });
    await expect(tema11).toBeChecked();
    await expect(tema12).toBeChecked();
    await tema12.uncheck();

    await page.getByRole('button', { name: 'Aprobar y asignar' }).click();

    await expect(
      page.getByText('Tutoría asignada. Ana Torres tiene 7 días para conversar.'),
    ).toBeVisible();
    await expect(page.getByText('Asignada', { exact: true })).toBeVisible();
    await expect(page.getByText(/La conversación aún no empieza/)).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 2, name: 'Revisar y asignar' }),
    ).toHaveCount(0);

    const tutoria = db.tutorias.find((item) => item.id === 1);
    expect(tutoria.estado).toBe('asignada');
    expect(tutoria.temas).toEqual([{ id: 1012, titulo: 'Tema 1.1' }]);

    consola.assertSinErrores();
  });

  test('rechaza una tutoría sugerida tras confirmar', async ({ page }) => {
    const consola = observarConsola(page);
    const db = await prepararSesion(page, 'profesor');
    await page.goto('/profesor/tutorias/1');

    await page.getByRole('button', { name: 'Rechazar sugerencia' }).click();
    const dialogo = page.getByRole('dialog', { name: '¿Rechazar esta sugerencia?' });
    await expect(dialogo).toBeVisible();

    await dialogo.getByRole('button', { name: 'Rechazar sugerencia' }).click();

    await expect(page.getByText('Sugerencia rechazada.')).toBeVisible();
    await expect(page).toHaveURL(/\/profesor\/tutorias$/);
    expect(db.tutorias.find((item) => item.id === 1).estado).toBe('rechazada');

    consola.assertSinErrores();
  });

  test('sube material de apoyo a una tutoría abierta', async ({ page }) => {
    const consola = observarConsola(page);
    await prepararSesion(page, 'profesor');
    await page.goto('/profesor/tutorias/2');

    await expect(page.getByText('Asignada', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Material de apoyo' })).toBeVisible();
    const botonSubir = page.getByRole('button', { name: 'Subir material' });
    await expect(botonSubir).toBeDisabled();

    await page.locator('input[type="file"]').setInputFiles({
      name: 'guia.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4'),
    });
    await expect(page.getByText('guia.pdf')).toBeVisible();
    await botonSubir.click();

    await expect(page.getByText('Material adjunto a la tutoría.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Abrir material' })).toHaveAttribute(
      'href',
      'https://example.test/material-apoyo.pdf',
    );

    consola.assertSinErrores();
  });

  test('marca como leído el informe de una tutoría completada', async ({ page }) => {
    const consola = observarConsola(page);
    const db = await prepararSesion(page, 'profesor');
    db.tutorias.find((tutoria) => tutoria.id === 4).reporte.leido_por_profesor = false;

    await page.goto('/profesor/tutorias/4');

    await expect(page.getByText('Completada', { exact: true })).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 2, name: 'Resumen de la conversación' }),
    ).toBeVisible();
    await expect(page.getByText('Repasamos la regla de la cadena y los límites laterales.')).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: 'Puntos por reforzar' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: 'Recomendaciones' })).toBeVisible();

    await page.getByRole('button', { name: 'Marcar como leído' }).click();
    await expect(page.getByText('Informe marcado como leído.')).toBeVisible();
    await expect(page.getByText('Leído', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Marcar como leído' })).toHaveCount(0);
    expect(db.tutorias.find((tutoria) => tutoria.id === 4).reporte.leido_por_profesor).toBe(true);

    consola.assertSinErrores();
  });

  test('muestra la conversación en solo lectura y el aviso de tutoría vencida', async ({
    page,
  }) => {
    await prepararSesion(page, 'profesor');
    await page.goto('/profesor/tutorias/3');

    await expect(page.getByText('En progreso', { exact: true })).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 2, name: 'Conversación (solo lectura)' }),
    ).toBeVisible();
    await expect(page.getByText('No entiendo la derivada de una función compuesta.')).toBeVisible();
    await expect(
      page.getByText('Empecemos por la regla de la cadena. ¿Qué parte te confunde?'),
    ).toBeVisible();
    await expect(page.getByRole('textbox')).toHaveCount(0);

    await page.goto('/profesor/tutorias/5');
    await expect(
      page.getByText('El plazo de 7 días terminó sin completar la tutoría.'),
    ).toBeVisible();
    await expect(page.getByText('Tengo dudas con la regla del producto.')).toBeVisible();
  });

  test('muestra una tutoría rechazada como informativa', async ({ page }) => {
    await prepararSesion(page, 'profesor');
    await page.goto('/profesor/tutorias/6');

    await expect(page.getByText('Rechazada', { exact: true })).toBeVisible();
    await expect(page.getByText('Esta sugerencia fue rechazada.')).toBeVisible();
  });
});

test.describe('Profesor: alertas', () => {
  test('marca una alerta como leída y filtra por leídas', async ({ page }) => {
    const consola = observarConsola(page);
    const db = await prepararSesion(page, 'profesor');
    await page.goto('/profesor/alertas');

    await expect(page.getByRole('heading', { level: 1, name: 'Alertas' })).toBeVisible();
    await expect(page.getByText('2 sin leer', { exact: true })).toBeVisible();
    const mensajeAlta = 'Ana Torres tiene bajo rendimiento en Cálculo Diferencial.';
    const mensajeMedia = 'Ana Torres acumula ausencias en Cálculo Diferencial.';
    const mensajeLeida = 'La tutoría de Cálculo Diferencial venció sin completarse.';

    await expect(page.getByText(mensajeAlta)).toBeVisible();
    await expect(page.getByText(mensajeMedia)).toBeVisible();
    await expect(page.getByText(mensajeLeida)).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Ver tutoría relacionada' })).toHaveAttribute(
      'href',
      /\/profesor\/tutorias\/1$/,
    );

    await page.getByRole('button', { name: 'Marcar como leída' }).first().click();
    await expect(page.getByText('Alerta marcada como leída.')).toBeVisible();
    await expect(page.getByText(mensajeAlta)).toHaveCount(0);
    await expect(page.getByText(mensajeMedia)).toBeVisible();
    await expect(page.getByText('1 sin leer', { exact: true })).toBeVisible();
    expect(db.alertas.find((alerta) => alerta.id === 1).leida).toBe(true);

    await page.getByRole('tab', { name: 'Leídas' }).click();
    await expect(page.getByText(mensajeAlta)).toBeVisible();
    await expect(page.getByText(mensajeLeida)).toBeVisible();
    await expect(page.getByText(/^Leída el /).first()).toBeVisible();

    consola.assertSinErrores();
  });

  test('muestra error si no se puede marcar una alerta como leída', async ({ page }) => {
    const db = await prepararSesion(page, 'profesor');
    db.opciones.fallos['PATCH /alertas/1/leida'] = {
      status: 500,
      code: 'ERROR_INTERNO',
      message: 'Fallo de prueba',
    };
    await page.goto('/profesor/alertas');

    const mensajeAlta = 'Ana Torres tiene bajo rendimiento en Cálculo Diferencial.';
    await page.getByRole('button', { name: 'Marcar como leída' }).first().click();

    await expect(page.getByText('No pudimos marcar la alerta como leída.')).toBeVisible();
    await expect(page.getByText(mensajeAlta)).toBeVisible();
    expect(db.alertas.find((alerta) => alerta.id === 1).leida).toBe(false);
  });

  test('marca todas las alertas como leídas', async ({ page }) => {
    const consola = observarConsola(page);
    const db = await prepararSesion(page, 'profesor');
    await page.goto('/profesor/alertas');

    await expect(page.getByText('2 sin leer', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Marcar todas como leídas' }).click();

    await expect(page.getByText('Se marcaron 2 alertas como leídas.')).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'No tienes alertas sin leer. Todo está al día.' }),
    ).toBeVisible();
    await expect(page.getByText('0 sin leer', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Marcar todas como leídas' })).toBeDisabled();
    expect(db.alertas.filter((alerta) => !alerta.leida)).toHaveLength(0);

    consola.assertSinErrores();
  });

  test('recarga las alertas manualmente y al volver el foco', async ({ page }) => {
    const consola = observarConsola(page);
    const db = await prepararSesion(page, 'profesor');
    await page.goto('/profesor/alertas');

    const mensajeAlta = 'Ana Torres tiene bajo rendimiento en Cálculo Diferencial.';
    await expect(page.getByText(mensajeAlta)).toBeVisible();

    const nueva = {
      id: 99,
      severidad: 'media',
      tipo: 'inasistencia',
      mensaje: 'Nueva alerta generada mientras el profesor revisaba la página.',
      created_at: new Date().toISOString(),
      leida: false,
      leida_en: null,
      tutoria_id: null,
    };
    db.alertas.push(nueva);
    await page.getByRole('button', { name: 'Actualizar' }).click();
    await expect(page.getByText(nueva.mensaje)).toBeVisible();
    await expect(page.getByText('3 sin leer', { exact: true })).toBeVisible();

    const otra = {
      ...nueva,
      id: 100,
      mensaje: 'Alerta aparecida al enfocar la ventana.',
    };
    db.alertas.push(otra);
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(page.getByText(otra.mensaje)).toBeVisible();
    await expect(page.getByText('4 sin leer', { exact: true })).toBeVisible();

    consola.assertSinErrores();
  });
});
