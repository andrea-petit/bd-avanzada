# PLAYBOOK DE VERIFICACIÓN — Verify-Agent

> Cómo se verifica, con **Playwright** y evidencia reproducible, que un cambio de **Build-Agent**
> dejó el sistema correcto; y cómo se corrige cuando no lo está.
> Referencias: [`PLAYBOOK_DESARROLLO.md`](./PLAYBOOK_DESARROLLO.md),
> [`PLAYBOOK_FRONTEND.md`](./PLAYBOOK_FRONTEND.md), [`PLAYBOOK_TECNICO.md`](./PLAYBOOK_TECNICO.md).
> Regla de oro: **un cambio no está terminado hasta que la página se ve, se usa y responde como
> dice la especificación, sin errores de consola ni de red.**

---

## 1. Propósito y roles

| Rol | Responsabilidad |
|---|---|
| **Build-Agent** | Implementa el cambio, ejecuta los gates rápidos que pueda, entrega el **handoff** (§3) y corrige los hallazgos de producto que devuelva Verify-Agent. |
| **Verify-Agent** | Recibe el handoff, ejecuta el protocolo (§5), observa la UI real en Playwright, clasifica hallazgos (§9), corrige lo que sea del test/fixture y devuelve el reporte final (§12). |

Principios:

1. **Verificar es usar la página, no leer el diff.** El diff orienta, pero la verdad está en el
   navegador: roles, textos, foco, estados de carga/error/vacío, consola y red.
2. **Los tests no se debilitan para pasar.** Si un test falla, primero se decide si el bug es del
   producto o del test (§10). Nunca se elimina una aserción válida para obtener verde.
3. **Toda afirmación lleva evidencia.** Comando ejecutado, resultado, spec que lo cubre, captura o
   trace. "Se ve bien" no es evidencia.
4. **La suite E2E por defecto no toca la base de datos real.** Usa el backend mock en memoria
   (`e2e/helpers/mock-api.js`); el sistema real se prueba aparte con `verify:e2e:live`.

---

## 2. Disparadores: ¿cuándo se activa Verify-Agent?

Se activa ante un **cambio significativo**. Si el cambio no está en la lista, se puede omitir la
verificación E2E (basta con los tests que apliquen).

| Disparador | Ejemplos |
|---|---|
| Ruta, pantalla o layout | Nueva página, cambio de ruta, reordenar el `AppShell`, `PageHeader`, tabs |
| Componente de dominio o UI reutilizable | `Modal`, `ConfirmDialog`, `Tabla`, `Tabs`, `FileDropzone`, `SelectorTemas`, `ControlAsistencia`, `BarraGuardado` |
| Autenticación, sesión o permisos | Login, logout, `RequireAuth`, `AuthContext`, redirección por rol, expiración de token |
| Contrato con la API | Endpoint nuevo o cambiado, campos nuevos, códigos de error, cambios en `client/src/services/api.js` |
| Formularios y validaciones | Campos, mensajes de error, estado `guardando`, cambios sin guardar |
| Estados de página | Carga, vacío, error con "Reintentar", solo lectura, vencida/rechazada |
| Datos y cálculos visibles | Notas, promedios, riesgo, asistencia, contadores del menú |
| Estilos responsive o accesibilidad | Breakpoints, `navInferior`, `barraSuperior`, foco, etiquetas ARIA, contraste |
| Navegación | Cambios de URL, `useSearchParams`, redirecciones, enlaces profundos |
| Dependencias o configuración | Actualizar React Router, Vite, Playwright, variables de entorno del cliente |
| Corrección de un bug reportado | Siempre: se agrega o ajusta un test E2E que lo reproduzca antes del fix |

**No lo requieren** (salvo que toquen algo de la tabla): cambios solo de documentación, tests
unitarios sin cambio de producto, refactors internos sin efecto observable (aun así deben pasar
`npm test` y `npm run test:client`).

---

## 3. Handoff: Build-Agent → Verify-Agent

Build-Agent entrega este bloque (en el mensaje de cierre o en la descripción del PR). Sin handoff
completo, Verify-Agent lo devuelve.

