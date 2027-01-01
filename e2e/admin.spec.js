import { test, expect } from '@playwright/test';
import { prepararSesion } from './helpers/mock-api.js';
import { observarConsola } from './helpers/observador.js';

test.describe('Admin: usuarios', () => {
  test('lista usuarios y filtra por rol y estado', async ({ page }) => {
    const consola = observarConsola(page);
    await prepararSesion(page, 'admin');
    await page.goto('/admin/usuarios');

    await expect(page.getByRole('heading', { level: 1, name: 'Usuarios' })).toBeVisible();
    const tabla = page.getByRole('region', { name: 'Usuarios del sistema' });
    await expect(tabla).toContainText('Carlos Ruiz');
    await expect(tabla).toContainText('Laura Gómez');
    await expect(tabla).toContainText('Jorge Salazar');
    await expect(tabla).toContainText('Ana Torres');
    await expect(tabla).toContainText('Pendiente de registro');

    await page.getByLabel('Rol', { exact: true }).first().selectOption('profesor');
    await expect(page).toHaveURL(/rol=profesor/);
    await expect(tabla).toContainText('Laura Gómez');
    await expect(tabla).toContainText('Jorge Salazar');
    await expect(tabla).not.toContainText('Ana Torres');
    await expect(tabla).not.toContainText('Carlos Ruiz');

    await page.getByLabel('Estado', { exact: true }).first().selectOption('pendiente');
    await expect(page).toHaveURL(/estado=pendiente/);
    await expect(tabla).toContainText('Jorge Salazar');
    await expect(tabla).not.toContainText('Laura Gómez');

    consola.assertSinErrores();
  });

  test('valida el formulario de creación y crea un usuario', async ({ page }) => {
    const consola = observarConsola(page);
    const db = await prepararSesion(page, 'admin');
    await page.goto('/admin/usuarios');

    await page.getByRole('button', { name: 'Crear usuario' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Crear usuario' });
    await expect(dialogo).toBeVisible();

    await dialogo.getByRole('button', { name: 'Crear usuario' }).click();
    await expect(dialogo.getByText('La cédula es obligatoria.')).toBeVisible();
    await expect(dialogo.getByText('El nombre es obligatorio.')).toBeVisible();
    await expect(dialogo.getByText('El correo es obligatorio.')).toBeVisible();
    await expect(dialogo.getByText('Escribe una contraseña.')).toBeVisible();

    await dialogo.getByLabel('Cédula').fill('1000000009');
    await dialogo.getByLabel('Nombre').fill('Marta Docente');
    await dialogo.getByLabel('Correo').fill('marta@utp.edu.co');
    await dialogo.getByLabel('Contraseña', { exact: true }).fill('Clave123');
    await dialogo.getByLabel('Rol', { exact: true }).selectOption('profesor');
    await dialogo.getByRole('button', { name: 'Crear usuario' }).click();

    await expect(
      page.getByText('Usuario creado. Ya puede iniciar sesión con su cédula o correo.'),
    ).toBeVisible();
    await expect(dialogo).toBeHidden();

    const tabla = page.getByRole('region', { name: 'Usuarios del sistema' });
    await expect(tabla).toContainText('Marta Docente');
    const creado = db.usuarios.find((usuario) => usuario.cedula === '1000000009');
    expect(creado).toMatchObject({
      nombre: 'Marta Docente',
      correo: 'marta@utp.edu.co',
      rol: 'profesor',
      estado: 'activo',
    });

    consola.assertSinErrores();
  });

  test('muestra el error del servidor al crear con una cédula duplicada', async ({ page }) => {
    await prepararSesion(page, 'admin');
    await page.goto('/admin/usuarios');

    await page.getByRole('button', { name: 'Crear usuario' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Crear usuario' });
    await dialogo.getByLabel('Cédula').fill('1000000002');
    await dialogo.getByLabel('Nombre').fill('Laura Duplicada');
    await dialogo.getByLabel('Correo').fill('otra@utp.edu.co');
    await dialogo.getByLabel('Contraseña', { exact: true }).fill('Clave123');
    await dialogo.getByRole('button', { name: 'Crear usuario' }).click();

    await expect(dialogo.getByText('No pudimos crear el usuario.', { exact: true })).toBeVisible();
    await expect(dialogo.getByText('Ya existe una cuenta con esa cédula.')).toBeVisible();
    await expect(dialogo).toBeVisible();
  });

  test('edita un usuario existente y guarda los cambios', async ({ page }) => {
    const consola = observarConsola(page);
    const db = await prepararSesion(page, 'admin');
    await page.goto('/admin/usuarios');

    await page.getByRole('button', { name: 'Editar a Jorge Salazar' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Editar usuario' });
    await expect(dialogo).toBeVisible();
    await expect(dialogo.getByLabel('Cédula')).toHaveValue('1000000004');
    await expect(dialogo.getByLabel('Nombre')).toHaveValue('Jorge Salazar');
    await expect(dialogo.getByLabel('Estado', { exact: true })).toHaveValue('pendiente');

    await dialogo.getByLabel('Nombre').fill('Jorge Salazar Ríos');
    await dialogo.getByLabel('Estado', { exact: true }).selectOption('activo');
    await dialogo.getByRole('button', { name: 'Guardar cambios' }).click();

    await expect(page.getByText('Usuario actualizado.')).toBeVisible();
    await expect(dialogo).toBeHidden();

    const tabla = page.getByRole('region', { name: 'Usuarios del sistema' });
    await expect(tabla).toContainText('Jorge Salazar Ríos');
    const fila = tabla.getByRole('row', { name: /Jorge Salazar Ríos/ });
    await expect(fila).toContainText('Activo');
    await expect(fila).not.toContainText('Pendiente de registro');
    expect(db.usuarios.find((usuario) => usuario.id === 4)).toMatchObject({
      nombre: 'Jorge Salazar Ríos',
      estado: 'activo',
    });

    consola.assertSinErrores();
  });

  test('edita un estudiante sin convertirlo en profesor', async ({ page }) => {
    const consola = observarConsola(page);
    const db = await prepararSesion(page, 'admin');
    await page.goto('/admin/usuarios');

    await page.getByRole('button', { name: 'Editar a Ana Torres' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Editar usuario' });
    await expect(dialogo).toBeVisible();
    const rol = dialogo.getByLabel('Rol', { exact: true });
    await expect(rol).toHaveValue('estudiante');
    await expect(rol).toBeDisabled();

    await dialogo.getByLabel('Nombre').fill('Ana Torres Actualizada');
    await dialogo.getByRole('button', { name: 'Guardar cambios' }).click();

    await expect(page.getByText('Usuario actualizado.')).toBeVisible();
    await expect(dialogo).toBeHidden();
    const fila = page
      .getByRole('region', { name: 'Usuarios del sistema' })
      .getByRole('row', { name: /Ana Torres Actualizada/ });
    await expect(fila).toContainText('Estudiante');
    expect(db.usuarios.find((usuario) => usuario.id === 3)).toMatchObject({
      nombre: 'Ana Torres Actualizada',
      rol: 'estudiante',
    });

    consola.assertSinErrores();
  });

  test('inactiva y reactiva un usuario con confirmación', async ({ page }) => {
    const consola = observarConsola(page);
    const db = await prepararSesion(page, 'admin');
    await page.goto('/admin/usuarios');

    await page.getByRole('button', { name: 'Inactivar a Jorge Salazar' }).click();
    const dialogoInactivar = page.getByRole('dialog', { name: '¿Inactivar a Jorge Salazar?' });
    await expect(dialogoInactivar).toBeVisible();
    await dialogoInactivar.getByRole('button', { name: 'Inactivar usuario' }).click();

    await expect(page.getByText('Usuario inactivado.')).toBeVisible();
    await expect(dialogoInactivar).toBeHidden();
    const fila = page
      .getByRole('region', { name: 'Usuarios del sistema' })
      .getByRole('row', { name: /Jorge Salazar/ });
    await expect(fila).toContainText('Inactivo');
    expect(db.usuarios.find((usuario) => usuario.id === 4).estado).toBe('inactivo');

    await page.getByRole('button', { name: 'Reactivar a Jorge Salazar' }).click();
    const dialogoReactivar = page.getByRole('dialog', { name: '¿Reactivar a Jorge Salazar?' });
    await dialogoReactivar.getByRole('button', { name: 'Reactivar usuario' }).click();

    await expect(page.getByText('Usuario reactivado.')).toBeVisible();
    await expect(fila).toContainText('Activo');
    expect(db.usuarios.find((usuario) => usuario.id === 4).estado).toBe('activo');

    consola.assertSinErrores();
  });

  test('revierte un profesor a estudiante con confirmación explícita', async ({ page }) => {
    const consola = observarConsola(page);
    const db = await prepararSesion(page, 'admin');
    await page.goto('/admin/usuarios');

    await page.getByRole('button', { name: 'Editar a Laura Gómez' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Editar usuario' });
    await dialogo.getByLabel('Rol', { exact: true }).selectOption('estudiante');
    await expect(dialogo.getByText('Vas a cambiar el rol a estudiante.')).toBeVisible();
    await dialogo.getByRole('button', { name: 'Guardar cambios' }).click();

    const confirmar = page.getByRole('dialog', { name: '¿Volver a estudiante?' });
    await expect(confirmar).toBeVisible();
    await confirmar.getByRole('button', { name: 'Volver a estudiante' }).click();

    await expect(page.getByText('Usuario actualizado.')).toBeVisible();
    const fila = page
      .getByRole('region', { name: 'Usuarios del sistema' })
      .getByRole('row', { name: /Laura Gómez/ });
    await expect(fila).toContainText('Estudiante');
    expect(db.usuarios.find((usuario) => usuario.id === 2).rol).toBe('estudiante');

    consola.assertSinErrores();
  });

  test('muestra error de carga y permite reintentar', async ({ page }) => {
    const db = await prepararSesion(page, 'admin');
    db.opciones.fallos['GET /usuarios'] = {
      status: 500,
      code: 'ERROR_INTERNO',
      message: 'Fallo de prueba',
    };
    await page.goto('/admin/usuarios');

    await expect(
      page.getByRole('heading', { level: 2, name: 'No pudimos cargar los usuarios.' }),
    ).toBeVisible();

    delete db.opciones.fallos['GET /usuarios'];
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(page.getByRole('region', { name: 'Usuarios del sistema' })).toBeVisible();
  });
});

test.describe('Admin: materias', () => {
  test('muestra el panel con métricas y el listado de materias', async ({ page }) => {
    const consola = observarConsola(page);
    await prepararSesion(page, 'admin');
    await page.goto('/admin/materias');

    await expect(page.getByRole('heading', { level: 1, name: 'Hola, Carlos' })).toBeVisible();
    const statMaterias = page.locator('article', { hasText: 'Materias registradas' });
    await expect(statMaterias).toContainText('2');
    const statDocentes = page.locator('article', { hasText: 'Docentes' });
    await expect(statDocentes).toContainText('2');
    await expect(statDocentes).toContainText('1 pendiente de registro');
    const statPeriodos = page.locator('article', { hasText: 'Periodos activos' });
    await expect(statPeriodos).toContainText('1');

    await expect(
      page.getByRole('heading', { level: 2, name: 'Listado de materias' }),
    ).toBeVisible();
    const tabla = page.getByRole('region', { name: 'Materias del sistema' });
    await expect(tabla).toContainText('MAT101');
    await expect(tabla).toContainText('Cálculo Diferencial');
    await expect(tabla).toContainText('Laura Gómez');
    await expect(tabla).toContainText('Aprueba con 10 de 20.');
    await expect(tabla).toContainText('Asistencia mínima 75%.');
    await expect(
      page.getByRole('link', { name: 'Programación de Cálculo Diferencial' }),
    ).toHaveAttribute('href', '/admin/materias/10/programacion');

    consola.assertSinErrores();
  });

  test('valida los campos y crea una materia', async ({ page }) => {
    const consola = observarConsola(page);
    const db = await prepararSesion(page, 'admin');
    await page.goto('/admin/materias');

    await page.getByRole('button', { name: 'Crear materia' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Crear materia' });
    await expect(dialogo).toBeVisible();

    await dialogo.getByRole('button', { name: 'Crear materia' }).click();
    await expect(dialogo.getByText('El código es obligatorio.')).toBeVisible();
    await expect(dialogo.getByText('El nombre es obligatorio.')).toBeVisible();
    await expect(dialogo.getByText('El periodo es obligatorio.')).toBeVisible();
    await expect(dialogo.getByText('Elige un docente.')).toBeVisible();

    await dialogo.getByLabel('Código').fill('MAT103');
    await dialogo.getByLabel('Nombre').fill('Física I');
    await dialogo.getByLabel('Periodo').fill('2026-1');
    await dialogo.getByLabel('Docente').selectOption('2');
    await dialogo.getByLabel('Nota aprobatoria').fill('25');
    await dialogo.getByRole('button', { name: 'Crear materia' }).click();
    await expect(
      dialogo.getByText('Debe ser mayor que 0 y no superar la escala máxima.'),
    ).toBeVisible();

    await dialogo.getByLabel('Nota aprobatoria').fill('12');
    await dialogo.getByRole('button', { name: 'Crear materia' }).click();

    await expect(
      page.getByText('Materia creada. Ya puedes configurar su programación.'),
    ).toBeVisible();
    await expect(dialogo).toBeHidden();

    const tabla = page.getByRole('region', { name: 'Materias del sistema' });
    await expect(tabla).toContainText('MAT103');
    await expect(tabla).toContainText('Física I');
    const creada = db.materias.find((materia) => materia.codigo === 'MAT103');
    expect(creada).toMatchObject({
      nombre: 'Física I',
      periodo: '2026-1',
      profesor_id: 2,
      escala_maxima: 20,
      nota_aprobatoria: 12,
    });

    consola.assertSinErrores();
  });

  test('edita una materia y guarda los cambios', async ({ page }) => {
    const consola = observarConsola(page);
    const db = await prepararSesion(page, 'admin');
    await page.goto('/admin/materias');

    await page.getByRole('button', { name: 'Editar Cálculo Diferencial' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Editar materia' });
    await expect(dialogo).toBeVisible();
    await expect(dialogo.getByLabel('Código')).toHaveValue('MAT101');

    await dialogo.getByLabel('Nombre').fill('Cálculo Diferencial I');
    await dialogo.getByRole('button', { name: 'Guardar cambios' }).click();

    await expect(page.getByText('Materia actualizada.')).toBeVisible();
    await expect(dialogo).toBeHidden();

    const tabla = page.getByRole('region', { name: 'Materias del sistema' });
    await expect(tabla).toContainText('Cálculo Diferencial I');
    expect(db.materias.find((materia) => materia.id === 10).nombre).toBe(
      'Cálculo Diferencial I',
    );

    consola.assertSinErrores();
  });

  test('elimina una materia tras confirmar', async ({ page }) => {
    const consola = observarConsola(page);
    const db = await prepararSesion(page, 'admin');
    await page.goto('/admin/materias');

    await page.getByRole('button', { name: 'Eliminar Álgebra Lineal' }).click();
    const dialogo = page.getByRole('dialog', { name: '¿Eliminar Álgebra Lineal?' });
    await expect(dialogo).toBeVisible();

    await dialogo.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialogo).toBeHidden();
    expect(db.materias).toHaveLength(2);

    await page.getByRole('button', { name: 'Eliminar Álgebra Lineal' }).click();
    await expect(dialogo).toBeVisible();
    await dialogo.getByRole('button', { name: 'Eliminar materia' }).click();

    await expect(page.getByText('Materia eliminada.')).toBeVisible();
    await expect(dialogo).toBeHidden();
    const tabla = page.getByRole('region', { name: 'Materias del sistema' });
    await expect(tabla).not.toContainText('Álgebra Lineal');
    expect(db.materias).toHaveLength(1);

    consola.assertSinErrores();
  });

  test('muestra error de carga y permite reintentar', async ({ page }) => {
    const db = await prepararSesion(page, 'admin');
    db.opciones.fallos['GET /materias'] = {
      status: 500,
      code: 'ERROR_INTERNO',
      message: 'Fallo de prueba',
    };
    await page.goto('/admin/materias');

    await expect(
      page.getByRole('heading', { level: 2, name: 'No pudimos cargar las materias.' }),
    ).toBeVisible();

    delete db.opciones.fallos['GET /materias'];
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Hola, Carlos' })).toBeVisible();
  });
});

test.describe('Admin: programación de materia', () => {
  test('muestra la programación y guarda cambios en los temas', async ({ page }) => {
    const consola = observarConsola(page);
    const db = await prepararSesion(page, 'admin');
    await page.goto('/admin/materias/10/programacion');

    await expect(
      page.getByRole('heading', { level: 1, name: 'Programación de Cálculo Diferencial' }),
    ).toBeVisible();
    await expect(page.getByText('MAT101, periodo 2026-1')).toBeVisible();
    await expect(page.getByText('100 / 100', { exact: true })).toBeVisible();

    const panelCorte1 = page.getByRole('region', { name: /^Corte 1/ });
    await expect(panelCorte1).toBeVisible();
    await panelCorte1.getByLabel('Título del tema 1').fill('Límites laterales');

    const barra = page.getByRole('region', { name: 'Cambios sin guardar' });
    await expect(barra).toContainText('1 cambio sin guardar');
    await barra.getByRole('button', { name: 'Guardar programación' }).click();

    await expect(
      page.getByText('Programación guardada. Las ponderaciones suman 100%.'),
    ).toBeVisible();
    expect(db.programaciones[10].cortes[0].temas[0].titulo).toBe('Límites laterales');
    await expect(barra).toBeHidden();

    consola.assertSinErrores();
  });

  test('permite crear la programación inicial cuando la materia no tiene cortes', async ({
    page,
  }) => {
    const db = await prepararSesion(page, 'admin');
    db.programaciones[10] = { cortes: [] };
    await page.goto('/admin/materias/10/programacion');

    await expect(
      page.getByRole('heading', { level: 2, name: 'Esta materia aún no tiene programación' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Crear programación inicial' }).click();

    await expect(page.getByText('100 / 100', { exact: true })).toBeVisible();
    const barra = page.getByRole('region', { name: 'Cambios sin guardar' });
    await expect(barra).toContainText('1 cambio sin guardar');
    await barra.getByRole('button', { name: 'Guardar programación' }).click();
    await expect(
      page.getByText('Programación guardada. Las ponderaciones suman 100%.'),
    ).toBeVisible();
    expect(db.programaciones[10].cortes).toHaveLength(4);
  });

  test('avisa cuando la materia no existe', async ({ page }) => {
    await prepararSesion(page, 'admin');
    await page.goto('/admin/materias/999/programacion');

    await expect(
      page.getByRole('heading', {
        level: 2,
        name: 'No pudimos cargar la programación de esta materia.',
      }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Reintentar' })).toHaveCount(0);
  });
});