```markdown
### Handoff Build-Agent → Verify-Agent

- **Objetivo del cambio:** <qué debía lograrse, en una frase>
- **Archivos tocados:** <rutas de producto, tests y configuración>
- **Rutas y roles afectados:** <p. ej. /profesor/materias/10 (profesor, admin)>
- **Cambios de contrato/API:** <endpoint, payload o código de error nuevo; "ninguno" si aplica>
- **Datos necesarios para probar:** <fixtures, estados, roles; si hay que ampliar el mock, indicarlo>
- **Criterios de aceptación observables:** <qué debe verse y poder hacerse en la página>
- **Riesgos / zonas no cubiertas:** <qué puede romperse y qué no se probó>
- **Gates ya ejecutados por Build-Agent:** <comando → resultado>
```

Reglas del handoff:

- Debe listar **criterios observables** (texto visible, rol ARIA, URL, estado), no detalles de
  implementación.
- Si el cambio agrega un estado o endpoint nuevo, Build-Agent indica si el mock de `e2e/helpers/`
  ya lo soporta o hay que extenderlo.
- Si el cambio es visual, indicar viewport(s) relevantes (móvil 390, tablet 768, escritorio 1280).

---

## 4. Herramientas y preparación

### 4.1 Stack de verificación

| Pieza | Ubicación | Para qué |
|---|---|---|
| Playwright Test `1.65.1` | `package.json` (devDependency raíz) | Runner E2E, reportes, traces |
| Configuración | `playwright.config.js` | Proyectos `chromium` y `live`, `webServer`, artefactos |
| Mock de API | `e2e/helpers/mock-api.js` | Backend en memoria con contrato real; sin PostgreSQL ni IA |
| Observadores | `e2e/helpers/observador.js` | `observarConsola(page)` y `observarRed(page)` |
| Specs | `e2e/*.spec.js` | Auth, profesor, estudiante, admin, responsive y live |
| Escenario manual de aceptación | `docs/E2E_ESCENARIO.md` | Recorrido de 10 pasos contra el sistema real |

### 4.2 Comandos

| Comando | Qué hace |
|---|---|
| `npm run verify:install` | Descarga Chromium para Playwright (una vez por máquina) |
| `npm run verify:e2e` | Suite E2E completa con mock (proyecto `chromium`) |
| `npm run verify:e2e:ui` | Igual, en modo UI para depurar |
| `npm run verify:e2e:live` | Humo contra backend + frontend reales (proyecto `live`) |
| `npm run verify` | `npm test` → `npm run test:client` → `npm run build` → `npm run verify:e2e` |
| `npx playwright test e2e/profesor.spec.js --project=chromium` | Un solo spec |
| `npx playwright test -g "texto del test"` | Un solo test por título |
| `npx playwright show-report` | Abre el último reporte HTML (`playwright-report/`) |

`playwright.config.js` levanta solo los servidores si no están corriendo:

- Backend: `npm run start -w server`, espera `http://localhost:3000/api/health`.
- Frontend: `npm run dev -w client`, espera `http://localhost:5173`.
- `reuseExistingServer: true` en local (reutiliza los que ya estén levantados); en CI siempre
  arranca limpio.
- Variables opcionales: `E2E_BASE_URL` y `E2E_API_URL` para apuntar a otra URL.
- Para el login real: `E2E_LIVE_USER` y `E2E_LIVE_PASSWORD` (sin ellas, ese test se omite).
- Artefactos: `trace: 'retain-on-failure'`, `screenshot: 'only-on-failure'`,
  `video: 'retain-on-failure'`; reporte `list` + `html` en `playwright-report/` (ignorados por
  `.gitignore` junto con `test-results/`, `blob-report/` y `playwright/.cache/`).

> **Equipos con poca CPU/RAM:** la config limita a 4 workers en local y 2 en CI. Si aun así hay
> timeouts de teardown (`browserContext.close: Test ended`) o fallos de red transitorios
> (`ERR_NETWORK_CHANGED`), ejecutar `npx playwright test --project=chromium --workers=1` y
> registrar el incidente como *flake ambiental* (§9), no como bug de producto.

### 4.3 Cómo funciona el mock

`instalarApiMock(page, db, opciones)` intercepta `**/api/**` con `page.route` y responde
`{ ok: true, data }` / `{ ok: false, error: { code, message, details } }` igual que el backend.
El estado vive en memoria (`crearDb()`), por lo que cada test parte de cero y es reproducible.

Fixtures base:

- Usuarios: `admin` (Carlos Ruiz, `1000000001`), `profesor` (Laura Gómez, `1000000002`),
  `profesorPendiente` (Jorge Salazar, `1000000004`), `estudiante` (Ana Torres, `2000000001`).
- Materias `10` (Cálculo Diferencial, `MAT101`) y `11` (Álgebra Lineal, `MAT102`), con
  programación de 4 cortes al 25 % y una evaluación por corte.
- Nómina de la materia 10: Ana (activa, promedio 8,5, asistencia 60 %) y Luis Pérez (pendiente).
- Tutorías 1–6 (sugerida, asignada, en progreso, completada, vencida, rechazada) y alertas 1–3.
- Tokens: `token-e2e-admin`, `token-e2e-profesor`, `token-e2e-estudiante`; contraseña demo
  `Demo1234!`.

Helpers de sesión:

- `prepararPagina(page)`: instala el mock sin sesión.
- `prepararSesion(page, rol, opciones)`: instala el mock y deja la sesión iniciada; devuelve la
  `db` para inspeccionar o modificar el estado.
- `iniciarSesion(page, rol, token)`: navega a `/login`, escribe `localStorage['tutoria.token']` y
  espera; **no** usa `addInitScript` (reinyectaba el token después de un logout).

Inyección de fallos y estados (modificando la `db` devuelta por `prepararSesion`):

```js
const db = await prepararSesion(page, 'profesor');
db.opciones.fallos['GET /materias'] = { status: 500, code: 'ERROR_INTERNO', message: 'Fallo de prueba' };
// ...
delete db.opciones.fallos['GET /materias'];
```

- `db.opciones.fallos['<MÉTODO> <ruta>']`: responde error en esa petición.
- `db.opciones.retraso`: retrasa las respuestas (para observar estados de carga).
- `db.opciones.errorSolicitud`: error al crear una solicitud de tutoría.
- `db.opciones.riesgoNotas`, `riesgoAsistencia`, `riesgoEvaluacion`: controlan el resultado de
  "Recalcular riesgo".
- Se puede vaciar o editar cualquier colección (`db.materias = []`, `db.tutorias = []`,
  `db.programaciones[10] = { cortes: [] }`) para forzar estados vacíos o iniciales.

---

## 5. Protocolo paso a paso

### Paso 0 — Recibir y validar el handoff

1. Leer el handoff (§3) y el `git diff` / `git status`.
2. Confirmar que el alcance es claro y que hay criterios observables. Si faltan, pedirlos antes de
   ejecutar.
3. Identificar qué specs existentes cubren las rutas afectadas (§13) y si hace falta uno nuevo.

### Paso 1 — Gates automáticos

Ejecutar en este orden y **detenerse si algo falla**:

```bash
npm test
npm run test:client
npm run build
```

- `npm test`: backend (`node --test`, sin BD real ni IA real).
- `npm run test:client`: Vitest + RTL + axe.
- `npm run build`: compila el cliente (detecta imports rotos, variables sin definir, etc.).

Si un gate falla por el cambio, es un hallazgo **Bloqueante** y vuelve a Build-Agent con la salida
exacta. No se continúa a Playwright hasta tener los tres en verde.

### Paso 2 — Suite E2E con mock

```bash
npm run verify:e2e
```

- Debe pasar el proyecto `chromium` completo.
- Si el cambio afecta una zona con spec existente, **ampliar ese spec** con el caso nuevo (no basta
  con que pase lo anterior).
- Si aparece un fallo, aplicar el bucle de corrección (§10) antes de seguir.

### Paso 3 — Verificación con Playwright sobre la UI

Además de correr la suite, Verify-Agent inspecciona la página como lo haría una persona:

1. **Camino feliz del rol afectado**: iniciar sesión (con `prepararSesion` o por `/login`), recorrer
   la pantalla y comprobar textos, roles, estados y URLs.
2. **Estados alternativos**: carga (con `retraso`), vacío, error + "Reintentar", solo lectura,
   permiso denegado/redirección por rol, sesión expirada.
3. **Interacción real**: teclado (Enter/Escape en diálogos, foco), `popover` del menú de cuenta,
   confirmaciones, cambios sin guardar.
4. **Consola y red**: `observarConsola(page).assertSinErrores()` y
   `observarRed(page).assertSinFallos()` en los caminos felices.
5. **Responsive**: 390×844 (móvil), 768×1024 (tablet) y 1280×800 (escritorio) cuando cambien
   layout, navegación o estilos. Sin desborde horizontal (`scrollWidth <= innerWidth + 1`).
6. **Accesibilidad básica**: cada campo con etiqueta accesible, botones con nombre, diálogos con
   título, foco visible al navegar.

Si el cambio es visual y no hay test que lo cubra, agregar el test y, cuando aporte, una captura
en la evidencia.

### Paso 4 — Humo contra el sistema real (recomendado antes de cerrar)

```bash
npm run verify:e2e:live
```

- Comprueba `GET /api/health`, `401` sin token en `/api/materias`, render de `/login`, `/activar`,
  redirección de ruta protegida y 404.
- Si existen credenciales de prueba reales, exportar `E2E_LIVE_USER` y `E2E_LIVE_PASSWORD` (en la
  terminal, nunca en el repo) y ejecutar de nuevo para probar el login real.
- El escenario manual de 10 pasos de `docs/E2E_ESCENARIO.md` se usa cuando el cambio toca flujos
  que dependen de BD/IA reales (notas, riesgo, tutorías con IA, cron).

### Paso 5 — Cerrar con evidencia y reporte

- Reunir la evidencia (§8) y redactar el reporte final (§12).
- Si hubo correcciones, volver a ejecutar los gates afectados y la suite completa antes del
  veredicto.
- Devolver el reporte a Build-Agent / al usuario.

---

## 6. Gates

| Gate | Comando | Criterio de aprobación | Si falla |
|---|---|---|---|
| Tests backend | `npm test` | Todos los tests en verde | Bloqueante → Build-Agent |
| Tests cliente | `npm run test:client` | Vitest + RTL + axe en verde | Bloqueante → Build-Agent |
| Build | `npm run build` | Compila sin errores | Bloqueante → Build-Agent |
| E2E con mock | `npm run verify:e2e` | Proyecto `chromium` completo en verde | Analizar (§10); bug de producto → Build-Agent |
| E2E responsive | incluido en `verify:e2e` (`e2e/responsive.spec.js`) | Móvil/tablet/escritorio sin desborde y con navegación correcta | Bloqueante si el cambio toca UI |
| Humo real | `npm run verify:e2e:live` | 6 tests en verde (login real opcional omitido) | Bloqueante si el cambio toca API/config/deploy |
| Observación manual | §5 Paso 3 | Sin errores de consola/red; estados y textos correctos | Hallazgo clasificado (§9) |

Un gate **Bloqueante** impide dar el cambio por verificado. Un hallazgo **Mayor** debe corregirse o
quedar documentado con aprobación explícita; **Menor** y **Observación** se registran en el reporte.

---

## 7. Verificación Playwright en detalle

### 7.1 Estructura de un spec

```js
import { test, expect } from '@playwright/test';
import { prepararSesion } from './helpers/mock-api.js';
import { observarConsola, observarRed } from './helpers/observador.js';

test.describe('Profesor: notas', () => {
  test('guarda una nota y muestra el toast', async ({ page }) => {
    const consola = observarConsola(page);
    const db = await prepararSesion(page, 'profesor');
    await page.goto('/profesor/materias/10?tab=notas');

    // ... interacción con selectores accesibles ...
    await expect(page.getByText('Guardamos 1 nota.')).toBeVisible();
    expect(db.calificaciones['10:1011:501:1014']).toBe(14);

    consola.assertSinErrores();
  });
});
```

Reglas:

- Un test = un comportamiento observable. Nombre en español, en términos de la página.
- Empezar con `prepararSesion` (o `prepararPagina` si no hay sesión) **antes** de `page.goto`.
- Cerrar los caminos felices con `observarConsola(page).assertSinErrores()`; usar
  `observarRed(page).assertSinFallos()` cuando el test no provoque errores HTTP a propósito.
- Verificar el estado del mock (`db`) solo para confirmar que la petición salió con los datos
  correctos; lo principal es lo que se ve en pantalla.
- No usar `waitForTimeout`; Playwright espera automáticamente por `expect` y `locator`.

### 7.2 Selectores: usar la accesibilidad, no las clases CSS

Preferir en este orden: `getByRole(..., { name })` → `getByLabel` → `getByText` →
`getByPlaceholder` → `locator` estructural solo como último recurso. **Nunca** selectores de clases
CSS modules (`.barraSuperior`, `_algo_hash`) porque cambian con el build.

Trampas ya encontradas en este proyecto (dejar comentario o `exact` cuando aplique):

| Situación | Solución |
|---|---|
| `getByLabel('Contraseña')` también matchea el botón "Mostrar contraseña" | `getByLabel('Contraseña', { exact: true })` |
| Etiquetas repetidas entre pestaña/diálogo oculto (`Corte`, `Materia`, `Rol`, `Estado`) | `{ exact: true }` y/o `.first()` dentro del ámbito correcto |
| Radios y checkboxes visualmente ocultos (`solo-lectores`) | Clicar el texto visible de la etiqueta (`fila.getByText('Ausente', { exact: true }).click()`) |
| Varias `<header>` en la página (barra superior + tarjetas) | `page.getByRole('banner')` para la barra superior |
| Enlace "Mis materias" oculto en escritorio (`display: none` ≥1024px) | No usarlo como aserción en desktop; en móvil sí está visible |
| `getByText('Regla de la cadena')` colisiona con el resumen del informe | `{ exact: true }` |
| `getByRole('navigation', { name: 'Navegación principal' })` | En móvil solo matchea la barra inferior visible; en escritorio, la lateral |
| Diálogos nativos (`<dialog>`) y `popover` | `getByRole('dialog', { name })` y botones por nombre; Playwright los maneja sin trucos |

### 7.3 Qué debe cubrir un cambio de UI

- [ ] **Camino feliz** del rol dueño de la pantalla.
- [ ] **Otro rol** no puede ver/hacer la acción (redirección o control ausente).
- [ ] **Carga**: estado `aria-busy`/skeleton visible con `opciones.retraso`.
- [ ] **Vacío**: colección vacía → `EmptyState` con su acción.
- [ ] **Error**: `fallos['GET /...']` → `ErrorState` + botón "Reintentar" que recupera.
- [ ] **Validaciones**: campos vacíos/ inválidos → mensajes exactos, sin petición.
- [ ] **Error del servidor**: código de negocio → alerta/toast con mensaje traducido.
- [ ] **Éxito**: toast, cierre de diálogo, URL y estado actualizado en pantalla y en el mock.
- [ ] **Solo lectura / estados terminales**: sin botones de escritura.
- [ ] **Consola y red** limpias en caminos felices.
- [ ] **Responsive** si cambió layout (móvil/tablet/escritorio, sin desborde).

### 7.4 Cobertura actual de la suite

| Spec | Qué cubre |
|---|---|
| `e2e/auth.spec.js` | Sesión expirada, validaciones de login, credenciales inválidas, login por rol, logout, redirección por rol, `/login` y `/` con sesión, activación de cuenta y 404 |
| `e2e/profesor.spec.js` | Panel y métricas, resumen, recalcular riesgo, editar materia, inscribir estudiante, programación, notas (corte, guardar, importar Excel), asistencia (alerta manual), tutorías (filtros, crear, aprobar/rechazar, material, informe), alertas |
| `e2e/estudiante.spec.js` | Panel y materias, detalle por corte, mis tutorías por estado, solicitar tutoría (validaciones, creación, error de solicitud), chat (enviar, finalizar, solo lectura, vencida, rechazada, error) |
| `e2e/admin.spec.js` | Usuarios (listar/filtrar, crear, duplicado, editar, error), materias (panel, crear, editar, eliminar, error), programación (guardar, crear inicial, materia inexistente) |
| `e2e/responsive.spec.js` | Móvil 390, tablet 768 y escritorio 1280: navegación inferior/lateral, menú de cuenta, contadores, sin desborde horizontal ni errores de red/consola |
| `e2e/live.spec.js` | Humo real: health, 401 sin token, pantallas públicas, redirección y 404; login real solo con `E2E_LIVE_USER`/`E2E_LIVE_PASSWORD` |

---

## 8. Evidencia

Para cada verificación se conserva:

1. **Comandos y resultado**: salida resumida de `npm test`, `npm run test:client`,
   `npm run build`, `npm run verify:e2e` (y `verify:e2e:live` si aplica) con número de tests
   pasados/omitidos y duración.
2. **Reporte HTML**: `playwright-report/index.html` (generado por cada corrida; no se commitea).
3. **Fallo**: en `test-results/<test>/` quedan `test-failed-1.png`, `trace.zip` y
   `error-context.md`. El trace se abre con `npx playwright show-trace <ruta>`.
4. **Evidencia del bug reproducido**: test que falla antes del fix y pasa después (o referencia al
   test que ahora lo cubre).
5. **Datos usados**: rol, ruta, viewport y estado del mock (fixtures por defecto o modificados).
6. **Incidentes ambientales**: si un fallo es por red/recursos, se registra con el mensaje exacto y
   la reintento que lo confirmó.

No se commitean artefactos (`playwright-report/`, `test-results/`, `blob-report/`,
`playwright/.cache/`); sí se commitean los specs y sus fixtures.

---

## 9. Clasificación de hallazgos

### Por severidad

| Severidad | Definición | Acción |
|---|---|---|
| **Bloqueante** | Impide completar un flujo principal, rompe un gate (test/build) o muestra datos/permisos incorrectos | Build-Agent corrige antes de cerrar |
| **Mayor** | Funcionalidad incorrecta en un caso secundario, estado de error/vacío roto, error de consola en camino feliz, problema de accesibilidad serio | Corregir en el mismo ciclo; si no, documentar y aprobar |
| **Menor** | Texto, estilo o comportamiento menor que no impide la tarea | Registrar en el reporte; corregir si es rápido |
| **Observación** | Mejora sugerida o deuda técnica fuera del alcance del cambio | Registrar como seguimiento |

### Por origen

| Origen | Ejemplo real en este repo | Quién corrige |
|---|---|---|
| **Bug de producto** | `RequireAuth` usado como ruta de layout dentro de `AppShell` renderizaba `<Outlet />` sin `useOutletContext()`: las páginas hijas perdían `contadores` y `refrescarContadores`, los stats del panel quedaban en 0 y el badge de pendientes no aparecía. Detectado por los E2E de profesor/estudiante. | Build-Agent (`client/src/routes/RequireAuth.jsx` → `<Outlet context={contexto} />`) |
| **Bug del test o fixture** | `getByLabel('Contraseña')` matcheaba el botón "Mostrar contraseña"; el mock devolvía tutorías `sugerida` al estudiante; `getByText('Regla de la cadena')` colisionaba con el resumen del informe. | Verify-Agent (selectores/fixtures) |
| **Flake ambiental** | `Failed to load resource: net::ERR_NETWORK_CHANGED` en assets de Vite; `Tearing down "context" exceeded the test timeout` con demasiados workers compitiendo por CPU. | No es bug; reintentar con `--workers=1`/`2` y registrar |

Un hallazgo se documenta con: severidad, origen, ruta/rol, pasos para reproducir, esperado vs
obtenido, evidencia (captura/trace/salida) y archivo/línea si se conoce.

---

## 10. Bucle de corrección

```
Fallo / hallazgo
   │
   ├─ ¿Es bug del test/fixture?  ──sí──▶ Verify-Agent corrige el test/fixture
   │                                      (sin debilitar la aserción) y re-ejecuta el spec
   │
   ├─ ¿Es flake ambiental?       ──sí──▶ Reintentar con --workers=1/2, registrar evidencia
   │
   └─ ¿Es bug de producto?       ──sí──▶ Reportar a Build-Agent con evidencia reproducible
                                          (test rojo o pasos) → Build-Agent corrige
                                          → Verify-Agent re-ejecuta gates + suite completa
```

Reglas:

1. **Primero reproducir, después tocar.** Antes de corregir, confirmar el fallo de forma aislada
   (`npx playwright test e2e/<spec>.js --project=chromium -g "<título>"`) y revisar
   `error-context.md`/trace.
2. **Verify-Agent puede corregir tests, fixtures y selectores**; **no** código de producto salvo
   instrucción explícita. Los bugs de producto vuelven a Build-Agent con el test que los reproduce.
3. **No debilitar**: no se cambia un `expect` por un `waitForTimeout`, no se comenta una aserción,
   no se ignora un `console.error` nuevo. Si un texto cambió a propósito, se actualiza el test y se
   cita el cambio en el reporte.
4. **Un bug corregido deja test de regresión.** Si el spec no cubría el caso, se agrega.
5. **Cierre del ciclo**: tras cualquier corrección se re-ejecutan los gates afectados y, antes del
   veredicto, la suite completa (`npm run verify:e2e`) y `npm run test:client` si se tocó producto.
6. **Escalar**: si tras 3 iteraciones un hallazgo Bloqueante sigue abierto, se devuelve el cambio
   como **RECHAZADO** con el detalle, en lugar de seguir iterando sin avance.

---

## 11. Criterios de salida

El cambio se considera verificado cuando **todos** se cumplen:

- [ ] Handoff recibido y criterios de aceptación contrastados contra la página.
- [ ] `npm test` en verde.
- [ ] `npm run test:client` en verde.
- [ ] `npm run build` en verde.
- [ ] `npm run verify:e2e` en verde (proyecto `chromium` completo, sin tests fallidos).
- [ ] `npm run verify:e2e:live` en verde si el cambio toca API, configuración o despliegue
  (login real omitido es aceptable sin credenciales).
- [ ] Casos nuevos o modificados cubiertos por al menos un test E2E.
- [ ] Caminos felices sin errores de consola ni de red; responsive verificado si cambió la UI.
- [ ] Sin hallazgos Bloqueantes abiertos; los Mayores corregidos o documentados con aprobación.
- [ ] Evidencia adjunta y reporte final emitido (§12).
- [ ] Sin artefactos de Playwright ni secretos en `git status`.

---

## 12. Formato del reporte final

```markdown
## Reporte de verificación — <cambio / PR / fecha>

**Veredicto:** APROBADO | APROBADO CON OBSERVACIONES | RECHAZADO

### 1. Alcance verificado
- Handoff: <resumen>
- Rutas / roles: <...>
- Specs ejecutados: <...>

### 2. Gates
| Gate | Comando | Resultado |
|---|---|---|
| Backend | `npm test` | ✅ 181/181 |
| Cliente | `npm run test:client` | ✅ ... |
| Build | `npm run build` | ✅ |
| E2E mock | `npm run verify:e2e` | ✅ 75/75 (chromium) |
| Humo real | `npm run verify:e2e:live` | ✅ 6/6 + 1 omitido |

### 3. Hallazgos
| # | Severidad | Origen | Descripción | Evidencia | Estado |
|---|---|---|---|---|---|
| 1 | Mayor | Producto | ... | `e2e/...` / captura | Corregido |

### 4. Correcciones aplicadas
- <archivo>: <qué se cambió y por qué> (Build-Agent / Verify-Agent)

### 5. Evidencia
- Reporte: `playwright-report/index.html`
- Traces/capturas: `test-results/<test>/...`
- Notas de flake ambiental: <si aplica>

### 6. Riesgos y seguimiento
- <zonas no cubiertas, observaciones, tareas pendientes>

### 7. Criterios de salida
- [x] Gates en verde
- [x] Cobertura nueva
- [x] Sin bloqueantes
```

Criterio de veredicto:

- **APROBADO**: todos los gates en verde, sin hallazgos abiertos relevantes.
- **APROBADO CON OBSERVACIONES**: gates en verde; quedan Menores u Observaciones documentadas.
- **RECHAZADO**: algún gate falla, hay un Bloqueante abierto o el handoff/criterios no permiten
  verificar.

---

## 13. Anexo: comandos rápidos y mapa de specs

```bash
# Preparación (una vez)
npm run verify:install

# Verificación completa
npm run verify

# Solo E2E (mock)
npm run verify:e2e

# Un spec o un test
npx playwright test e2e/estudiante.spec.js --project=chromium
npx playwright test --project=chromium -g "finaliza una tutoría en progreso"

# Depurar
npm run verify:e2e:ui
npx playwright test --project=chromium --workers=1
npx playwright show-report
npx playwright show-trace test-results/<carpeta>/trace.zip

# Humo real
npm run verify:e2e:live
$env:E2E_LIVE_USER = "correo@ejemplo"; $env:E2E_LIVE_PASSWORD = "..."; npm run verify:e2e:live
```

| Si el cambio toca... | Ejecutar / ampliar |
|---|---|
| Login, activación, permisos, redirecciones | `e2e/auth.spec.js` |
| Pantallas o flujos del profesor | `e2e/profesor.spec.js` |
| Pantallas o flujos del estudiante | `e2e/estudiante.spec.js` |
| Pantallas o flujos del admin | `e2e/admin.spec.js` |
| Layout, navegación, estilos, breakpoints | `e2e/responsive.spec.js` |
| API, health, configuración, deploy | `e2e/live.spec.js` + `docs/E2E_ESCENARIO.md` |
| Endpoint o contrato nuevo | Extender `e2e/helpers/mock-api.js` y el spec del rol |
