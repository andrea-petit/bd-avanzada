# PLAYBOOK FRONTEND — Sistema de Tutorías Académicas con IA

> Guía de construcción del cliente web (SPA). Deriva de [`PLAYBOOK_TECNICO.md`](./PLAYBOOK_TECNICO.md) (decisiones, API y reglas de negocio) y de [`PLAYBOOK_DESARROLLO.md`](./PLAYBOOK_DESARROLLO.md) (Fase 6).
> Fuente de verdad de los contratos: el backend real en `server/`. Si el README o el playbook técnico difieren del código, manda el código y se corrige el documento.
> Estado: **especificación** — la carpeta `client/` todavía no existe.

---

## 0. Ficha del proyecto

| Campo | Valor |
|---|---|
| Nombre | Sistema de Tutorías Académicas con IA — cliente web |
| Tipo | Proyecto académico — Base de Datos Avanzada (8.º semestre) |
| Producto | SPA para admin, profesor y estudiante que consume la API `/api` |
| Stack | React 19 + Vite 8 + React Router 7 (JavaScript ESM + JSX) |
| Datos | `fetch` nativo envuelto en `client/src/services/api.js`; sin librería de estado global |
| Estilos | CSS moderno con tokens + CSS Modules; sin framework de utilidades |
| Tipografía | Instrument Serif (display) + Instrument Sans (interfaz), autoalojadas con Fontsource |
| Iconos | `lucide-react` (solo los iconos usados) |
| Movimiento | CSS3 puro; JS solo como orquestador (§6) |
| Pruebas | Vitest + Testing Library + axe-core |
| Backend | Express + PostgreSQL/Supabase, mismo repo y mismo despliegue |
| Despliegue | Vercel: build estático en `client/dist` + `/api` como función serverless |
| Node | `>= 22.12` (probado en 26.14; Vite 8 y Vitest 5 lo exigen) |
| Fecha | 2026-12-21 |

### Actores y superficies

| Rol | Superficie | Necesidad principal |
|---|---|---|
| Admin | `/admin/usuarios`, `/admin/materias` | Crear profesores y materias; asignar docentes; mantener umbrales |
| Profesor | `/profesor/...` | Configurar programación, inscribir estudiantes, cargar notas y asistencia, revisar sugerencias, aprobar tutorías, leer alertas e informes |
| Estudiante | `/estudiante/...` | Activar su cuenta, ver sus notas por corte, conversar con la tutora IA, cerrar la tutoría y leer su informe; solicitar tutorías |

### Credenciales demo (solo para pruebas manuales; nunca se muestran en la UI)

| Rol | Identificador | Contraseña |
|---|---|---|
| Profesor | `2000000001` o `profesor.demo@example.com` | `Demo1234!` |
| Estudiante | `3000000001` (`ana.demo@example.com`), `3000000002` (`bruno.demo@example.com`), `3000000003` (`carla.demo@example.com`) | `Demo1234!` |
| Materia demo | `DEMO101` — Cálculo I (Demo), periodo `2026-1` | — |

---

## 1. Objetivo y flujo por rol

El frontend convierte datos académicos en decisiones: **qué revisar, a quién acompañar y qué hacer ahora**. Cada pantalla tiene una sola decisión principal, legible en menos de tres segundos, y un camino claro cuando no hay datos.

```
[Profesor] Mis materias → Materia
   ├─ Programación  4 cortes · temas · evaluaciones · ponderaciones (suman 100)
   ├─ Estudiantes   nómina con estado activo/pendiente · inscribir por cédula
   ├─ Notas         matriz por corte · guardar · plantilla/importar Excel
   └─ Asistencia    lista por fecha · presente/ausente/justificado · plantilla/importar
[Profesor] Tutorías → sugeridas → aprobar (temas + material) o rechazar → asignada (7 días)
[Profesor] Alertas → sin leer / leídas → marcar leída
[Profesor] Tutoría → conversación (lectura) → informe → marcar leído

[Estudiante] Activar cuenta → Login → Mis materias (notas por corte)
   → Mis tutorías → Chat con la tutora IA → Finalizar → Informe
   → Solicitar tutoría (materia → temas → motivo) → Chat

[Admin] Usuarios (profesores y admins) → Materias (crear, asignar docente, eliminar)
```

### 1.1 Mapa de navegación

| Rol | Ruta | Pantalla | Endpoints que usa |
|---|---|---|---|
| Público | `/login` | Iniciar sesión | `POST /auth/login` |
| Público | `/activar` | Activar cuenta | `POST /auth/activar` |
| — | `/` | Redirige según sesión y rol | — |
| Profesor | `/profesor/materias` | Mis materias | `GET /materias`, `GET /tutorias?estado=sugerida`, `GET /alertas?leida=false` |
| Profesor | `/profesor/materias/:id?tab=resumen` | Materia · Resumen | `GET /materias/:id`, `PATCH /materias/:id`, `POST /materias/:id/evaluar-riesgo`, `GET /tutorias?materia_id=`, `GET /materias/:id/estudiantes` |
| Profesor | `...?tab=programacion` | Materia · Programación | `GET/PUT /materias/:id/programacion`, `GET .../plantillas/programacion`, `POST .../importar/programacion` |
| Profesor | `...?tab=estudiantes` | Materia · Estudiantes | `GET /materias/:id/estudiantes`, `POST /materias/:id/inscripciones` |
| Profesor | `...?tab=notas` | Materia · Notas | `GET/PUT /materias/:id/cortes/:corteId/notas`, `GET .../plantilla-notas`, `POST .../importar/notas` |
| Profesor | `...?tab=asistencia` | Materia · Asistencia | `GET/PUT /materias/:id/asistencias`, `GET .../plantilla-asistencia`, `POST .../importar/asistencia` |
| Profesor | `/profesor/tutorias` | Bandeja de tutorías | `GET /tutorias?estado=&materia_id=`, `POST /tutorias` |
| Profesor | `/profesor/tutorias/:id` | Detalle de tutoría | `GET /tutorias/:id`, `PATCH /:id/aprobar`, `PATCH /:id/rechazar`, `POST /:id/material`, `POST /:id/cerrar`, `PATCH /:id/reporte/leido` |
| Profesor | `/profesor/alertas` | Alertas | `GET /alertas?leida=`, `PATCH /alertas/:id/leida` |
| Estudiante | `/estudiante/materias` | Mis materias | `GET /materias`, `GET /estudiante/materias/:id/notas` (una por materia), `GET /tutorias` |
| Estudiante | `/estudiante/materias/:id` | Detalle de notas | `GET /estudiante/materias/:id/notas` |
| Estudiante | `/estudiante/tutorias` | Mis tutorías | `GET /tutorias` |
| Estudiante | `/estudiante/tutorias/:id` | Chat / informe | `GET /tutorias/:id`, `POST /:id/mensajes`, `POST /:id/cerrar` |
| Estudiante | `/estudiante/solicitar` | Solicitar tutoría | `GET /materias`, `GET /materias/:id/programacion`, `POST /tutorias/solicitud` |
| Admin | `/admin/usuarios` | Usuarios | `GET/POST/PATCH /usuarios` |
| Admin | `/admin/materias` | Materias | `GET/POST/PATCH/DELETE /materias`, `GET /usuarios?rol=profesor` |
| Admin | `/admin/materias/:id/programacion` | Programación (reutiliza el editor) | `GET/PUT /materias/:id/programacion`, plantilla e importación |
| Cualquiera | `*` | Página no encontrada | — |

Las pestañas, filtros y selecciones que importan se guardan en la URL (`?tab=`, `?estado=`, `?corte=`, `?fecha=`, `?materia=`): sobreviven a recargas, al botón Atrás y se pueden compartir.

---

## 2. Decisiones técnicas

| Tema | Decisión | Motivo |
|---|---|---|
| UI | `react` y `react-dom` 19.3 | `ref` como prop, mejor hidratación y `useId`; sin dependencias extra |
| Build | `vite` 8.4 + `@vitejs/plugin-react` 6.3 | Arranque instantáneo, proxy `/api` y CSS Modules de fábrica |
| Enrutado | `react-router` 7.18 en modo declarativo (`BrowserRouter` + `Routes`) | Estable, documentado y compatible con Node 20.19+; no usamos loaders de datos porque los datos viven en hooks por pantalla. React Router 8 exige Node ≥ 22.22 y queda como decisión abierta (§18) |
| Lenguaje | JavaScript ESM + JSX, sin TypeScript | Coherente con el backend; TS queda como decisión abierta |
| HTTP | `fetch` nativo dentro de `services/api.js`; **no** `axios` | Ya trae `FormData`, `Blob`, `AbortController`; el wrapper propio es ~120 líneas y elimina una dependencia |
| Estilos | CSS con custom properties + **CSS Modules** por componente; **no** Tailwind | Control total de tokens, animaciones y especificidad; el diseño es específico y no un kit de utilidades |
| Fuentes | Instrument Serif + Instrument Sans Variable vía `@fontsource` | Autoalojadas (sin peticiones a Google Fonts), con `font-display: swap`; la pareja serif/sans da carácter sin recurrir a la fuente por defecto |
| Iconos | `lucide-react` | Trazo uniforme de 1.75 px, tree-shaking por icono |
| Estado | `AuthContext` + `ToastContext`; datos del servidor en hooks locales (`useResource`, `useMutation`) | Sin Redux, Zustand ni React Query: el servidor es la fuente de verdad y cada pantalla recarga lo suyo tras mutar |
| Formularios | Inputs controlados + validación propia espejo de los esquemas zod | Sin Formik ni React Hook Form; las reglas viven en `validaciones.js` |
| Animación | CSS3 puro: transiciones, `@keyframes`, `@starting-style`, `transition-behavior: allow-discrete`, `<dialog>` y `popover` nativos | Sin `framer-motion`, GSAP ni `animate.css`; JS solo orquesta estados y foco (§6) |
| Fechas y números | `Intl.DateTimeFormat` / `Intl.NumberFormat` nativos | Sin `dayjs` ni `date-fns`; las fechas `YYYY-MM-DD` de asistencia se formatean sin pasar por zona horaria |
| Pruebas | Vitest 5 + Testing Library + `user-event` + `jest-dom` + axe-core sobre jsdom | Mismo runner que Vite, rápido y sin navegador en CI |
| Lint | ESLint con configuración plana y plugins de React del template de Vite | Detectar hooks mal usados y refresh inconsistente |
| Despliegue | Vercel, mismo proyecto que la API | `buildCommand` compila `client/`; `rewrites` enrutan `/api/*` y el fallback SPA (§15) |

### 2.1 Versiones de referencia (verificadas con `npm view` el 2026-12-21)

| Paquete | Versión | Uso |
|---|---|---|
| `react` / `react-dom` | 19.3.1 | UI |
| `react-router` | 7.18.8 | Enrutado (importar todo desde `react-router`) |
| `vite` | 8.4.5 | Build y dev server |
| `@vitejs/plugin-react` | 6.3.1 | JSX y Fast Refresh |
| `lucide-react` | 1.94.0 | Iconos |
| `@fontsource/instrument-serif` | 5.3.1 | Display (400 normal e itálica) |
| `@fontsource-variable/instrument-sans` | 5.3.1 | Interfaz (variable 400–700) |
| `vitest` | 5.1.2 | Pruebas |
| `@testing-library/react` | 16.3.3 | Render y consultas |
| `@testing-library/jest-dom` | 8.0.0 | Matchers de DOM |
| `@testing-library/user-event` | 14.6.15 | Interacción realista |
| `jsdom` | 31.3.0 | Entorno DOM |
| `axe-core` | 4.14.1 | Auditoría de accesibilidad en pruebas |

> ESLint y sus plugins se instalan en la versión estable que acepte el template de Vite al momento de crear `client/`; no se fija versión aquí para no arrastrar una combinación incompatible.

---

## 3. Arquitectura de la SPA

```
┌──────────────────────────────────────────────────────────────────────┐
│ pages/            Orquestan: params, URL, hooks de datos, composición │
│   ├─ usan components/dominio, components/ui, hooks, context           │
│   └─ NO contienen fetch ni lógica de red                              │
├──────────────────────────────────────────────────────────────────────┤
│ components/dominio   Conocen las formas de la API (tutoria, alerta,   │
│   materia, matriz). Reciben datos y callbacks por props. Sin fetch.   │
│ components/ui        Primitivos sin dominio: Button, Modal, Tabs…     │
│ components/layout    AppShell, BarraLateral, BarraInferior, PageHeader│
├──────────────────────────────────────────────────────────────────────┤
│ hooks/            useResource, useMutation, useUnsavedChanges…        │
│ context/          AuthContext (sesión), ToastContext (notificaciones) │
├──────────────────────────────────────────────────────────────────────┤
│ services/api.js   ÚNICO lugar con fetch, token, { ok, data, error },  │
│                   401, descargas blob y FormData                      │
│ services/codigosError.js · services/formato.js · services/validaciones│
└──────────────────────────────────────────────────────────────────────┘
```

**Reglas de dependencia (se verifican en revisión de PR):**

1. `components/**` no importa `services/api.js` ni `context/*`. Todo entra por props o por hooks que la página conecta.
2. `pages/**` no llama `fetch` ni `localStorage` directamente; usa `api`, `useAuth` o `useToast`.
3. Solo `services/api.js` conoce la URL base, el token y el formato `{ ok, data, error }`.
4. Un componente de `components/ui` nunca menciona `tutoria`, `materia` ni `corte`.
5. `context/` solo guarda sesión y notificaciones; los datos del servidor no se duplican en contextos.

### 3.1 Estructura de carpetas

```
client/
├─ index.html
├─ package.json
├─ vite.config.js
├─ eslint.config.js
└─ src/
   ├─ main.jsx                     # fuentes, estilos globales y montaje
   ├─ App.jsx                      # BrowserRouter + ToastProvider + AuthProvider
   ├─ routes/
   │  ├─ AppRoutes.jsx             # tabla de rutas por rol
   │  ├─ RequireAuth.jsx           # guardia de sesión y de rol
   │  ├─ SoloPublico.jsx           # /login y /activar si ya hay sesión
   │  └─ inicioPorRol.js           # { admin, profesor, estudiante } → ruta inicial
   ├─ context/
   │  ├─ AuthContext.jsx
   │  └─ ToastContext.jsx
   ├─ hooks/
   │  ├─ useResource.js            # carga con AbortController y recarga
   │  ├─ useMutation.js            # mutación con estado y error
   │  ├─ useUnsavedChanges.js      # beforeunload si hay cambios sin guardar
   │  └─ useDocumentTitle.js       # título de pestaña por pantalla
   ├─ services/
   │  ├─ api.js                    # wrapper fetch + endpoints
   │  ├─ codigosError.js           # error.code → copy en español
   │  ├─ formato.js                # notas, fechas, tamaños, plazos
   │  └─ validaciones.js           # espejo de reglas zod del backend
   ├─ pages/
   │  ├─ auth/         Login.jsx · ActivarCuenta.jsx
   │  ├─ profesor/     MisMaterias.jsx · Materia.jsx · BandejaTutorias.jsx
   │  │                DetalleTutoria.jsx · Alertas.jsx
   │  ├─ estudiante/   MisMaterias.jsx · DetalleMateria.jsx · MisTutorias.jsx
   │  │                ChatTutoria.jsx · SolicitarTutoria.jsx
   │  ├─ admin/        Usuarios.jsx · Materias.jsx · ProgramacionMateria.jsx
   │  └─ NoEncontrada.jsx
   ├─ components/
   │  ├─ layout/       AppShell.jsx · BarraLateral.jsx · BarraInferior.jsx
   │  │                PageHeader.jsx · MenuCuenta.jsx
   │  ├─ ui/           Button · IconButton · Input · Textarea · Select · Checkbox
   │  │                Badge · Alert · Sheet · Tabs · Modal · ConfirmDialog
   │  │                Toast (en context) · Skeleton · Spinner · EmptyState
   │  │                ErrorState · ProgressBar · Tabla · FileDropzone
   │  │                BarraGuardado · SelectorTemas
   │  ├─ dominio/      TarjetaMateria · TarjetaTutoria · TarjetaReporte
   │  │                ItemAlerta · CeldaNota · ControlAsistencia
   │  │                BurbujaChat · CampoMensaje · PlazoTexto
   │  │                HojaNotas · EditorProgramacion · etiquetas.js
   │  └─ auth/         AuthLayout.jsx
   ├─ styles/
   │  ├─ tokens.css                # custom properties (color, tipo, espacio, movimiento)
   │  ├─ base.css                  # reset, elementos base, foco, reduced motion
   │  └─ layout.css                # .pila, .fila, .rejilla, .contenedor
   └─ test/
      ├─ setup.js
      └─ render.jsx                # render con providers y MemoryRouter
```

### 3.2 Estado: servidor vs cliente

| Estado | Dónde vive | Ejemplo |
|---|---|---|
| Sesión (token + usuario) | `AuthContext` + `localStorage` (`tutoria.token`) | login, `GET /auth/me`, logout, 401 |
| Notificaciones | `ToastContext` | "Guardamos 6 notas." |
| Datos de pantalla | `useResource` en la página | matriz de notas, bandeja de tutorías, alertas |
| Mutaciones | `useMutation` en la página | guardar notas, aprobar tutoría, enviar mensaje |
| Borradores de edición | `useState` local de la página | programación, celdas de notas sin guardar, asistencia del día |
| Pestaña, filtros, selección | URL con `useSearchParams` | `?tab=notas`, `?estado=sugerida`, `?corte=3`, `?fecha=2026-12-21` |
| Contadores de navegación | `AppShell` (`useResource`) y `Outlet context` | tutorías por revisar, alertas sin leer |

**Regla de oro:** el servidor es la fuente de verdad. Toda mutación exitosa reemplaza el dato con la respuesta del servidor o dispara `recargar()`. No se “adivina” el nuevo estado de una tutoría ni se recalcula una nota en el cliente.

### 3.3 Configuración del proyecto

`client/vite.config.js`

```js
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:3000', changeOrigin: true },
    },
  },
  build: { outDir: 'dist', sourcemap: false },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.js'],
    css: true,
  },
});
```

`client/package.json` (resumen)

```json
{
  "name": "client",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview",
    "test": "vitest run",
    "test:watch": "vitest",
    "lint": "eslint ."
  },
  "dependencies": {
    "@fontsource-variable/instrument-sans": "^5.3.1",
    "@fontsource/instrument-serif": "^5.3.1",
    "lucide-react": "^1.94.0",
    "react": "^19.3.1",
    "react-dom": "^19.3.1",
    "react-router": "^7.18.8"
  },
  "devDependencies": {
    "@testing-library/jest-dom": "^8.0.0",
    "@testing-library/react": "^16.3.3",
    "@testing-library/user-event": "^14.6.15",
    "@vitejs/plugin-react": "^6.3.1",
    "axe-core": "^4.14.1",
    "jsdom": "^31.3.0",
    "vite": "^8.4.5",
    "vitest": "^5.1.2"
  }
}
```

`package.json` de la raíz (cambios a aplicar en Fase 6)

```json
{
  "workspaces": ["server", "client"],
  "scripts": {
    "dev": "npm run dev -w server",
    "dev:server": "npm run dev -w server",
    "dev:client": "npm run dev -w client",
    "build": "npm run build -w client",
    "test": "node --test",
    "test:client": "npm run test -w client"
  }
}
```

> Al agregar `client` a `workspaces` hay que ejecutar `npm install` en la raíz para actualizar `package-lock.json`; Vercel instala los workspaces con ese lockfile.

`client/.env.example` (opcional; en local el proxy ya resuelve `/api`)

```bash
# Vacío o /api usa el mismo origen (proxy en desarrollo, rewrites en Vercel).
# Solo para apuntar a otro backend en previews:
VITE_API_URL=/api
```

Solo las variables `VITE_*` llegan al navegador. Ninguna clave del backend (Supabase, OpenRouter, JWT) vive en `client/`.

---

## 4. Sistema de diseño — «Sala de estudio»

### 4.1 Dirección visual y plan en dos pasadas

**Idea:** la libreta de notas de una universidad a las 7 p. m. y la sala de tutoría donde alguien la revisa contigo. Papel frío, tinta azul marino y un **marcador amarillo** que señala lo único que exige atención en cada pantalla. No es un dashboard genérico de tarjetas: es una hoja de calificaciones que se vuelve acompañamiento.

**Piezas que codifican información (no decoran):**

- **El marcador** (`--marcador: #FFE066`): un trazo detrás de **un solo dato por pantalla** — la nota que está por debajo del umbral, el plazo que vence en dos días, el número de tutorías por revisar. Se revela una vez al cargar con una animación CSS (`scaleX` con origen a la izquierda, §6). Nunca se usa como fondo de botones, de títulos completos ni de secciones.
- **El lomo**: borde izquierdo de 4 px en tarjetas de materia, tutoría y alerta que codifica el estado (rojo = riesgo o vencida, ámbar = espera acción, verde = al día, violeta = IA, azul = en curso). El color siempre va acompañado de texto en el badge.
- **La hoja**: superficies blancas planas con borde de 1 px, sin sombra. Las sombras se reservan para lo que flota sobre la página (modal, menú, toast, barra de guardado).
- **La libreta**: las tablas de notas usan reglas finas, números tabulares, columna de estudiante fija al hacer scroll horizontal y la nota del corte en la última columna con una barra delgada.
- **El corte**: el selector de cortes es un marcapáginas de 4 segmentos; el corte activo va en tinta y los demás en papel hundido.

**Pasada 1 (borrador) → crítica → pasada 2 (decisión):**

| Eje | Borrador descartado | Crítica contra el brief | Decisión final |
|---|---|---|---|
| Fondo y acento | Crema cálido `#F4F1EA` con terracota | Es el primer cliché del diseño generado; el producto vive en pantallas universitarias, no en una cafetería | Papel frío `#EEF1F5`, tinta `#14213D`, marcador `#FFE066` |
| Tipografía | Serif para títulos + sans + mono para etiquetas | El mono en etiquetas pequeñas es un tic; las etiquetas son texto, no código | Instrument Serif solo en títulos y cifras grandes; Instrument Sans para todo lo demás; `tabular-nums` en lugar de mono |
| Contenedores | Tarjetas iguales, radio 16 y sombra suave | No jerarquiza: una materia, una alerta y un formulario se veían igual | Hojas planas con borde; radio 14 en paneles, 8 en controles, píldora solo en badges; sombra solo en capas flotantes |
| Acento | Gradiente decorativo y etiquetas en mayúsculas sobre cada título | Decoración que no codifica nada | Sin gradientes ni mayúsculas sostenidas; el amarillo es el marcador y aparece en un solo dato por pantalla |
| Movimiento | Fade-up en cada sección y hover en cada tarjeta | Ruido; el brief pide movimiento escaso y con propósito | Una entrada orquestada (marcador), transiciones que responden a acciones y `prefers-reduced-motion` |
| Copy | “Bienvenido a la plataforma” | Genérico y pasivo | Verbos concretos: “Guardar cambios”, “Aprobar y asignar”, “Finalizar tutoría” |

**La excepción memorable:** la pantalla de login. En escritorio, la mitad derecha muestra una **tira de libreta** (una fila de notas reales con el promedio en riesgo resaltado con el marcador y el estado “Tutoría sugerida”); es el único lugar con una pieza gráfica compuesta y está marcada como ejemplo (`aria-hidden`), para que el formulario siga siendo el protagonista.

### 4.2 Paleta

| Token | Hex | Uso |
|---|---|---|
| `--papel` | `#EEF1F5` | Fondo de la aplicación |
| `--hoja` | `#FFFFFF` | Superficies: hojas, paneles, inputs, tarjetas |
| `--hoja-hundida` | `#F6F8FB` | Cabeceras de tabla, estados hover suaves, fondos de pestaña inactiva |
| `--tinta` | `#14213D` | Texto principal, títulos, iconos activos |
| `--tinta-suave` | `#4B5B75` | Texto secundario, ayudas, metadatos |
| `--tinta-tenue` | `#64748B` | Solo placeholders y texto deshabilitado sobre blanco |
| `--borde` | `#D5DCE8` | Bordes de hojas, separadores de tabla |
| `--borde-fuerte` | `#B9C6DA` | Bordes de controles, hover de bordes |
| `--cobalto` | `#2451D6` | Acción primaria, enlaces, foco |
| `--cobalto-hover` | `#1D43B8` | Hover de acción primaria |
| `--cobalto-suave` / `--cobalto-texto` | `#EAF0FF` / `#1D43B8` | Fondo y texto de elementos informativos |
| `--marcador` | `#FFE066` | Trazo detrás del dato que exige acción (siempre con texto tinta encima) |
| `--ok` / `--ok-bg` | `#17604C` / `#E8F5F0` | Éxito, “Activo”, “Completada”, comprensión alta |
| `--aviso` / `--aviso-bg` | `#8A4B00` / `#FBF1E3` | Pendiente, “Sugerida”, severidad media, comprensión media |
| `--peligro` / `--peligro-bg` | `#9E2F22` / `#FBEAE8` | Error, “Vencida”, severidad alta, comprensión baja |
| `--peligro-solido` / `--peligro-solido-hover` | `#C0392B` / `#A93226` | Fondo de botón destructivo (texto blanco) |
| `--ia` / `--ia-bg` | `#4F347A` / `#F1ECF8` | Todo lo que produce la IA: burbujas de la tutora, “En progreso”, informes |
| `--velo` | `rgba(20, 33, 61, .48)` | Fondo del `::backdrop` de diálogos |

**Contraste verificado (WCAG 2.2, ratios calculados con la fórmula de luminancia relativa):**

| Combinación | Ratio | Nivel |
|---|---|---|
| `--tinta` sobre `--papel` | 14.10 | AAA |
| `--tinta` sobre `--hoja` | 15.97 | AAA |
| `--tinta-suave` sobre `--hoja` / `--papel` | 6.88 / 6.07 | AA (texto normal) |
| `--cobalto` sobre `--hoja` / `--papel` | 6.52 / 5.75 | AA / AA (y ≥ 3:1 como indicador de foco) |
| Blanco sobre `--cobalto` (botón primario) | 6.52 | AA |
| Blanco sobre `--peligro-solido` (botón destructivo) | 5.44 | AA |
| `--ok` sobre `--ok-bg` | 6.66 | AA |
| `--aviso` sobre `--aviso-bg` | 6.09 | AA |
| `--peligro` sobre `--peligro-bg` | 6.25 | AA |
| `--ia` sobre `--ia-bg` | 8.60 | AAA |
| `--cobalto-texto` sobre `--cobalto-suave` | 7.23 | AAA |
| `--tinta` sobre `--marcador` | 12.25 | AAA |
| `--tinta-tenue` sobre `--hoja` (solo placeholder/deshabilitado) | 4.76 | AA |

Regla de color: **el color nunca es el único portador de significado**. Cada badge lleva texto; los estados de riesgo llevan etiqueta (“En riesgo”, “Vencida”, “Alta”); los campos con error llevan borde rojo, icono y mensaje.

### 4.3 Tipografía

- **Display — Instrument Serif (400, normal e itálica):** `h1`, la cifra protagonista de una pantalla (promedio, nota final, conteo de pendientes) y los títulos de estados vacíos. Tamaño grande, interlinea 1.05, tracking `-0.01em`. Se usa entera; nunca se colorea o pone en itálica una sola palabra de un titular.
- **Interfaz — Instrument Sans Variable (400–700):** todo lo demás. Labels, botones, tablas, cuerpo, ayudas. Cuerpo mínimo 16 px; ayudas y metadatos 14 px; 12 px solo para marcas de tiempo y contadores.
- **Números:** `font-variant-numeric: tabular-nums` en tablas, matrices de notas, promedios y contadores. No se usa una fuente monoespaciada para etiquetas.

| Token | Tamaño | Interlinea | Uso |
|---|---|---|---|
| `--display-lg` | `clamp(3rem, 1.9rem + 4.8vw, 5rem)` | 1.05 | Cifra protagonista del estudiante (promedio) y titular de login |
| `--display-md` | `clamp(2.25rem, 1.65rem + 2.6vw, 3.25rem)` | 1.05 | Título de página (`h1`) |
| `--display-sm` | `clamp(1.75rem, 1.45rem + 1.3vw, 2.25rem)` | 1.1 | Título de hoja o de estado vacío |
| `--texto-xl` | 22 px | 1.3 | Título de sección dentro de una hoja (`h2`) |
| `--texto-lg` | 18 px | 1.45 | Entradilla, subtítulo de página |
| `--texto-md` | 16 px | 1.5 | Cuerpo, inputs, botones, celdas de tabla |
| `--texto-sm` | 14 px | 1.45 | Ayudas, metadatos, etiquetas de tabla |
| `--texto-xs` | 12 px | 1.35 | Marcas de tiempo, contadores de badge |

Reglas de composición de texto: líneas de 60–68 caracteres (`--ancho-lectura`); `text-wrap: balance` en títulos y `text-wrap: pretty` en párrafos; párrafos de chat con `white-space: pre-wrap; overflow-wrap: anywhere`; sin justificar; sin mayúsculas sostenidas ni `letter-spacing` positivo.

### 4.4 Espacio, radios, bordes, sombras, capas y breakpoints

| Sistema | Tokens | Regla |
|---|---|---|
| Espaciado | `--esp-1` (4 px) a `--esp-16` (64 px); `--esp-pagina: clamp(1rem, 3vw, 2.5rem)` | Todo el espaciado sale de la escala; el aire entre grupos es mayor que el espacio dentro de un grupo (proximidad) |
| Radios | `--radio-control: 8px`, `--radio-panel: 14px`, `--radio-pildora: 999px` | Jerarquía: paneles 14, controles 8, badges/avatares píldora. Las celdas de tabla no llevan radio |
| Bordes | `1px solid var(--borde)`; `--borde-fuerte` en controles | Hojas planas siempre con borde; nunca borde + sombra en el mismo plano |
| Sombras | `--sombra-barra` (cabecera fija al hacer scroll), `--sombra-flotante` (modal, menú, toast, barra de guardado) | Solo para capas que se superponen al contenido |
| Capas | `--z-barra: 20`, `--z-menu: 30`, `--z-dialogo: 50`, `--z-toast: 60` | Ningún `z-index` fuera de estos tokens |
| Breakpoints | 480, 768, 1024, 1280 px (mobile first: `@media (min-width: …)`) | `< 1024px`: barra inferior; `≥ 1024px`: barra lateral. La tabla de notas se desplaza horizontalmente en lugar de apilarse |
| Anchos | `--ancho-barra-lateral: 248px`, `--ancho-contenido: 1120px`, `--ancho-lectura: 68ch` | El contenido nunca toca los bordes; en escritorio se centra con `margin-inline: auto` |
| Objetivos táctiles | Altura mínima 44 px en botones, inputs, items de navegación y celdas editables; `@media (pointer: coarse)` fuerza 44 px incluso en botones `sm` | Fitts: lo frecuente y lo primario es grande y está al alcance del pulgar |

### 4.5 Tokens y estilos globales

`client/src/styles/tokens.css`

```css
:root {
  color-scheme: light;

  /* Papel, tinta y marcador */
  --papel: #EEF1F5;
  --hoja: #FFFFFF;
  --hoja-hundida: #F6F8FB;
  --tinta: #14213D;
  --tinta-suave: #4B5B75;
  --tinta-tenue: #64748B;
  --borde: #D5DCE8;
  --borde-fuerte: #B9C6DA;

  --cobalto: #2451D6;
  --cobalto-hover: #1D43B8;
  --cobalto-suave: #EAF0FF;
  --cobalto-texto: #1D43B8;
  --marcador: #FFE066;

  --ok: #17604C;
  --ok-bg: #E8F5F0;
  --ok-borde: #B7DFD2;
  --aviso: #8A4B00;
  --aviso-bg: #FBF1E3;
  --aviso-borde: #F1D6AE;
  --peligro: #9E2F22;
  --peligro-bg: #FBEAE8;
  --peligro-borde: #EFC4BE;
  --peligro-solido: #C0392B;
  --peligro-solido-hover: #A93226;
  --ia: #4F347A;
  --ia-bg: #F1ECF8;
  --ia-borde: #D9CCEB;

  --foco: #2451D6;
  --velo: rgba(20, 33, 61, 0.48);

  /* Tipografía */
  --fuente-display: 'Instrument Serif', 'Iowan Old Style', Georgia, serif;
  --fuente-ui: 'Instrument Sans Variable', 'Instrument Sans', system-ui, -apple-system,
    'Segoe UI', sans-serif;

  --texto-xs: 0.75rem;
  --texto-sm: 0.875rem;
  --texto-md: 1rem;
  --texto-lg: 1.125rem;
  --texto-xl: 1.375rem;

  --interlinea-ajustada: 1.2;
  --interlinea-normal: 1.5;
  --interlinea-amplia: 1.6;

  --display-sm: clamp(1.75rem, 1.45rem + 1.3vw, 2.25rem);
  --display-md: clamp(2.25rem, 1.65rem + 2.6vw, 3.25rem);
  --display-lg: clamp(3rem, 1.9rem + 4.8vw, 5rem);

  /* Espaciado (base 4 px) */
  --esp-1: 0.25rem;
  --esp-2: 0.5rem;
  --esp-3: 0.75rem;
  --esp-4: 1rem;
  --esp-5: 1.25rem;
  --esp-6: 1.5rem;
  --esp-8: 2rem;
  --esp-10: 2.5rem;
  --esp-12: 3rem;
  --esp-16: 4rem;
  --esp-pagina: clamp(1rem, 3vw, 2.5rem);

  /* Radios con jerarquía */
  --radio-control: 8px;
  --radio-panel: 14px;
  --radio-pildora: 999px;

  /* Sombras solo para capas flotantes */
  --sombra-barra: 0 1px 0 rgba(20, 33, 61, 0.06), 0 6px 16px -12px rgba(20, 33, 61, 0.25);
  --sombra-flotante: 0 2px 4px rgba(20, 33, 61, 0.08), 0 24px 48px -16px rgba(20, 33, 61, 0.35);

  /* Capas */
  --z-barra: 20;
  --z-menu: 30;
  --z-dialogo: 50;
  --z-toast: 60;

  /* Movimiento */
  --dur-instantanea: 90ms;
  --dur-rapida: 160ms;
  --dur-media: 240ms;
  --dur-lenta: 420ms;
  --dur-marcador: 620ms;
  --ease-salida: cubic-bezier(0.2, 0.7, 0.2, 1);
  --ease-entrada: cubic-bezier(0.2, 0.8, 0.2, 1);

  /* Medidas de layout */
  --ancho-barra-lateral: 248px;
  --ancho-contenido: 1120px;
  --ancho-lectura: 68ch;
}
```

`client/src/styles/base.css`

```css
*,
*::before,
*::after {
  box-sizing: border-box;
}

:where(html) {
  -webkit-text-size-adjust: 100%;
}

:where(body) {
  margin: 0;
  min-height: 100dvh;
  background: var(--papel);
  color: var(--tinta);
  font-family: var(--fuente-ui);
  font-size: var(--texto-md);
  line-height: var(--interlinea-normal);
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
}

:where(h1, h2, h3, h4, p, figure, blockquote, dl, dd) {
  margin: 0;
}

:where(ul, ol) {
  margin: 0;
  padding: 0;
  list-style: none;
}

:where(img, svg) {
  display: block;
  max-width: 100%;
}

:where(button, input, select, textarea) {
  font: inherit;
  color: inherit;
}

:where(a) {
  color: var(--cobalto-texto);
  text-underline-offset: 0.18em;
}

:where(a:hover) {
  color: var(--cobalto-hover);
}

:where(h1, h2, .display) {
  font-family: var(--fuente-display);
  font-weight: 400;
  line-height: 1.05;
  letter-spacing: -0.01em;
  text-wrap: balance;
}

:where(p) {
  text-wrap: pretty;
}

:where(:focus-visible) {
  outline: 2px solid var(--foco);
  outline-offset: 2px;
}

.solo-lectores {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}

.saltar-contenido {
  position: fixed;
  top: var(--esp-3);
  left: var(--esp-3);
  z-index: calc(var(--z-toast) + 1);
  padding: var(--esp-3) var(--esp-4);
  border-radius: var(--radio-control);
  background: var(--tinta);
  color: #fff;
  font-weight: 600;
  text-decoration: none;
  transform: translateY(-200%);
  transition: transform var(--dur-rapida) var(--ease-salida);
}

.saltar-contenido:focus-visible {
  transform: translateY(0);
  color: #fff;
}

@media (prefers-reduced-motion: reduce) {
  :root {
    --dur-instantanea: 0.01ms;
    --dur-rapida: 0.01ms;
    --dur-media: 0.01ms;
    --dur-lenta: 0.01ms;
    --dur-marcador: 0.01ms;
  }

  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }

  ::view-transition-group(*),
  ::view-transition-old(*),
  ::view-transition-new(*) {
    animation: none !important;
  }
}
```

`client/src/styles/layout.css`

```css
.pila {
  display: flex;
  flex-direction: column;
  gap: var(--esp-4);
}

.pila--compacta {
  gap: var(--esp-2);
}

.pila--holgada {
  gap: var(--esp-8);
}

.fila {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--esp-3);
}

.fila--separada {
  justify-content: space-between;
}

.rejilla {
  display: grid;
  gap: var(--esp-4);
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr));
}

.contenedor {
  width: min(100% - 2 * var(--esp-pagina), var(--ancho-contenido));
  margin-inline: auto;
}
```

### 4.6 Layout y shell

**AppShell** (`components/layout/AppShell.jsx`) es el marco de todas las pantallas autenticadas:

- Enlace “Saltar al contenido” como primer elemento enfocable.
- **Escritorio (≥ 1024 px):** barra lateral fija de 248 px con el logotipo textual *Tutorías* en Instrument Serif, la etiqueta del panel (“Panel del profesor”), la navegación global con icono, etiqueta y contador opcional, y al pie la cuenta (nombre, rol) con un menú `popover` nativo que contiene “Cerrar sesión”.
- **Móvil y tablet (< 1024 px):** barra superior de 56 px con el logotipo y el menú de cuenta; barra inferior fija de 64 px con las mismas destinations globales (3 o 4 máximo), respetando `env(safe-area-inset-bottom)`. El contenido lleva `padding-bottom` para no quedar tapado.
- **Navegación global por rol (≤ 4 destinos, ley de Hick y Miller):**

| Rol | Destinos | Contadores |
|---|---|---|
| Profesor | Materias, Tutorías, Alertas | Tutorías = `GET /tutorias?estado=sugerida`; Alertas = `GET /alertas?leida=false` |
| Estudiante | Materias, Tutorías, Solicitar | Tutorías = abiertas (`asignada` + `en_progreso`) de `GET /tutorias` |
| Admin | Usuarios, Materias | — |

- El ítem activo se marca con `NavLink` (`aria-current="page"`), texto en tinta y una barra de 3 px en tinta (lateral) o 2 px (inferior). Nada de animar el indicador entre ítems.
- `AppShell` carga los contadores una vez y los expone a las páginas hijas con `<Outlet context={{ refrescarContadores }} />`; las páginas llaman `refrescarContadores()` después de aprobar una tutoría o marcar una alerta.
- Los cambios de ruta mueven el foco al `h1` de la nueva página (`tabIndex={-1}`) y actualizan `document.title` con `useDocumentTitle`.

```
Escritorio ≥ 1024 px                                   Móvil < 1024 px
┌──────────────┬────────────────────────────────┐      ┌──────────────────────────────┐
│ Tutorías     │  Cálculo I (DEMO101)           │      │ Tutorías            (cuenta) │
│ Panel prof.  │  ───────────────────────────── │      ├──────────────────────────────┤
│              │  [Resumen] Programación  ...   │      │  Cálculo I (DEMO101)         │
│ ▸ Materias   │  ┌───────────────────────────┐ │      │  [Resumen][Program.][Estud.] │
│   Tutorías 2 │  │  hoja: contenido          │ │      │  ┌────────────────────────┐  │
│   Alertas 3  │  │                           │ │      │  │  hoja: contenido       │  │
│              │  └───────────────────────────┘ │      │  └────────────────────────┘  │
│ (cuenta)     │                                │      ├──────────────────────────────┤
└──────────────┴────────────────────────────────┘      │  Materias  Tutorías  Alertas │
                                                       └──────────────────────────────┘
```

**Pantallas de autenticación** (`AuthLayout`): sin barra lateral. En escritorio, dos columnas: formulario (máx. 400 px, alineado a la izquierda, con aire) y panel derecho en tinta con la tira de libreta de ejemplo; en móvil solo el formulario con el logotipo arriba.

### 4.7 Voz y copy

- Español, **sentence case**, voz activa, verbos concretos. Sin signos de exclamación, sin “¡Listo!”, sin “Lo sentimos”.
- Un elemento de texto hace un solo trabajo. Los títulos dicen qué es la pantalla; las ayudas dicen qué escribir; los errores dicen qué pasó y cómo seguirlo.
- Sin separadores con puntos medios (`A · B · C`): los datos van en columnas, en líneas separadas o en una frase.
- Sin flechas (`→`) dentro de botones o enlaces; el verbo ya dice a dónde va.
- Los labels van en sentence case y sin dos puntos: “Cédula o correo”, “Contraseña”, “Corte relacionado”.
- **Vocabulario estable** (el mismo en botón, encabezado, toast y estado vacío):

| Acción | Botón | Toast de éxito |
|---|---|---|
| Iniciar sesión | `Iniciar sesión` | — (navega) |
| Activar cuenta | `Activar cuenta` | En login: “Cuenta activa. Inicia sesión con tu correo y contraseña.” |
| Inscribir | `Inscribir estudiante` | “Estudiante inscrito. Queda pendiente hasta que active su cuenta.” |
| Guardar programación | `Guardar programación` | “Programación guardada. Las ponderaciones suman 100%.” |
| Guardar notas | `Guardar cambios` | “Guardamos {n} notas.” + resumen de riesgo si hubo |
| Guardar asistencia | `Guardar asistencia` | “Asistencia guardada para el {fecha}.” |
| Importar Excel | `Importar archivo` | “Importamos {n} filas.” |
| Recalcular riesgo | `Recalcular riesgo` | “Revisión lista: {t} tutorías sugeridas y {a} alertas nuevas.” |
| Aprobar tutoría | `Aprobar y asignar` | “Tutoría asignada. {Nombre} tiene 7 días para conversar.” |
| Rechazar sugerencia | `Rechazar sugerencia` | “Sugerencia rechazada.” |
| Subir material | `Subir material` | “Material adjunto a la tutoría.” |
| Crear tutoría manual | `Crear tutoría` | “Tutoría creada y asignada al estudiante.” |
| Enviar mensaje | (botón con icono `Send`, `aria-label="Enviar mensaje"`) | — (aparece la burbuja) |
| Finalizar tutoría | `Finalizar y generar informe` | “Tutoría finalizada. Tu informe está listo.” |
| Solicitar tutoría | `Solicitar tutoría` | “Tutoría creada. Ya puedes escribirle a la tutora.” |
| Marcar alerta | `Marcar como leída` | “Alerta marcada como leída.” |
| Marcar informe | `Marcar como leído` | “Informe marcado como leído.” |
| Cerrar sesión | `Cerrar sesión` | — (vuelve a login) |

- **Errores:** dicen qué pasó y qué hacer, en la voz de la interfaz. El copy por `error.code` vive en `services/codigosError.js` (§8.3) porque el backend puede devolver mensajes con caracteres mal codificados; la UI nunca muestra `error.message` crudo para códigos conocidos.
- **Estados vacíos:** invitan a actuar. “Aún no hay notas en este corte. Descarga la plantilla o escribe la primera calificación.”, no “No hay datos”.

---

## 5. Leyes de UI/UX aplicadas

Cada principio tiene una consecuencia verificable en el código o en el copy. Si una pantalla nueva no cumple una fila, se corrige antes del merge.

| Ley / principio | Cómo se aplica en esta interfaz |
|---|---|
| **Fitts** | Acciones primarias de 44–52 px de alto; en móvil, la acción principal de la pantalla y la barra de guardado quedan al alcance del pulgar; botones destructivos separados de los primarios; iconos de cerrar con área táctil de 44 px; `@media (pointer: coarse)` fuerza 44 px aunque el botón sea `sm` |
| **Hick** | Una sola acción primaria por pantalla; navegación global con 3 o 4 destinos por rol; acciones secundarias en el encabezado o al final de la hoja; el chat solo tiene un campo y un botón |
| **Miller (7 ± 2)** | Máximo 4 destinos globales; 5 pestañas en la materia (Resumen, Programación, Estudiantes, Notas, Asistencia); filtros de tutorías agrupados en 5 estados (Todas, Por revisar, Abiertas, Completadas, Vencidas/Rechazadas); el informe se divide en 3 bloques |
| **Jakob** | Patrones reconocibles: login estándar, pestañas, tabla de notas, chat de mensajería, diálogo de confirmación, descarga de plantilla Excel. El vocabulario es el del dominio del backend (`corte`, `tutoría`, `nómina`, `alerta`) para que la pantalla y la API hablen igual |
| **Gestalt — proximidad** | Cada hoja agrupa un solo objeto (una materia, una tutoría, una alerta); el espacio entre grupos es mayor que el espacio interno; los campos del formulario se agrupan por decisión (materia, temas, motivo) |
| **Gestalt — similitud y cierre** | El mismo color y el mismo badge significan lo mismo en todas las pantallas; el lomo de la tarjeta y el badge del estado se refuerzan; las tarjetas se perciben completas porque su borde y su padding son uniformes |
| **Doherty** | Toda acción responde en menos de 400 ms: el botón muestra `cargando` de inmediato, la burbuja del estudiante aparece como “enviando”, las cargas usan skeleton, los guardados confirman con toast |
| **Von Restorff** | Un solo dato por pantalla lleva el marcador amarillo: el promedio por debajo del umbral, el plazo que vence en ≤ 2 días, el conteo de tutorías por revisar. Si todo se resalta, nada se resalta |
| **Peak-end** | Los flujos terminan en un cierre claro: activar cuenta lleva al login con aviso de éxito; guardar notas termina con toast y resumen de riesgo; finalizar tutoría termina en el informe, no en un modal vacío |
| **Affordance** | Los controles parecen controles: inputs con borde y fondo blanco, botones con variante explícita, celdas de nota editables que se enfocan y seleccionan, zona de archivo con el texto “Arrastra el archivo aquí o elige uno” |
| **Feedback** | Cada mutación tiene estado `cargando`, éxito y error; la barra de guardado dice “3 cambios sin guardar”; el contador del chat avisa “Quedan 6 mensajes”; el chat muestra “La tutora está escribiendo…” |
| **Prevención de errores (poka-yoke)** | Validación en cliente antes de enviar (notas entre 0 y `nota_maxima`, ponderaciones que sumen 100, 4 cortes, temas de un solo corte por evaluación); confirmación en acciones destructivas; botones deshabilitados mientras se procesa; aviso `beforeunload` si hay cambios sin guardar; solo se muestran acciones válidas para el estado y el rol |
| **Reconocimiento antes que recuerdo** | Labels visibles (nunca solo placeholder); los temas se eligen de una lista con su corte, no se escriben IDs; filtros y pestañas en la URL; fechas legibles (“Vence en 2 días”, “12 dic 2026”); los estados muestran texto además de color |
| **Consistencia** | Los mismos nombres de acción en todo el flujo; el botón primario siempre es cobalto; el destructivo siempre es rojo sólido; los badges usan la misma tabla de tonos; el mismo componente de estado vacío y de error en todas las pantallas |
| **Carga cognitiva** | Una decisión por pantalla; los cálculos (nota de corte, nota final, riesgo) los hace el servidor y el cliente solo formatea; no se muestran fórmulas ni IDs internos al estudiante |
| **Accesibilidad (WCAG 2.2 AA)** | Contraste verificado, foco visible, teclado completo, `prefers-reduced-motion`, etiquetas asociadas, live regions mesuradas y objetivos táctiles de 44 px (§12) |
| **Estética usable** | Jerarquía serif/sans, una sola idea visual por pantalla (el marcador), sin decoración que compita con los datos; las sombras solo indican qué flota |

---

## 6. Movimiento y animaciones (CSS3 primero)

### 6.1 Principios

1. **El movimiento responde a una acción o señala un cambio.** Abrir, confirmar, enviar, guardar, llegar. No hay animaciones de entrada para “ambientar” secciones ni hover animado en cada tarjeta.
2. **Una sola entrada orquestada por pantalla como máximo:** el trazo del marcador sobre el dato clave. El resto aparece ya colocado.
3. **CSS hace el movimiento; JS solo cambia estados.** React monta/desmonta, agrega `data-abierto` o abre un `<dialog>`; la interpolación es siempre del navegador.
4. **Sin librerías de animación** (`framer-motion`, GSAP, anime.js, `animate.css`). Las utilidades del navegador (`<dialog>`, `popover`, `@starting-style`, `transition-behavior`, View Transitions) cubren todo el catálogo.
5. **`prefers-reduced-motion: reduce` se respeta globalmente** (§4.5, `base.css`): las duraciones pasan a `0.01 ms`, las animaciones se ejecutan una sola vez y las transiciones de vista se desactivan. El feedback de carga nunca depende solo del movimiento: siempre hay texto (“Guardando…”, “La tutora está escribiendo…”).

### 6.2 Duraciones y curvas

| Token | Valor | Uso |
|---|---|---|
| `--dur-instantanea` | 90 ms | Cambios de color en hover/press, foco |
| `--dur-rapida` | 160 ms | Menús, subrayado de pestaña, botones |
| `--dur-media` | 240 ms | Diálogos, toasts, barra de guardado, acordeón, burbujas |
| `--dur-lenta` | 420 ms | Relleno de barras de progreso, transición de vista |
| `--dur-marcador` | 620 ms | Trazo del marcador (única entrada orquestada) |
| `--ease-salida` | `cubic-bezier(.2, .7, .2, 1)` | Elementos que aparecen o se mueven hacia su lugar |
| `--ease-entrada` | `cubic-bezier(.2, .8, .2, 1)` | Elementos que salen o rebotan suavemente (puntos de escritura) |

No se usan rebotes elásticos ni duraciones mayores a 700 ms salvo la carga de la IA, que se comunica con texto y un indicador, no con animación.

### 6.3 Catálogo de movimiento

| Momento | Técnica | Dónde | Duración |
|---|---|---|---|
| Trazo del marcador | `@keyframes` con `scaleX` en `::before` | Dato clave de la pantalla (promedio en riesgo, conteo por revisar, plazo urgente) | 620 ms, retraso 180 ms, una vez |
| Abrir y cerrar diálogo | `<dialog>` nativo + `@starting-style` + `allow-discrete` | Confirmaciones, editar usuario/materia, crear tutoría manual | 240 ms |
| Diálogo como hoja inferior en móvil | Mismo `<dialog>`, `translateY` al 100 % | Todos los diálogos en `< 768 px` | 240 ms |
| Menú de cuenta | `popover` nativo + `:popover-open` + `@starting-style` | Avatar de la barra superior / lateral | 160 ms |
| Toast | `@starting-style` (opacidad + `translateY`) | Notificaciones de éxito e información | 240 ms |
| Barra de guardado | `@starting-style` (`translateY`) | Notas, programación, asistencia con cambios pendientes | 240 ms |
| Acordeón de corte | `grid-template-rows: 0fr → 1fr` + `visibility` + `inert` | Programación de la materia | 240 ms |
| Burbuja de chat | `@starting-style` (opacidad + `translateY(6px)`) | Mensajes nuevos del estudiante y de la IA | 240 ms |
| “La tutora está escribiendo…” | `@keyframes` en 3 puntos | Chat mientras responde la IA | 1.1 s en bucle |
| Skeleton | `@keyframes` de `background-position` | Primeras cargas de cada pantalla | 1.4 s en bucle |
| Spinner | `@keyframes` de rotación | Botones en `cargando`, carga de sesión | 0.9 s en bucle |
| Relleno de barra | `@keyframes` de `scaleX` con origen a la izquierda | Nota del corte y promedio | 420 ms, una vez |
| Subrayado de pestaña | `transform: scaleX` en `::after` | `Tabs` | 160 ms |
| Cambio de ruta (opcional) | View Transitions del navegador con `viewTransition` de React Router | Título de la materia entre “Mis materias” y “Materia” | ~250 ms |

### 6.4 Implementaciones CSS

#### 6.4.1 El marcador

```css
.marcador {
  position: relative;
  display: inline;
  isolation: isolate;
  padding-inline: 0.12em;
  font-variant-numeric: tabular-nums;
}

.marcador::before {
  content: '';
  position: absolute;
  inset: 0.12em -0.06em 0.02em -0.06em;
  z-index: -1;
  background: var(--marcador);
  border-radius: 3px 6px 4px 8px / 6px 3px 8px 4px;
  transform: scaleX(0);
  transform-origin: left center;
  animation: trazo-marcador var(--dur-marcador) var(--ease-salida) 180ms forwards;
}

@keyframes trazo-marcador {
  to {
    transform: scaleX(1);
  }
}
```

Uso: `<strong className={styles.marcador}>8.50 / 20</strong>` o `<span className={styles.marcador}>3 tutorías por revisar</span>`. Un solo `.marcador` visible por pantalla. Con movimiento reducido, el trazo aparece completo de inmediato.

#### 6.4.2 Diálogo nativo (`<dialog>`)

`<dialog>` resuelve gratis lo que antes exigía una librería: foco atrapado dentro, fondo `inert`, cierre con `Escape`, devolución del foco al disparador y capa superior. El componente `Modal` (§7.8) solo llama `showModal()` y `close()`.

```css
.dialogo {
  width: min(560px, calc(100vw - 2 * var(--esp-4)));
  max-height: min(86dvh, 760px);
  margin: auto;
  padding: 0;
  border: 0;
  border-radius: var(--radio-panel);
  background: transparent;
  color: var(--tinta);
  box-shadow: var(--sombra-flotante);
  overflow: visible;
  opacity: 1;
  transform: translateY(0) scale(1);
  transition:
    opacity var(--dur-media) var(--ease-salida),
    transform var(--dur-media) var(--ease-salida),
    overlay var(--dur-media) allow-discrete,
    display var(--dur-media) allow-discrete;
}

.dialogo::backdrop {
  background: var(--velo);
  opacity: 1;
  transition:
    opacity var(--dur-media) var(--ease-salida),
    overlay var(--dur-media) allow-discrete,
    display var(--dur-media) allow-discrete;
}

@starting-style {
  .dialogo[open] {
    opacity: 0;
    transform: translateY(14px) scale(0.98);
  }

  .dialogo[open]::backdrop {
    opacity: 0;
  }
}

.dialogo:not([open]) {
  opacity: 0;
  transform: translateY(10px) scale(0.98);
}

@media (max-width: 767px) {
  .dialogo {
    width: 100%;
    max-width: none;
    max-height: 92dvh;
    margin: auto 0 0;
  }

  .dialogo:not([open]) {
    transform: translateY(100%);
  }

  @starting-style {
    .dialogo[open] {
      transform: translateY(100%);
    }
  }
}
```

`allow-discrete` en `overlay` y `display` mantiene el diálogo en el árbol de accesibilidad durante la transición de cierre; `@starting-style` define el estado inicial de una transición cuando el elemento entra al top layer.

#### 6.4.3 Menú de cuenta con `popover`

```css
.menu {
  position: fixed;
  inset: auto;
  margin: 0;
  padding: var(--esp-2);
  min-width: 200px;
  border: 1px solid var(--borde);
  border-radius: var(--radio-control);
  background: var(--hoja);
  color: var(--tinta);
  box-shadow: var(--sombra-flotante);
  opacity: 1;
  transform: translateY(0) scale(1);
  transform-origin: top right;
  transition:
    opacity var(--dur-rapida) var(--ease-salida),
    transform var(--dur-rapida) var(--ease-salida),
    overlay var(--dur-rapida) allow-discrete,
    display var(--dur-rapida) allow-discrete;
}

@starting-style {
  .menu:popover-open {
    opacity: 0;
    transform: translateY(-6px) scale(0.98);
  }
}
```

El botón abre el popover con `popoverTarget="menu-cuenta"`; el cierre por clic fuera y por `Escape` es nativo. Como el popover vive en el top layer, `MenuCuenta` calcula `top` y `right` con `getBoundingClientRect()` del botón (única geometría dinámica permitida en estilos inline) y los aplica en un `style`.

#### 6.4.4 Toast y barra de guardado

```css
.toast {
  display: flex;
  align-items: flex-start;
  gap: var(--esp-3);
  padding: var(--esp-3) var(--esp-4);
  border: 1px solid var(--borde);
  border-left: 4px solid var(--cobalto);
  border-radius: var(--radio-control);
  background: var(--hoja);
  box-shadow: var(--sombra-flotante);
  opacity: 1;
  transform: translateY(0);
  transition:
    opacity var(--dur-media) var(--ease-salida),
    transform var(--dur-media) var(--ease-salida);
}

@starting-style {
  .toast {
    opacity: 0;
    transform: translateY(8px);
  }
}

.barraGuardado {
  position: sticky;
  bottom: var(--esp-4);
  z-index: var(--z-barra);
  opacity: 1;
  transform: translateY(0);
  transition:
    opacity var(--dur-media) var(--ease-salida),
    transform var(--dur-media) var(--ease-salida);
}

@starting-style {
  .barraGuardado {
    opacity: 0;
    transform: translateY(16px);
  }
}
```

No hay animación de salida para toasts ni para la barra: React los desmonta y un hook de presencia no compensa su costo. Si en el futuro se necesita, se implementa con `transition-behavior: allow-discrete` sobre `display`, no con JS.

#### 6.4.5 Acordeón de cortes sin medir alturas

```css
.acordeon {
  display: grid;
  grid-template-rows: 0fr;
  visibility: hidden;
  transition:
    grid-template-rows var(--dur-media) var(--ease-salida),
    visibility 0s linear var(--dur-media);
}

.acordeon[data-abierto='true'] {
  grid-template-rows: 1fr;
  visibility: visible;
  transition:
    grid-template-rows var(--dur-media) var(--ease-salida),
    visibility 0s;
}

.acordeon > div {
  overflow: hidden;
}
```

En JSX: `<div className={styles.acordeon} data-abierto={abierto}><div inert={abierto ? undefined : true}>…</div></div>`. `inert` saca el contenido cerrado del orden de tabulación y del árbol de accesibilidad; `visibility` retrasada evita que se vea durante el cierre. Sin `scrollHeight`, sin `ResizeObserver`.

#### 6.4.6 Burbujas de chat e indicador de escritura

```css
.burbuja {
  max-width: min(78%, 560px);
  padding: var(--esp-3) var(--esp-4);
  border: 1px solid var(--borde);
  border-radius: var(--radio-panel);
  background: var(--hoja);
  opacity: 1;
  transform: translateY(0);
  transition:
    opacity var(--dur-media) var(--ease-salida),
    transform var(--dur-media) var(--ease-salida);
}

@starting-style {
  .burbuja {
    opacity: 0;
    transform: translateY(6px);
  }
}

.estudiante {
  align-self: flex-end;
  border-color: var(--borde-fuerte);
  border-bottom-right-radius: 4px;
}

.ia {
  align-self: flex-start;
  border-color: var(--ia-borde);
  border-left: 3px solid var(--ia);
  border-bottom-left-radius: 4px;
  background: var(--ia-bg);
}

.puntos {
  display: inline-flex;
  gap: 4px;
}

.puntos span {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--ia);
  animation: punto 1.1s var(--ease-entrada) infinite;
}

.puntos span:nth-child(2) {
  animation-delay: 0.15s;
}

.puntos span:nth-child(3) {
  animation-delay: 0.3s;
}

@keyframes punto {
  0%,
  60%,
  100% {
    transform: translateY(0);
    opacity: 0.45;
  }

  30% {
    transform: translateY(-4px);
    opacity: 1;
  }
}
```

El indicador siempre va acompañado de texto visible o para lectores: `<span className={styles.puntos} aria-hidden="true">…</span><span className="solo-lectores">La tutora está escribiendo…</span>`.

#### 6.4.7 Skeleton, spinner y barra de progreso

```css
/* Skeleton */
.hueso {
  display: block;
  border-radius: 6px;
  background: linear-gradient(90deg, var(--hoja-hundida) 0%, #e9eef6 45%, var(--hoja-hundida) 90%);
  background-size: 220% 100%;
  animation: brillo 1.4s linear infinite;
}

@keyframes brillo {
  from {
    background-position: 120% 0;
  }

  to {
    background-position: -100% 0;
  }
}

/* Spinner */
.girar {
  animation: girar 0.9s linear infinite;
}

@keyframes girar {
  to {
    transform: rotate(360deg);
  }
}

/* Relleno de barra */
.relleno {
  display: block;
  height: 100%;
  width: var(--valor, 0%);
  border-radius: inherit;
  background: var(--tono-barra, var(--cobalto));
  transform-origin: left center;
  animation: crecer var(--dur-lenta) var(--ease-salida) both;
}

@keyframes crecer {
  from {
    transform: scaleX(0);
  }
}
```

Con movimiento reducido, las duraciones globales pasan a `0.01 ms`: el skeleton queda como bloque gris estático, el spinner como icono fijo y el relleno aparece completo. En todos los casos el texto (“Cargando…”, “Guardando…”) está presente.

#### 6.4.8 Pestañas y View Transitions opcionales

```css
.tab {
  position: relative;
  min-height: 44px;
  padding: 0 var(--esp-1);
  border: 0;
  background: none;
  color: var(--tinta-suave);
  font-weight: 500;
  cursor: pointer;
}

.tab::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: -1px;
  height: 2px;
  background: var(--tinta);
  transform: scaleX(0);
  transform-origin: left center;
  transition: transform var(--dur-rapida) var(--ease-salida);
}

.tab[aria-selected='true'] {
  color: var(--tinta);
}

.tab[aria-selected='true']::after {
  transform: scaleX(1);
}

/* Opcional: continuidad del título de la materia entre pantallas */
@supports (view-transition-name: none) {
  .tituloMateria {
    view-transition-name: titulo-materia;
  }
}
```

Para activarlo, el enlace que entra a la materia usa `<Link to={...} viewTransition>` de React Router 7. Si el navegador no soporta View Transitions, el cambio de ruta es instantáneo. El bloque `prefers-reduced-motion` de `base.css` desactiva las animaciones de `::view-transition-*`.

### 6.5 Cuándo se permite JavaScript

Lista cerrada; cualquier otro uso de JS para animar se rechaza en revisión:

1. **Montar y desmontar** o cambiar atributos de estado (`data-abierto`, `aria-selected`, `hidden`) — React.
2. **Abrir y cerrar** `<dialog>` (`showModal()`, `close()`) y alternar `popover` — API nativa del navegador.
3. **Gestión de foco y scroll**: enfocar el `h1` al cambiar de ruta, enfocar el primer campo inválido, llevar el scroll al último mensaje del chat, cerrar el menú al navegar.
4. **Temporizadores** de auto-cierre de toasts (5 s, pausables al enfocar el toast) y del contador de reintento tras un 429.
5. **`AbortController`** para cancelar peticiones al desmontar o al cambiar de filtro.

Prohibido: `requestAnimationFrame` para interpolar propiedades, medir alturas para animar acordeones, librerías de animación, `setInterval` para animar, y hovers animados en tarjetas no interactivas.

---

## 7. Catálogo de componentes

### 7.1 Convenciones

- **Un componente por archivo**, con su `Componente.module.css` al lado. Exportaciones nombradas (`export function Button`), sin `default`.
- **Props nativas de React/HTML tal cual** (`disabled`, `onClick`, `className`, `type`, `id`, `aria-*`); **props propias en español** (`variante`, `tamano`, `cargando`, `tono`, `titulo`, `onCerrar`, `onEnviar`).
- Los primitivos aceptan `className` para composición y reenvían el resto de props al elemento raíz. `ref` se recibe como prop normal (React 19).
- **Accesibilidad por defecto:** todo icono decorativo lleva `aria-hidden="true"`; los botones solo-icono llevan `aria-label`; los campos llevan `<label>` asociado; los errores se conectan con `aria-describedby` y `aria-invalid`; los estados usan texto además de color.
- **Estados obligatorios** en todo componente que dispara una acción: reposo, hover, focus-visible, activo, deshabilitado y `cargando` (con `aria-busy`).
- El CSS de cada módulo usa solo tokens; los únicos estilos inline permitidos son geometría dinámica expresada como custom property (`--valor`, `--posicion`).
- La utilidad global `.marcador` (§6.4.1) se define una vez en `base.css`.

### 7.2 Button e IconButton

| Prop | Tipo | Default | Nota |
|---|---|---|---|
| `variante` | `'primary' \| 'secondary' \| 'ghost' \| 'peligro'` | `'primary'` | Una sola acción `primary` por pantalla; `peligro` solo para confirmar destrucción |
| `tamano` | `'sm' \| 'md' \| 'lg'` | `'md'` | `sm` = 36 px (se fuerza a 44 px en táctil); `md` = 44 px; `lg` = 52 px |
| `cargando` | `boolean` | `false` | Deshabilita, pone `aria-busy` y cambia el icono por un spinner; el texto no cambia |
| `iconoIzquierda` / `iconoDerecha` | componente de icono | — | `size={18}`, decorativo |
| `type` | `'button' \| 'submit'` | `'button'` | Evita envíos accidentales de formularios |

```jsx
// client/src/components/ui/Button.jsx
import { LoaderCircle } from 'lucide-react';
import styles from './Button.module.css';

export function Button({
  variante = 'primary',
  tamano = 'md',
  cargando = false,
  iconoIzquierda: IconoIzquierda,
  iconoDerecha: IconoDerecha,
  children,
  disabled,
  type = 'button',
  className = '',
  ref,
  ...props
}) {
  const clases = [styles.boton, styles[variante], styles[tamano], className].filter(Boolean).join(' ');

  return (
    <button
      ref={ref}
      type={type}
      className={clases}
      disabled={disabled || cargando}
      aria-busy={cargando || undefined}
      {...props}
    >
      {cargando ? (
        <LoaderCircle className={styles.spinner} size={18} aria-hidden="true" />
      ) : (
        IconoIzquierda && <IconoIzquierda size={18} aria-hidden="true" />
      )}
      <span>{children}</span>
      {!cargando && IconoDerecha && <IconoDerecha size={18} aria-hidden="true" />}
    </button>
  );
}
```

```css
/* Button.module.css (reglas clave) */
.boton {
  --boton-fondo: var(--cobalto);
  --boton-fondo-hover: var(--cobalto-hover);
  --boton-texto: #fff;
  --boton-borde: transparent;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--esp-2);
  min-height: 44px;
  padding: 0 var(--esp-5);
  border: 1px solid var(--boton-borde);
  border-radius: var(--radio-control);
  background: var(--boton-fondo);
  color: var(--boton-texto);
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  transition:
    background-color var(--dur-rapida) var(--ease-salida),
    border-color var(--dur-rapida) var(--ease-salida),
    transform var(--dur-instantanea) var(--ease-salida);
}

.boton:hover:not(:disabled) {
  background: var(--boton-fondo-hover);
}

.boton:active:not(:disabled) {
  transform: translateY(1px);
}

.boton:focus-visible {
  outline: 2px solid var(--foco);
  outline-offset: 2px;
}

.boton:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.secondary {
  --boton-fondo: var(--hoja);
  --boton-fondo-hover: var(--hoja-hundida);
  --boton-texto: var(--tinta);
  --boton-borde: var(--borde-fuerte);
}

.ghost {
  --boton-fondo: transparent;
  --boton-fondo-hover: var(--cobalto-suave);
  --boton-texto: var(--cobalto-texto);
}

.peligro {
  --boton-fondo: var(--peligro-solido);
  --boton-fondo-hover: var(--peligro-solido-hover);
}

.sm { min-height: 36px; padding: 0 var(--esp-3); font-size: var(--texto-sm); }
.lg { min-height: 52px; padding: 0 var(--esp-6); font-size: var(--texto-lg); }

.spinner { animation: girar 0.9s linear infinite; }
@keyframes girar { to { transform: rotate(360deg); } }

@media (pointer: coarse) {
  .boton { min-height: 44px; }
}

@media (prefers-reduced-motion: reduce) {
  .spinner { animation: none; }
  .boton:active:not(:disabled) { transform: none; }
}
```

`IconButton` es la variante solo-icono (cerrar diálogo, quitar archivo, acciones de barra): cuadrado de 44 × 44 px, `aria-label` obligatorio y `title` con el mismo texto.

```jsx
export function IconButton({ etiqueta, icono: Icono, variante = 'ghost', cargando = false, disabled, className = '', ...props }) {
  return (
    <button
      type="button"
      className={[styles.boton, styles[variante], styles.icono, className].filter(Boolean).join(' ')}
      aria-label={etiqueta}
      title={etiqueta}
      disabled={disabled || cargando}
      aria-busy={cargando || undefined}
      {...props}
    >
      <Icono size={20} aria-hidden="true" className={cargando ? styles.spinner : undefined} />
    </button>
  );
}
```

### 7.3 Campos de formulario: Input, Textarea, Select y Checkbox

Todos comparten `Field.module.css` y el mismo contrato: `label` obligatorio, `hint` (ayuda persistente, no placeholder), `error` (texto específico) y props nativas. El error se anuncia al enfocar el campo gracias a `aria-describedby` + `aria-invalid`; el formulario enfoca el primer campo inválido al intentar enviar.

```jsx
// client/src/components/ui/Input.jsx
import { useId } from 'react';
import styles from './Field.module.css';

export function Input({ label, hint, error, id, className = '', ...props }) {
  const generado = useId();
  const inputId = id ?? generado;
  const ayudaId = hint ? `${inputId}-ayuda` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;

  return (
    <div className={styles.campo}>
      <label className={styles.etiqueta} htmlFor={inputId}>
        {label}
      </label>
      <input
        id={inputId}
        className={[styles.control, error ? styles.controlError : '', className].filter(Boolean).join(' ')}
        aria-invalid={error ? true : undefined}
        aria-describedby={[ayudaId, errorId].filter(Boolean).join(' ') || undefined}
        {...props}
      />
      {hint && !error && (
        <p id={ayudaId} className={styles.ayuda}>
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className={styles.error}>
          {error}
        </p>
      )}
    </div>
  );
}
```

```jsx
// client/src/components/ui/Textarea.jsx
import { useId } from 'react';
import styles from './Field.module.css';

export function Textarea({ label, hint, error, id, className = '', ...props }) {
  const generado = useId();
  const campoId = id ?? generado;
  const ayudaId = hint ? `${campoId}-ayuda` : undefined;
  const errorId = error ? `${campoId}-error` : undefined;

  return (
    <div className={styles.campo}>
      <label className={styles.etiqueta} htmlFor={campoId}>
        {label}
      </label>
      <textarea
        id={campoId}
        className={[styles.control, error ? styles.controlError : '', className].filter(Boolean).join(' ')}
        aria-invalid={error ? true : undefined}
        aria-describedby={[ayudaId, errorId].filter(Boolean).join(' ') || undefined}
        {...props}
      />
      {hint && !error && (
        <p id={ayudaId} className={styles.ayuda}>
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className={styles.error}>
          {error}
        </p>
      )}
    </div>
  );
}
```

```jsx
// client/src/components/ui/Select.jsx
import { useId } from 'react';
import { ChevronDown } from 'lucide-react';
import styles from './Field.module.css';

export function Select({ label, hint, error, id, children, className = '', ...props }) {
  const generado = useId();
  const campoId = id ?? generado;
  const ayudaId = hint ? `${campoId}-ayuda` : undefined;
  const errorId = error ? `${campoId}-error` : undefined;

  return (
    <div className={styles.campo}>
      <label className={styles.etiqueta} htmlFor={campoId}>
        {label}
      </label>
      <span className={styles.envolturaSelect}>
        <select
          id={campoId}
          className={[styles.control, error ? styles.controlError : '', className].filter(Boolean).join(' ')}
          aria-invalid={error ? true : undefined}
          aria-describedby={[ayudaId, errorId].filter(Boolean).join(' ') || undefined}
          {...props}
        >
          {children}
        </select>
        <ChevronDown size={18} className={styles.flechaSelect} aria-hidden="true" />
      </span>
      {hint && !error && (
        <p id={ayudaId} className={styles.ayuda}>
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className={styles.error}>
          {error}
        </p>
      )}
    </div>
  );
}
```

> `Select` recibe las `<option>` como `children`; la primera suele ser la opción vacía (“Todas las materias”, “Elige una materia”). Si el valor inicial es `''`, el `select` sigue siendo controlado y no pasa a no controlado. En `Field.module.css`, `.envolturaSelect { position: relative; display: block; }` y `.flechaSelect { position: absolute; top: 50%; right: var(--esp-3); transform: translateY(-50%); color: var(--tinta-suave); pointer-events: none; }`.

`Checkbox` (usado en `SelectorTemas`, en “Alerta manual” de asistencia y en “falta crítica”) envuelve el input en su `<label>` para que toda la fila sea clicable:

```jsx
export function Checkbox({ label, descripcion, id, className = '', ...props }) {
  const generado = useId();
  const inputId = id ?? generado;
  return (
    <label htmlFor={inputId} className={[styles.opcion, className].filter(Boolean).join(' ')}>
      <input id={inputId} type="checkbox" className={styles.casilla} {...props} />
      <span className={styles.opcionTexto}>
        <span className={styles.opcionTitulo}>{label}</span>
        {descripcion && <span className={styles.opcionDescripcion}>{descripcion}</span>}
      </span>
    </label>
  );
}
```

```css
/* Field.module.css (reglas clave) */
.campo { display: flex; flex-direction: column; gap: var(--esp-2); }
.etiqueta { font-size: var(--texto-sm); font-weight: 600; color: var(--tinta); }

.control {
  width: 100%;
  min-height: 44px;
  padding: var(--esp-2) var(--esp-3);
  border: 1px solid var(--borde-fuerte);
  border-radius: var(--radio-control);
  background: var(--hoja);
  color: var(--tinta);
  transition: border-color var(--dur-instantanea) var(--ease-salida);
}

.control::placeholder { color: var(--tinta-tenue); }
.control:hover:not(:disabled) { border-color: var(--tinta-suave); }
.control:focus-visible { outline: 2px solid var(--foco); outline-offset: 1px; border-color: var(--cobalto); }
.control:disabled { background: var(--hoja-hundida); color: var(--tinta-tenue); cursor: not-allowed; }
.controlError { border-color: var(--peligro); }

textarea.control { min-height: 96px; line-height: var(--interlinea-normal); resize: vertical; }
select.control { appearance: none; padding-right: var(--esp-8); }

.ayuda { font-size: var(--texto-sm); color: var(--tinta-suave); }
.error { font-size: var(--texto-sm); font-weight: 500; color: var(--peligro); }

.opcion { display: flex; align-items: flex-start; gap: var(--esp-3); min-height: 44px; padding: var(--esp-2) 0; cursor: pointer; }
.casilla { width: 20px; height: 20px; margin-top: 2px; accent-color: var(--cobalto); flex: none; }
.opcionTexto { display: flex; flex-direction: column; gap: 2px; }
.opcionDescripcion { font-size: var(--texto-sm); color: var(--tinta-suave); }
```

Reglas de formulario: `autoComplete` explícito (`username`, `current-password`, `new-password`, `email`, `name`); cédula con `inputMode="numeric"`; notas con `inputMode="decimal"`; nunca se valida mientras se escribe por primera vez (sí al salir del campo y al enviar), salvo los contadores de ponderaciones que son feedback en vivo.

### 7.4 Badge y etiquetas de dominio

`Badge` es un primitivo sin dominio con seis tonos; las etiquetas de dominio traducen códigos del backend a texto y tono en un solo lugar (`components/dominio/etiquetas.js`), de modo que ninguna pantalla inventa su propio color o nombre de estado.

```jsx
// client/src/components/ui/Badge.jsx
import styles from './Badge.module.css';

const TONOS = new Set(['neutral', 'info', 'ok', 'aviso', 'peligro', 'ia']);

export function Badge({ tono = 'neutral', children, className = '' }) {
  return (
    <span className={[styles.badge, styles[TONOS.has(tono) ? tono : 'neutral'], className].filter(Boolean).join(' ')}>
      {children}
    </span>
  );
}
```

```css
/* Badge.module.css */
.badge {
  display: inline-flex;
  align-items: center;
  gap: var(--esp-1);
  min-height: 24px;
  padding: 0 var(--esp-2);
  border: 1px solid transparent;
  border-radius: var(--radio-pildora);
  font-size: var(--texto-xs);
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
}
.neutral { background: var(--hoja-hundida); color: var(--tinta-suave); border-color: var(--borde); }
.info { background: var(--cobalto-suave); color: var(--cobalto-texto); border-color: #c9d8ff; }
.ok { background: var(--ok-bg); color: var(--ok); border-color: var(--ok-borde); }
.aviso { background: var(--aviso-bg); color: var(--aviso); border-color: var(--aviso-borde); }
.peligro { background: var(--peligro-bg); color: var(--peligro); border-color: var(--peligro-borde); }
.ia { background: var(--ia-bg); color: var(--ia); border-color: var(--ia-borde); }
```

```js
// client/src/components/dominio/etiquetas.js
export const ESTADO_TUTORIA = {
  sugerida: { texto: 'Sugerida', tono: 'aviso' },
  asignada: { texto: 'Asignada', tono: 'info' },
  en_progreso: { texto: 'En progreso', tono: 'ia' },
  completada: { texto: 'Completada', tono: 'ok' },
  vencida: { texto: 'Vencida', tono: 'peligro' },
  rechazada: { texto: 'Rechazada', tono: 'neutral' },
};

export const ORIGEN_TUTORIA = {
  automatica_sugerida: 'Sugerida por el sistema',
  manual_docente: 'Creada por el docente',
  solicitud_estudiante: 'Solicitud del estudiante',
};

export const SEVERIDAD_ALERTA = {
  baja: { texto: 'Severidad baja', tono: 'neutral' },
  media: { texto: 'Severidad media', tono: 'aviso' },
  alta: { texto: 'Severidad alta', tono: 'peligro' },
};

export const TIPO_ALERTA = {
  bajo_rendimiento: 'Bajo rendimiento',
  inasistencia: 'Inasistencia',
  tutoria_vencida: 'Tutoría vencida',
  bloqueo_critico: 'Bloqueo crítico',
  solicitud_tutoria: 'Solicitud de tutoría',
};

export const ESTADO_CUENTA = {
  activo: { texto: 'Activo', tono: 'ok' },
  pendiente: { texto: 'Pendiente de registro', tono: 'aviso' },
};

export const NIVEL_COMPRENSION = {
  bajo: { texto: 'Comprensión baja', tono: 'peligro' },
  medio: { texto: 'Comprensión media', tono: 'aviso' },
  alto: { texto: 'Comprensión alta', tono: 'ok' },
};

export const ESTADO_ASISTENCIA = {
  presente: { texto: 'Presente', tono: 'ok' },
  ausente: { texto: 'Ausente', tono: 'peligro' },
  justificado: { texto: 'Justificado', tono: 'aviso' },
};

export function etiquetaDe(mapa, clave, respaldo = 'Sin estado') {
  return mapa[clave] ?? { texto: respaldo, tono: 'neutral' };
}
```

### 7.5 Alert

Mensaje persistente dentro del flujo (no efímero como el toast). Se usa para errores de formulario, avisos de estado (tutoría vencida, límite de mensajes), resultados de importación y notas informativas. `role="alert"` solo en tono `peligro`.

| Prop | Tipo | Nota |
|---|---|---|
| `tono` | `'info' \| 'ok' \| 'aviso' \| 'peligro'` | Fondo y borde del tono; icono distinto por tono |
| `titulo` | `string` | Frase corta que dice qué pasó |
| `accion` | nodo | Botón o enlace para resolver (ej. “Reintentar”, “Ir a mis tutorías”) |

```jsx
// client/src/components/ui/Alert.jsx
import { CheckCircle2, Info, TriangleAlert } from 'lucide-react';
import styles from './Alert.module.css';

const ICONOS = { info: Info, ok: CheckCircle2, aviso: TriangleAlert, peligro: TriangleAlert };

export function Alert({ tono = 'info', titulo, children, accion, className = '' }) {
  const Icono = ICONOS[tono] ?? Info;
  return (
    <div
      className={[styles.alerta, styles[tono], className].filter(Boolean).join(' ')}
      role={tono === 'peligro' ? 'alert' : undefined}
    >
      <Icono size={20} className={styles.icono} aria-hidden="true" />
      <div className={styles.contenido}>
        {titulo && <p className={styles.titulo}>{titulo}</p>}
        {children && <div className={styles.texto}>{children}</div>}
        {accion && <div className={styles.accion}>{accion}</div>}
      </div>
    </div>
  );
}
```

```css
/* Alert.module.css (reglas clave) */
.alerta {
  display: flex;
  gap: var(--esp-3);
  padding: var(--esp-3) var(--esp-4);
  border: 1px solid;
  border-left-width: 4px;
  border-radius: var(--radio-control);
}
.alerta p { margin: 0; }
.titulo { font-weight: 600; }
.texto { font-size: var(--texto-sm); }
.accion { margin-top: var(--esp-3); }
.info { background: var(--cobalto-suave); border-color: #c9d8ff; border-left-color: var(--cobalto); }
.info .icono { color: var(--cobalto); }
.ok { background: var(--ok-bg); border-color: var(--ok-borde); border-left-color: var(--ok); }
.ok .icono { color: var(--ok); }
.aviso { background: var(--aviso-bg); border-color: var(--aviso-borde); border-left-color: var(--aviso); }
.aviso .icono { color: var(--aviso); }
.peligro { background: var(--peligro-bg); border-color: var(--peligro-borde); border-left-color: var(--peligro); }
.peligro .icono { color: var(--peligro); }
```

### 7.6 Sheet y PageHeader

`Sheet` es la hoja blanca plana que agrupa un objeto: materia, tutoría, formulario, sección de informe. `tono` pinta el lomo izquierdo de 4 px. `PageHeader` es el encabezado de página: enlace “Volver” opcional (visible en móvil), `h1` en Instrument Serif y acciones alineadas a la derecha que se apilan en móvil.

```jsx
// client/src/components/ui/Sheet.jsx
import styles from './Sheet.module.css';

export function Sheet({ titulo, descripcion, acciones, tono, children, className = '' }) {
  return (
    <section className={[styles.hoja, tono ? styles[`lomo_${tono}`] : '', className].filter(Boolean).join(' ')}>
      {(titulo || acciones) && (
        <header className={styles.cabecera}>
          <div className={styles.titulos}>
            {titulo && <h2 className={styles.titulo}>{titulo}</h2>}
            {descripcion && <p className={styles.descripcion}>{descripcion}</p>}
          </div>
          {acciones && <div className={styles.acciones}>{acciones}</div>}
        </header>
      )}
      <div className={styles.cuerpo}>{children}</div>
    </section>
  );
}
```

```css
/* Sheet.module.css (reglas clave) */
.hoja { background: var(--hoja); border: 1px solid var(--borde); border-radius: var(--radio-panel); overflow: clip; }
.cabecera { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start; gap: var(--esp-3); padding: var(--esp-4) var(--esp-5); border-bottom: 1px solid var(--borde); }
.titulo { font-family: var(--fuente-display); font-weight: 400; font-size: 1.5rem; line-height: 1.15; }
.descripcion { margin-top: var(--esp-1); font-size: var(--texto-sm); color: var(--tinta-suave); max-width: var(--ancho-lectura); }
.cuerpo { padding: var(--esp-5); }
.acciones { display: flex; flex-wrap: wrap; gap: var(--esp-2); }
.lomo_peligro { border-left: 4px solid var(--peligro); }
.lomo_aviso { border-left: 4px solid var(--aviso); }
.lomo_ok { border-left: 4px solid var(--ok); }
.lomo_ia { border-left: 4px solid var(--ia); }
.lomo_info { border-left: 4px solid var(--cobalto); }

@media (max-width: 767px) {
  .cabecera, .cuerpo { padding-inline: var(--esp-4); }
}
```

```jsx
// client/src/components/layout/PageHeader.jsx
import { ChevronLeft } from 'lucide-react';
import { Link } from 'react-router';
import styles from './PageHeader.module.css';

export function PageHeader({ titulo, descripcion, acciones, volver }) {
  return (
    <header className={styles.encabezado}>
      {volver && (
        <Link to={volver.a} className={styles.volver}>
          <ChevronLeft size={18} aria-hidden="true" />
          {volver.etiqueta}
        </Link>
      )}
      <div className={styles.fila}>
        <div className={styles.titulos}>
          <h1 className={styles.titulo} tabIndex={-1}>{titulo}</h1>
          {descripcion && <p className={styles.descripcion}>{descripcion}</p>}
        </div>
        {acciones && <div className={styles.acciones}>{acciones}</div>}
      </div>
    </header>
  );
}
```

```css
/* PageHeader.module.css (reglas clave) */
.encabezado { display: flex; flex-direction: column; gap: var(--esp-3); }
.fila { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: var(--esp-4); }
.titulo { font-size: var(--display-md); }
.titulo:focus { outline: none; }
.descripcion { margin-top: var(--esp-2); max-width: var(--ancho-lectura); color: var(--tinta-suave); font-size: var(--texto-lg); }
.acciones { display: flex; flex-wrap: wrap; gap: var(--esp-2); }
.volver { display: inline-flex; align-items: center; gap: var(--esp-1); min-height: 44px; font-weight: 500; text-decoration: none; }
@media (min-width: 1024px) { .volver { display: none; } }
```

### 7.7 Tabs

Pestañas siguiendo el patrón ARIA `tablist` / `tab` / `tabpanel`: flechas izquierda y derecha mueven el foco, `Home` y `End` van a los extremos, solo la pestaña activa está en el orden de tabulación (`roving tabindex`). El panel se etiqueta con su pestaña.

| Prop | Tipo | Nota |
|---|---|---|
| `idBase` | `string` | Prefijo estable para `id` y `aria-controls` (ej. `"materia"`) |
| `items` | `[{ id, etiqueta, contador? }]` | El contador es opcional y se anuncia como parte del nombre |
| `value` | `string` | Pestaña activa (viene de `?tab=`) |
| `onChange` | `(id) => void` | La página actualiza `useSearchParams` |
| `label` | `string` | Nombre accesible del tablist (ej. “Secciones de la materia”) |

```jsx
// client/src/components/ui/Tabs.jsx
import { useRef } from 'react';
import styles from './Tabs.module.css';

export function Tabs({ idBase, items, value, onChange, label }) {
  const refs = useRef([]);

  function manejarTecla(evento, indice) {
    const total = items.length;
    const destinos = {
      ArrowRight: (indice + 1) % total,
      ArrowLeft: (indice - 1 + total) % total,
      Home: 0,
      End: total - 1,
    };
    if (!(evento.key in destinos)) return;
    evento.preventDefault();
    const siguiente = destinos[evento.key];
    onChange(items[siguiente].id);
    refs.current[siguiente]?.focus();
  }

  return (
    <div role="tablist" aria-label={label} className={styles.lista}>
      {items.map((item, indice) => {
        const activo = item.id === value;
        return (
          <button
            key={item.id}
            ref={(elemento) => { refs.current[indice] = elemento; }}
            type="button"
            role="tab"
            id={`${idBase}-tab-${item.id}`}
            aria-selected={activo}
            aria-controls={`${idBase}-panel-${item.id}`}
            tabIndex={activo ? 0 : -1}
            className={styles.tab}
            onClick={() => onChange(item.id)}
            onKeyDown={(evento) => manejarTecla(evento, indice)}
          >
            {item.etiqueta}
            {item.contador != null && <span className={styles.contador}>{item.contador}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function TabPanel({ idBase, id, value, children }) {
  if (id !== value) return null;
  return (
    <div
      role="tabpanel"
      id={`${idBase}-panel-${id}`}
      aria-labelledby={`${idBase}-tab-${id}`}
      tabIndex={0}
      className={styles.panel}
    >
      {children}
    </div>
  );
}
```

El CSS de `.tab` y su subrayado están en §6.4.8. `.panel { padding-top: var(--esp-5); }` y `.panel:focus-visible { outline-offset: 6px; }`.

### 7.8 Modal y ConfirmDialog

`Modal` usa `<dialog>` nativo (foco atrapado, `Escape`, fondo inerte, foco devuelto al disparador). Se renderiza siempre con la prop `abierto` para que la animación de cierre pueda ejecutarse; el contenido no debe montarse condicionalmente por fuera del modal.

```jsx
// client/src/components/ui/Modal.jsx
import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import { IconButton } from './IconButton.jsx';
import styles from './Modal.module.css';

export function Modal({ abierto, titulo, descripcion, onCerrar, children, pie }) {
  const ref = useRef(null);
  const tituloId = useId();
  const descripcionId = useId();

  useEffect(() => {
    const dialogo = ref.current;
    if (!dialogo) return;
    if (abierto && !dialogo.open) dialogo.showModal();
    else if (!abierto && dialogo.open) dialogo.close();
  }, [abierto]);

  return (
    <dialog
      ref={ref}
      className={styles.dialogo}
      aria-labelledby={tituloId}
      aria-describedby={descripcion ? descripcionId : undefined}
      onCancel={(evento) => {
        evento.preventDefault();
        onCerrar();
      }}
      onClick={(evento) => {
        if (evento.target === ref.current) onCerrar();
      }}
      onClose={() => {
        if (abierto) onCerrar();
      }}
    >
      <div className={styles.hoja}>
        <header className={styles.cabecera}>
          <div className={styles.titulos}>
            <h2 id={tituloId} className={styles.titulo}>{titulo}</h2>
            {descripcion && <p id={descripcionId} className={styles.descripcion}>{descripcion}</p>}
          </div>
          <IconButton etiqueta="Cerrar ventana" icono={X} onClick={onCerrar} />
        </header>
        <div className={styles.cuerpo}>{children}</div>
        {pie && <footer className={styles.pie}>{pie}</footer>}
      </div>
    </dialog>
  );
}
```

```css
/* Modal.module.css (reglas clave; el diálogo y su animación están en §6.4.2) */
.hoja {
  display: flex;
  flex-direction: column;
  max-height: inherit;
  border: 1px solid var(--borde);
  border-radius: var(--radio-panel);
  background: var(--hoja);
  overflow: hidden;
}
.cabecera { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--esp-3); padding: var(--esp-5) var(--esp-5) var(--esp-4); }
.titulo { font-family: var(--fuente-display); font-weight: 400; font-size: 1.625rem; line-height: 1.1; }
.descripcion { margin-top: var(--esp-1); font-size: var(--texto-sm); color: var(--tinta-suave); }
.cuerpo { padding: 0 var(--esp-5) var(--esp-5); overflow-y: auto; }
.pie { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: var(--esp-2); padding: var(--esp-4) var(--esp-5); border-top: 1px solid var(--borde); background: var(--hoja-hundida); }
@media (max-width: 767px) {
  .hoja { border-radius: var(--radio-panel) var(--radio-panel) 0 0; border-bottom: 0; padding-bottom: env(safe-area-inset-bottom); }
  .pie > * { flex: 1 1 auto; }
}
```

`ConfirmDialog` compone `Modal` + `Button`: la acción destructiva nombra el verbo exacto (“Eliminar materia”, “Rechazar sugerencia”, “Finalizar y generar informe”), nunca “Aceptar”. Mientras `cargando` está activo, no se puede cerrar.

```jsx
// client/src/components/ui/ConfirmDialog.jsx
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
          <Button variante="secondary" onClick={onCerrar} disabled={cargando}>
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
```

### 7.9 Toast

`ToastProvider` vive en `context/ToastContext.jsx`, envuelve a la aplicación y expone `useToast()` con `notificar(mensaje, { tono, duracion })`. Los toasts son solo para **éxito e información transitoria**; los errores van inline (`Alert` o `ErrorState`) para que no desaparezcan antes de leerse. La región es `aria-live="polite"`, muestra como máximo 3 toasts, dura 5 s y se puede descartar con el botón.

```jsx
// client/src/context/ToastContext.jsx
import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Info, TriangleAlert, X } from 'lucide-react';
import styles from './Toast.module.css';

const ToastContext = createContext(null);
let siguienteId = 0;

const ICONOS = { ok: CheckCircle2, info: Info, error: TriangleAlert };

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const temporizadores = useRef(new Map());

  const descartar = useCallback((id) => {
    setToasts((lista) => lista.filter((toast) => toast.id !== id));
    const temporizador = temporizadores.current.get(id);
    if (temporizador) {
      clearTimeout(temporizador);
      temporizadores.current.delete(id);
    }
  }, []);

  const notificar = useCallback((mensaje, { tono = 'ok', duracion = 5000 } = {}) => {
    const id = ++siguienteId;
    setToasts((lista) => [...lista.slice(-2), { id, mensaje, tono }]);
    if (duracion > 0) {
      temporizadores.current.set(id, setTimeout(() => descartar(id), duracion));
    }
    return id;
  }, [descartar]);

  const value = useMemo(() => ({ notificar, descartar }), [notificar, descartar]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className={styles.region}>
        <ol className={styles.lista} aria-live="polite" aria-relevant="additions">
          {toasts.map((toast) => {
            const Icono = ICONOS[toast.tono] ?? Info;
            return (
              <li key={toast.id} className={`${styles.toast} ${styles[toast.tono]}`}>
                <Icono size={18} className={styles.icono} aria-hidden="true" />
                <p className={styles.mensaje}>{toast.mensaje}</p>
                <button
                  type="button"
                  className={styles.cerrar}
                  onClick={() => descartar(toast.id)}
                  aria-label="Descartar notificación"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const contexto = useContext(ToastContext);
  if (!contexto) throw new Error('useToast debe usarse dentro de ToastProvider');
  return contexto;
}
```

```css
/* Toast.module.css (reglas clave; la entrada está en §6.4.4) */
.region {
  position: fixed;
  right: var(--esp-4);
  bottom: calc(64px + env(safe-area-inset-bottom) + var(--esp-3));
  z-index: var(--z-toast);
  width: min(380px, calc(100vw - 2 * var(--esp-4)));
  pointer-events: none;
}
.lista { display: flex; flex-direction: column; gap: var(--esp-2); }
.toast { display: flex; align-items: flex-start; gap: var(--esp-3); padding: var(--esp-3) var(--esp-4); border: 1px solid var(--borde); border-left: 4px solid var(--cobalto); border-radius: var(--radio-control); background: var(--hoja); box-shadow: var(--sombra-flotante); pointer-events: auto; }
.ok { border-left-color: var(--ok); }
.ok .icono { color: var(--ok); }
.info { border-left-color: var(--cobalto); }
.info .icono { color: var(--cobalto); }
.error { border-left-color: var(--peligro); }
.error .icono { color: var(--peligro); }
.mensaje { flex: 1; font-size: var(--texto-sm); }
.cerrar { display: grid; place-items: center; width: 32px; height: 32px; margin: -4px -6px 0 0; border: 0; border-radius: var(--radio-control); background: none; color: var(--tinta-suave); cursor: pointer; }
.cerrar:hover { background: var(--hoja-hundida); }
@media (min-width: 1024px) {
  .region { bottom: var(--esp-4); }
}
```

### 7.10 Skeleton, Spinner y ProgressBar

```jsx
// client/src/components/ui/Skeleton.jsx
import styles from './Skeleton.module.css';

export function Skeleton({ variante = 'linea', lineas = 3, className = '' }) {
  if (variante === 'parrafo') {
    return (
      <div className={[styles.parrafo, className].filter(Boolean).join(' ')} aria-hidden="true">
        {Array.from({ length: lineas }, (_, indice) => (
          <span key={indice} className={styles.hueso} style={{ width: `${100 - indice * 12}%` }} />
        ))}
      </div>
    );
  }
  return <span className={[styles.hueso, styles[variante], className].filter(Boolean).join(' ')} aria-hidden="true" />;
}
```

Variantes: `linea` (16 px de alto), `titulo` (32 px, 60 % de ancho), `bloque` (120 px), `celda` (28 px), `circulo` (40 px). El contenedor que carga lleva `aria-busy="true"` y un `<span className="solo-lectores">Cargando…</span>`; el skeleton es `aria-hidden`.

```jsx
// client/src/components/ui/Spinner.jsx
import { LoaderCircle } from 'lucide-react';
import styles from './Spinner.module.css';

export function Spinner({ etiqueta = 'Cargando', tamano = 20, className = '' }) {
  return (
    <span className={[styles.envoltura, className].filter(Boolean).join(' ')} role="status">
      <LoaderCircle size={tamano} className={styles.girar} aria-hidden="true" />
      <span className="solo-lectores">{etiqueta}</span>
    </span>
  );
}
```

`ProgressBar` representa una nota o un porcentaje con un umbral visible (la nota aprobatoria o el mínimo de asistencia). Nunca se usa para valores `null`: si no hay notas, se muestra texto (“Sin calificaciones todavía”), no una barra en cero.

```jsx
// client/src/components/ui/ProgressBar.jsx
import styles from './ProgressBar.module.css';

export function ProgressBar({ valor, maximo, umbral, etiqueta, tono = 'auto', className = '' }) {
  const seguro = Math.min(Math.max(Number(valor) || 0, 0), maximo);
  const porcentaje = maximo > 0 ? (seguro / maximo) * 100 : 0;
  const umbralPct = umbral != null && maximo > 0 ? Math.min(100, (umbral / maximo) * 100) : null;
  const tonoFinal = tono !== 'auto' ? tono : umbral != null && seguro < umbral ? 'peligro' : 'ok';

  return (
    <div
      className={[styles.riel, className].filter(Boolean).join(' ')}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={maximo}
      aria-valuenow={seguro}
      aria-valuetext={etiqueta ?? `${seguro} de ${maximo}`}
    >
      <span
        className={`${styles.relleno} ${styles[tonoFinal]}`}
        style={{ '--valor': `${porcentaje}%` }}
      />
      {umbralPct != null && (
        <span className={styles.umbral} style={{ left: `${umbralPct}%` }} aria-hidden="true" />
      )}
    </div>
  );
}
```

```css
/* ProgressBar.module.css */
.riel {
  position: relative;
  height: 8px;
  border: 1px solid var(--borde);
  border-radius: var(--radio-pildora);
  background: var(--hoja-hundida);
}
.relleno { --tono-barra: var(--ok); }
.peligro { --tono-barra: var(--peligro); }
.info { --tono-barra: var(--cobalto); }
.umbral { position: absolute; top: -4px; bottom: -4px; width: 2px; border-radius: 1px; background: var(--tinta); transform: translateX(-1px); }
```

### 7.11 EmptyState y ErrorState

```jsx
// client/src/components/ui/EmptyState.jsx
import styles from './Estados.module.css';

export function EmptyState({ icono: Icono, titulo, children, accion }) {
  return (
    <div className={styles.estado}>
      {Icono && (
        <span className={styles.icono} aria-hidden="true">
          <Icono size={28} strokeWidth={1.5} />
        </span>
      )}
      <h2 className={styles.titulo}>{titulo}</h2>
      {children && <p className={styles.texto}>{children}</p>}
      {accion && <div className={styles.accion}>{accion}</div>}
    </div>
  );
}
```

```jsx
// client/src/components/ui/ErrorState.jsx
import { CloudOff, RotateCw } from 'lucide-react';
import { mensajeDeError } from '../../services/codigosError.js';
import { Button } from './Button.jsx';
import styles from './Estados.module.css';

export function ErrorState({ error, titulo = 'No pudimos cargar esta sección', onReintentar }) {
  return (
    <div className={styles.estado} role="alert">
      <span className={styles.icono} aria-hidden="true">
        <CloudOff size={28} strokeWidth={1.5} />
      </span>
      <h2 className={styles.titulo}>{titulo}</h2>
      <p className={styles.texto}>{mensajeDeError(error)}</p>
      {onReintentar && (
        <div className={styles.accion}>
          <Button variante="secondary" iconoIzquierda={RotateCw} onClick={onReintentar}>
            Reintentar
          </Button>
        </div>
      )}
    </div>
  );
}
```

```css
/* Estados.module.css */
.estado {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--esp-2);
  padding: var(--esp-10) var(--esp-6);
  border: 1px dashed var(--borde-fuerte);
  border-radius: var(--radio-panel);
  background: var(--hoja);
  text-align: center;
}
.icono { display: grid; place-items: center; width: 56px; height: 56px; margin-bottom: var(--esp-2); border-radius: var(--radio-pildora); background: var(--hoja-hundida); color: var(--tinta-suave); }
.titulo { font-family: var(--fuente-display); font-weight: 400; font-size: var(--display-sm); line-height: 1.1; max-width: 24ch; }
.texto { max-width: 46ch; color: var(--tinta-suave); }
.accion { margin-top: var(--esp-3); }
```

Los estados vacíos de cada pantalla usan el mismo componente con copy específico (§11.2). `ErrorState` aparece cuando falla la carga inicial de una sección; si falla una mutación, el error va en un `Alert` dentro de la hoja o del formulario.

### 7.12 Tabla

Tabla semántica con scroll horizontal propio. En móvil la primera columna queda fija (`position: sticky`) para no perder de vista al estudiante mientras se recorren las evaluaciones. El marco es enfocable (`tabIndex={0}`) y tiene nombre accesible para que se pueda desplazar con teclado; el `caption` va oculto visualmente porque el título de la hoja ya nombra la sección.

| Prop | Tipo | Nota |
|---|---|---|
| `columnas` | `[{ clave, encabezado, alineacion?, ancho? }]` | `alineacion: 'derecha'` para números |
| `filas` | `array` | Datos ya cargados |
| `claveFila` | `(fila) => string \\| number` | Clave estable |
| `renderCelda` | `(fila, clave) => nodo` | La página decide qué componente va en cada celda |
| `etiqueta` | `string` | Nombre accesible de la región y del caption |

```jsx
// client/src/components/ui/Tabla.jsx
import styles from './Tabla.module.css';

export function Tabla({ columnas, filas, claveFila, renderCelda, etiqueta }) {
  return (
    <div className={styles.marco} role="region" aria-label={etiqueta} tabIndex={0}>
      <table className={styles.tabla}>
        <caption className="solo-lectores">{etiqueta}</caption>
        <thead>
          <tr>
            {columnas.map((columna) => (
              <th
                key={columna.clave}
                scope="col"
                className={columna.alineacion === 'derecha' ? styles.derecha : undefined}
                style={columna.ancho ? { width: columna.ancho } : undefined}
              >
                {columna.encabezado}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((fila) => (
            <tr key={claveFila(fila)}>
              {columnas.map((columna, indice) => (
                <td
                  key={columna.clave}
                  className={[
                    indice === 0 ? styles.primera : '',
                    columna.alineacion === 'derecha' ? styles.derecha : '',
                  ].filter(Boolean).join(' ')}
                >
                  {renderCelda(fila, columna.clave)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
```

```css
/* Tabla.module.css (reglas clave) */
.marco {
  overflow-x: auto;
  border: 1px solid var(--borde);
  border-radius: var(--radio-control);
  background: var(--hoja);
  overscroll-behavior-x: contain;
}
.marco:focus-visible { outline: 2px solid var(--foco); outline-offset: 2px; }
.tabla { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
.tabla th,
.tabla td { padding: var(--esp-3) var(--esp-4); border-bottom: 1px solid var(--borde); text-align: left; vertical-align: middle; }
.tabla th { background: var(--hoja-hundida); color: var(--tinta-suave); font-size: var(--texto-sm); font-weight: 600; white-space: nowrap; }
.tabla tbody tr:last-child td { border-bottom: 0; }
.derecha { text-align: right; }

@media (max-width: 767px) {
  .primera {
    position: sticky;
    left: 0;
    z-index: 1;
    min-width: 168px;
    background: var(--hoja);
    box-shadow: 1px 0 0 var(--borde);
  }
}
```

### 7.13 FileDropzone y BarraGuardado

`FileDropzone` es el único camino para subir archivos: input `type="file"` real (enfocable con Tab y activable con Enter o Espacio) visualmente oculto dentro de un `<label>`, zona de arrastre y validación temprana de extensión y tamaño (5 MB por defecto). La validación del servidor sigue siendo la autoritativa; esta solo evita viajes inútiles. El campo del multipart siempre se llama `archivo`.

| Prop | Tipo | Default | Nota |
|---|---|---|---|
| `etiqueta` | `string` | — | Título visible del campo |
| `ayuda` | `string` | — | Formatos y tamaño permitidos, por ejemplo “Archivo Excel (.xlsx) de hasta 5 MB” |
| `accept` | `string` | `'.xlsx'` | Lista separada por comas; también se usa para validar |
| `maxMB` | `number` | `5` | Límite en megabytes |
| `archivo` | `File \\| null` | — | Controlado por la página |
| `onArchivo` | `(file \\| null) => void` | — | Se llama con el archivo válido o con `null` al quitarlo o si falla la validación |
| `disabled` | `boolean` | `false` | Bloquea selección y arrastre |

```jsx
// client/src/components/ui/FileDropzone.jsx
import { useId, useRef, useState } from 'react';
import { FileSpreadsheet, Upload, X } from 'lucide-react';
import { formatearTamano } from '../../services/formato.js';
import { IconButton } from './IconButton.jsx';
import styles from './FileDropzone.module.css';

export function FileDropzone({
  etiqueta,
  ayuda,
  accept = '.xlsx',
  maxMB = 5,
  archivo,
  onArchivo,
  disabled = false,
}) {
  const inputId = useId();
  const inputRef = useRef(null);
  const [error, setError] = useState(null);
  const [arrastrando, setArrastrando] = useState(false);
  const extensiones = accept.split(',').map((ext) => ext.trim().toLowerCase()).filter(Boolean);

  function validar(file) {
    if (!file) return 'Selecciona un archivo.';
    if (!extensiones.some((ext) => file.name.toLowerCase().endsWith(ext))) {
      return `El archivo debe ser ${extensiones.join(', ')}.`;
    }
    if (file.size > maxMB * 1024 * 1024) {
      return `El archivo supera el máximo de ${maxMB} MB.`;
    }
    return null;
  }

  function elegir(file) {
    const problema = validar(file);
    if (problema) {
      setError(problema);
      onArchivo(null);
      if (inputRef.current) inputRef.current.value = '';
      return;
    }
    setError(null);
    onArchivo(file);
  }

  function limpiar() {
    setError(null);
    onArchivo(null);
    if (inputRef.current) inputRef.current.value = '';
  }

  return (
    <div className={styles.campo}>
      <span className={styles.etiqueta}>{etiqueta}</span>
      {archivo ? (
        <div className={styles.archivo}>
          <FileSpreadsheet size={20} aria-hidden="true" />
          <span className={styles.nombre}>{archivo.name}</span>
          <span className={styles.tamano}>{formatearTamano(archivo.size)}</span>
          {!disabled && <IconButton etiqueta="Quitar archivo" icono={X} onClick={limpiar} />}
        </div>
      ) : (
        <label
          htmlFor={inputId}
          className={[
            styles.zona,
            arrastrando ? styles.arrastrando : '',
            disabled ? styles.deshabilitada : '',
          ].filter(Boolean).join(' ')}
          onDragOver={(evento) => {
            if (disabled) return;
            evento.preventDefault();
            setArrastrando(true);
          }}
          onDragLeave={() => setArrastrando(false)}
          onDrop={(evento) => {
            if (disabled) return;
            evento.preventDefault();
            setArrastrando(false);
            elegir(evento.dataTransfer.files?.[0]);
          }}
        >
          <Upload size={22} aria-hidden="true" />
          <span className={styles.principal}>Arrastra el archivo aquí o elige uno</span>
          {ayuda && <span className={styles.ayuda}>{ayuda}</span>}
          <input
            ref={inputRef}
            id={inputId}
            type="file"
            accept={accept}
            className="solo-lectores"
            disabled={disabled}
            onChange={(evento) => elegir(evento.target.files?.[0])}
          />
        </label>
      )}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
```

```css
/* FileDropzone.module.css (reglas clave) */
.campo { display: flex; flex-direction: column; gap: var(--esp-2); }
.etiqueta { font-size: var(--texto-sm); font-weight: 600; }
.zona {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--esp-1);
  min-height: 132px;
  padding: var(--esp-5);
  border: 1px dashed var(--borde-fuerte);
  border-radius: var(--radio-control);
  background: var(--hoja-hundida);
  color: var(--tinta-suave);
  text-align: center;
  cursor: pointer;
  transition: border-color var(--dur-rapida) var(--ease-salida), background-color var(--dur-rapida) var(--ease-salida);
}
.zona:hover,
.zona:focus-within,
.arrastrando { border-color: var(--cobalto); background: var(--cobalto-suave); }
.zona:focus-within { outline: 2px solid var(--foco); outline-offset: 2px; }
.principal { color: var(--tinta); font-weight: 600; }
.ayuda { font-size: var(--texto-sm); }
.deshabilitada { opacity: 0.6; cursor: not-allowed; }
.archivo { display: flex; align-items: center; gap: var(--esp-3); min-height: 56px; padding: var(--esp-2) var(--esp-3); border: 1px solid var(--borde); border-radius: var(--radio-control); background: var(--hoja); }
.nombre { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; }
.tamano { font-size: var(--texto-sm); color: var(--tinta-suave); font-variant-numeric: tabular-nums; }
.error { font-size: var(--texto-sm); font-weight: 500; color: var(--peligro); }
```

`BarraGuardado` es la barra pegajosa que aparece cuando una pantalla editable tiene cambios pendientes (notas, programación, asistencia, formulario de solicitud). Se coloca al final de la hoja o fija sobre la barra inferior en móvil; nunca tapa el último campo porque el contenedor reserva `padding-bottom`.

```jsx
// client/src/components/ui/BarraGuardado.jsx
import { Save, Undo2 } from 'lucide-react';
import { Button } from './Button.jsx';
import styles from './BarraGuardado.module.css';

export function BarraGuardado({
  pendientes,
  onGuardar,
  onDescartar,
  guardando = false,
  texto = 'cambios sin guardar',
}) {
  if (!pendientes) return null;
  return (
    <div className={styles.barra} role="region" aria-label="Cambios sin guardar">
      <p className={styles.texto} aria-live="polite">
        {pendientes} {texto}
      </p>
      <div className={styles.acciones}>
        <Button variante="ghost" tamano="sm" iconoIzquierda={Undo2} onClick={onDescartar} disabled={guardando}>
          Descartar
        </Button>
        <Button tamano="sm" iconoIzquierda={Save} onClick={onGuardar} cargando={guardando}>
          Guardar cambios
        </Button>
      </div>
    </div>
  );
}
```

```css
/* BarraGuardado.module.css (reglas clave; la entrada está en §6.4.4) */
.barra {
  position: sticky;
  bottom: var(--esp-4);
  z-index: var(--z-barra);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--esp-3);
  padding: var(--esp-3) var(--esp-4);
  border: 1px solid var(--borde-fuerte);
  border-radius: var(--radio-panel);
  background: var(--hoja);
  box-shadow: var(--sombra-flotante);
}
.texto { font-weight: 600; font-variant-numeric: tabular-nums; }
.acciones { display: flex; flex-wrap: wrap; gap: var(--esp-2); }

@media (max-width: 767px) {
  .barra { bottom: calc(64px + env(safe-area-inset-bottom) + var(--esp-3)); }
  .acciones { width: 100%; }
  .acciones > * { flex: 1 1 auto; }
}
```

### 7.14 SelectorTemas

Lista de checkboxes agrupada por corte. Se usa al aprobar una tutoría sugerida y al solicitar una tutoría. Recibe los temas ya aplanados con `numero_corte` y `nombre_corte`; el máximo de 50 coincide con el validador del backend y el contador en vivo evita el error.

| Prop | Tipo | Default | Nota |
|---|---|---|---|
| `temas` | `[{ id, titulo, descripcion?, numero_corte?, nombre_corte? }]` | — | Ordenados por corte y `orden` |
| `seleccionados` | `number[]` | — | IDs de temas |
| `onCambiar` | `(ids) => void` | — | Nuevo arreglo completo |
| `maximo` | `number` | `50` | Tope del backend |
| `leyenda` | `string` | `'Temas para la tutoría'` | `legend` visible |
| `disabled` | `boolean` | `false` | — |

```jsx
// client/src/components/ui/SelectorTemas.jsx
import { Checkbox } from './Checkbox.jsx';
import styles from './SelectorTemas.module.css';

export function SelectorTemas({
  temas,
  seleccionados,
  onCambiar,
  maximo = 50,
  disabled = false,
  leyenda = 'Temas para la tutoría',
}) {
  const porCorte = new Map();
  for (const tema of temas) {
    const clave = tema.numero_corte ?? 0;
    if (!porCorte.has(clave)) {
      porCorte.set(clave, { nombre: tema.nombre_corte ?? 'Temas generales', temas: [] });
    }
    porCorte.get(clave).temas.push(tema);
  }

  function alternar(id) {
    if (seleccionados.includes(id)) {
      onCambiar(seleccionados.filter((actual) => actual !== id));
    } else if (seleccionados.length < maximo) {
      onCambiar([...seleccionados, id]);
    }
  }

  return (
    <fieldset className={styles.grupo} disabled={disabled}>
      <legend className={styles.leyenda}>{leyenda}</legend>
      <p className={styles.contador} aria-live="polite">
        {seleccionados.length} de {maximo} seleccionados
      </p>
      {[...porCorte.entries()]
        .sort((a, b) => a[0] - b[0])
        .map(([numero, grupo]) => (
          <div key={numero} className={styles.corte}>
            <p className={styles.corteTitulo}>
              {numero ? `Corte ${numero}: ${grupo.nombre}` : grupo.nombre}
            </p>
            <div className={styles.lista}>
              {grupo.temas.map((tema) => (
                <Checkbox
                  key={tema.id}
                  label={tema.titulo}
                  descripcion={tema.descripcion || undefined}
                  checked={seleccionados.includes(tema.id)}
                  onChange={() => alternar(tema.id)}
                />
              ))}
            </div>
          </div>
        ))}
    </fieldset>
  );
}
```

```css
/* SelectorTemas.module.css (reglas clave) */
.grupo { display: flex; flex-direction: column; gap: var(--esp-3); min-width: 0; padding: 0; border: 0; }
.leyenda { padding: 0; font-size: var(--texto-sm); font-weight: 600; }
.contador { font-size: var(--texto-sm); color: var(--tinta-suave); font-variant-numeric: tabular-nums; }
.corte { display: flex; flex-direction: column; gap: var(--esp-1); padding: var(--esp-3) var(--esp-4); border: 1px solid var(--borde); border-radius: var(--radio-control); background: var(--hoja-hundida); }
.corteTitulo { font-size: var(--texto-sm); font-weight: 600; color: var(--tinta-suave); }
.lista { display: flex; flex-direction: column; }
```

### 7.15 Componentes de dominio

#### 7.15.1 PlazoTexto

Traduce `fecha_limite` a lenguaje humano. Solo aplica a tutorías `asignada` o `en_progreso`; en estados cerrados no muestra nada. El padre decide si este plazo lleva el marcador (`resaltar`), y solo puede haber uno por pantalla.

```jsx
// client/src/components/dominio/PlazoTexto.jsx
import { diferenciaEnDias, formatearFechaCorta } from '../../services/formato.js';
import styles from './PlazoTexto.module.css';

const CON_PLAZO = new Set(['asignada', 'en_progreso']);

export function PlazoTexto({ fechaLimite, estado, resaltar = false }) {
  if (!fechaLimite || !CON_PLAZO.has(estado)) return null;
  const dias = diferenciaEnDias(fechaLimite);
  let texto;
  if (dias === 0) texto = 'Vence hoy';
  else if (dias === 1) texto = 'Vence mañana';
  else if (dias > 1) texto = `Vence en ${dias} días`;
  else texto = `Venció hace ${Math.abs(dias)} ${Math.abs(dias) === 1 ? 'día' : 'días'}`;
  const urgente = dias <= 2;

  return (
    <p
      className={[
        styles.plazo,
        urgente ? styles.urgente : '',
        urgente && resaltar ? 'marcador' : '',
      ].filter(Boolean).join(' ')}
    >
      <time dateTime={fechaLimite}>{texto}</time>
      <span className={styles.fecha}> ({formatearFechaCorta(fechaLimite)})</span>
    </p>
  );
}
```

```css
/* PlazoTexto.module.css */
.plazo { font-size: var(--texto-sm); color: var(--tinta-suave); }
.urgente { color: var(--peligro); font-weight: 600; }
```

#### 7.15.2 TarjetaMateria

Se usa en “Mis materias” del profesor y del estudiante. El título es el enlace principal (enlace estirado sobre toda la tarjeta); no hay botones anidados dentro del enlace.

| Prop | Tipo | Nota |
|---|---|---|
| `materia` | `{ id, codigo, nombre, periodo, escala_maxima, nota_aprobatoria, porcentaje_min_asistencia }` | Campos de `GET /materias` |
| `a` | `string` | Ruta de destino |
| `rol` | `'profesor' \\| 'estudiante'` | Cambia el resumen y el texto de la acción |
| `resumen` | `{ promedio, enRiesgo } \\| null` | Solo estudiante; `promedio` puede ser `null` |
| `resaltar` | `boolean` | Aplica el marcador al promedio en riesgo |

```jsx
// client/src/components/dominio/TarjetaMateria.jsx
import { Link } from 'react-router';
import { Badge } from '../ui/Badge.jsx';
import { ProgressBar } from '../ui/ProgressBar.jsx';
import { formatearNota } from '../../services/formato.js';
import styles from './TarjetaMateria.module.css';

export function TarjetaMateria({ materia, a, rol, resumen = null, resaltar = false }) {
  const esEstudiante = rol === 'estudiante';
  const promedio = resumen?.promedio ?? null;
  const enRiesgo = Boolean(resumen?.enRiesgo);

  return (
    <article className={[styles.tarjeta, enRiesgo ? styles.riesgo : ''].filter(Boolean).join(' ')}>
      <header className={styles.cabecera}>
        <div>
          <p className={styles.codigo}>{materia.codigo}</p>
          <h2 className={styles.titulo}>
            <Link to={a} className={styles.enlace}>{materia.nombre}</Link>
          </h2>
        </div>
        {esEstudiante && promedio != null && (
          <Badge tono={enRiesgo ? 'peligro' : 'ok'}>{enRiesgo ? 'En riesgo' : 'Aprobada'}</Badge>
        )}
      </header>
      <p className={styles.periodo}>Periodo {materia.periodo}</p>

      {esEstudiante ? (
        promedio == null ? (
          <p className={styles.sinDatos}>Sin calificaciones todavía</p>
        ) : (
          <div className={styles.promedio}>
            <p className={styles.cifra}>
              <strong className={resaltar && enRiesgo ? 'marcador' : undefined}>
                {formatearNota(promedio)}
              </strong>
              <span> / {materia.escala_maxima}</span>
            </p>
            <ProgressBar
              valor={promedio}
              maximo={materia.escala_maxima}
              umbral={materia.nota_aprobatoria}
              etiqueta={`Promedio ${formatearNota(promedio)} de ${materia.escala_maxima}. Apruebas con ${materia.nota_aprobatoria}.`}
            />
            <p className={styles.umbral}>Apruebas con {materia.nota_aprobatoria}</p>
          </div>
        )
      ) : (
        <dl className={styles.datos}>
          <div>
            <dt>Escala</dt>
            <dd>0 a {materia.escala_maxima}</dd>
          </div>
          <div>
            <dt>Nota aprobatoria</dt>
            <dd>{materia.nota_aprobatoria}</dd>
          </div>
          <div>
            <dt>Asistencia mínima</dt>
            <dd>{materia.porcentaje_min_asistencia}%</dd>
          </div>
        </dl>
      )}

      <p className={styles.accion} aria-hidden="true">
        {esEstudiante ? 'Ver notas por corte' : 'Gestionar materia'}
      </p>
    </article>
  );
}
```

```css
/* TarjetaMateria.module.css (reglas clave) */
.tarjeta {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: var(--esp-3);
  height: 100%;
  padding: var(--esp-5);
  border: 1px solid var(--borde);
  border-radius: var(--radio-panel);
  background: var(--hoja);
  transition: border-color var(--dur-rapida) var(--ease-salida);
}
.tarjeta:hover { border-color: var(--cobalto); }
.riesgo { border-left: 4px solid var(--peligro); }
.cabecera { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--esp-3); }
.codigo { font-size: var(--texto-sm); font-weight: 600; color: var(--tinta-suave); font-variant-numeric: tabular-nums; }
.titulo { font-family: var(--fuente-display); font-weight: 400; font-size: 1.625rem; line-height: 1.1; }
.enlace { color: var(--tinta); text-decoration: none; }
.enlace::after { content: ''; position: absolute; inset: 0; border-radius: var(--radio-panel); }
.enlace:focus-visible { outline: none; }
.enlace:focus-visible::after { outline: 2px solid var(--foco); outline-offset: 2px; }
.tarjeta:hover .enlace { color: var(--cobalto-texto); }
.periodo { font-size: var(--texto-sm); color: var(--tinta-suave); }
.promedio { display: flex; flex-direction: column; gap: var(--esp-2); margin-top: auto; }
.cifra { font-size: var(--texto-lg); }
.cifra strong { font-family: var(--fuente-display); font-weight: 400; font-size: 2.25rem; line-height: 1; font-variant-numeric: tabular-nums; }
.umbral { font-size: var(--texto-xs); color: var(--tinta-suave); }
.datos { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--esp-3); margin: auto 0 0; }
.datos dt { font-size: var(--texto-xs); color: var(--tinta-suave); }
.datos dd { margin: 0; font-weight: 600; font-variant-numeric: tabular-nums; }
.sinDatos { margin-top: auto; color: var(--tinta-suave); font-size: var(--texto-sm); }
.accion { margin-top: var(--esp-1); font-size: var(--texto-sm); font-weight: 600; color: var(--cobalto-texto); }
```

#### 7.15.3 TarjetaTutoria

Resume una tutoría en la bandeja. El lomo codifica el estado y el badge lo dice con texto. El motivo se limita a tres líneas en la tarjeta; el detalle lo muestra completo. `resaltarPlazo` se activa solo en la tarjeta más urgente de la lista.

```jsx
// client/src/components/dominio/TarjetaTutoria.jsx
import { Link } from 'react-router';
import { Badge } from '../ui/Badge.jsx';
import { formatearFechaHora } from '../../services/formato.js';
import { ESTADO_TUTORIA, ORIGEN_TUTORIA, etiquetaDe } from './etiquetas.js';
import { PlazoTexto } from './PlazoTexto.jsx';
import styles from './TarjetaTutoria.module.css';

const LOMO = {
  sugerida: 'aviso',
  asignada: 'info',
  en_progreso: 'ia',
  completada: 'ok',
  vencida: 'peligro',
  rechazada: 'neutral',
};

export function TarjetaTutoria({ tutoria, a, rol = 'profesor', resaltarPlazo = false }) {
  const estado = etiquetaDe(ESTADO_TUTORIA, tutoria.estado);
  const esProfesor = rol === 'profesor';
  const titulo = esProfesor ? tutoria.estudiante_nombre : tutoria.materia_nombre;
  const corte = tutoria.numero_corte
    ? `Corte ${tutoria.numero_corte}: ${tutoria.nombre_corte}`
    : 'Sin corte específico';
  const contexto = esProfesor
    ? `${tutoria.materia_nombre} (${tutoria.materia_codigo}), ${corte}`
    : `${tutoria.materia_codigo}, ${corte}`;

  return (
    <article className={[styles.tarjeta, styles[`lomo_${LOMO[tutoria.estado] ?? 'neutral'}`]].join(' ')}>
      <header className={styles.cabecera}>
        <div>
          <h2 className={styles.titulo}>
            <Link to={a} className={styles.enlace}>{titulo}</Link>
          </h2>
          <p className={styles.contexto}>{contexto}</p>
        </div>
        <Badge tono={estado.tono}>{estado.texto}</Badge>
      </header>
      {tutoria.motivo && <p className={styles.motivo}>{tutoria.motivo}</p>}
      <footer className={styles.pie}>
        <span>{ORIGEN_TUTORIA[tutoria.origen] ?? 'Tutoría'}</span>
        <span>{formatearFechaHora(tutoria.created_at)}</span>
        <PlazoTexto
          fechaLimite={tutoria.fecha_limite}
          estado={tutoria.estado}
          resaltar={resaltarPlazo}
        />
      </footer>
    </article>
  );
}
```

```css
/* TarjetaTutoria.module.css (reglas clave) */
.tarjeta {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: var(--esp-3);
  padding: var(--esp-4) var(--esp-5);
  border: 1px solid var(--borde);
  border-left-width: 4px;
  border-radius: var(--radio-panel);
  background: var(--hoja);
  transition: border-color var(--dur-rapida) var(--ease-salida);
}
.tarjeta:hover { border-color: var(--cobalto); }
.lomo_aviso { border-left-color: var(--aviso); }
.lomo_info { border-left-color: var(--cobalto); }
.lomo_ia { border-left-color: var(--ia); }
.lomo_ok { border-left-color: var(--ok); }
.lomo_peligro { border-left-color: var(--peligro); }
.lomo_neutral { border-left-color: var(--borde-fuerte); }
.cabecera { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--esp-3); }
.titulo { font-family: var(--fuente-display); font-weight: 400; font-size: 1.5rem; line-height: 1.15; }
.enlace { color: var(--tinta); text-decoration: none; }
.enlace::after { content: ''; position: absolute; inset: 0; border-radius: var(--radio-panel); }
.enlace:focus-visible { outline: none; }
.enlace:focus-visible::after { outline: 2px solid var(--foco); outline-offset: 2px; }
.tarjeta:hover .enlace { color: var(--cobalto-texto); }
.contexto { margin-top: var(--esp-1); font-size: var(--texto-sm); color: var(--tinta-suave); }
.motivo { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; color: var(--tinta); }
.pie { display: flex; flex-wrap: wrap; align-items: center; gap: var(--esp-2) var(--esp-4); font-size: var(--texto-sm); color: var(--tinta-suave); }
```

#### 7.15.4 TarjetaReporte

Muestra el informe generado al cerrar la tutoría. El texto de la IA se renderiza como texto plano con `white-space: pre-wrap`; nunca se interpreta como HTML ni Markdown. El estudiante lo ve al final del chat (peak-end); el profesor lo ve en el detalle con el botón para marcarlo como leído.

```jsx
// client/src/components/dominio/TarjetaReporte.jsx
import { Alert } from '../ui/Alert.jsx';
import { Badge } from '../ui/Badge.jsx';
import { Button } from '../ui/Button.jsx';
import { formatearFechaHora } from '../../services/formato.js';
import { NIVEL_COMPRENSION, etiquetaDe } from './etiquetas.js';
import styles from './TarjetaReporte.module.css';

export function TarjetaReporte({
  reporte,
  onMarcarLeido,
  marcando = false,
  mostrarLectura = false,
}) {
  if (!reporte) return null;
  const nivel = etiquetaDe(NIVEL_COMPRENSION, reporte.nivel_comprension);
  const puntos = Array.isArray(reporte.puntos_debiles) ? reporte.puntos_debiles : [];

  return (
    <article className={styles.reporte} aria-labelledby={`reporte-${reporte.id}`}>
      <header className={styles.cabecera}>
        <div>
          <p className={styles.antetitulo}>Informe de la tutoría</p>
          <h2 id={`reporte-${reporte.id}`} className={styles.titulo}>
            Resumen de la conversación
          </h2>
        </div>
        <Badge tono={nivel.tono}>{nivel.texto}</Badge>
      </header>

      <section className={styles.bloque}>
        <h3 className={styles.subtitulo}>Resumen</h3>
        <p className={styles.parrafo}>{reporte.resumen_ejecutivo}</p>
      </section>

      {puntos.length > 0 && (
        <section className={styles.bloque}>
          <h3 className={styles.subtitulo}>Puntos por reforzar</h3>
          <ul className={styles.lista}>
            {puntos.map((punto, indice) => (
              <li key={`${punto.tema}-${indice}`}>
                <strong>{punto.tema}</strong>
                <span>{punto.detalle}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={styles.bloque}>
        <h3 className={styles.subtitulo}>Recomendaciones</h3>
        <p className={styles.parrafo}>{reporte.recomendaciones}</p>
      </section>

      {reporte.requiere_alerta && (
        <Alert tono="aviso" titulo="El docente recibirá una alerta de seguimiento.">
          El informe indica que conviene acompañar este tema en clase.
        </Alert>
      )}

      <footer className={styles.pie}>
        <span className={styles.meta}>{formatearFechaHora(reporte.created_at)}</span>
        {mostrarLectura &&
          (reporte.leido_por_profesor ? (
            <Badge tono="ok">Leído</Badge>
          ) : (
            <Button variante="secondary" tamano="sm" onClick={onMarcarLeido} cargando={marcando}>
              Marcar como leído
            </Button>
          ))}
      </footer>
    </article>
  );
}
```

```css
/* TarjetaReporte.module.css (reglas clave) */
.reporte { display: flex; flex-direction: column; gap: var(--esp-5); padding: var(--esp-5); border: 1px solid var(--ia-borde); border-left: 4px solid var(--ia); border-radius: var(--radio-panel); background: var(--hoja); }
.cabecera { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: var(--esp-3); }
.antetitulo { font-size: var(--texto-sm); font-weight: 600; color: var(--ia); }
.titulo { margin-top: var(--esp-1); font-family: var(--fuente-display); font-weight: 400; font-size: var(--display-sm); line-height: 1.1; }
.bloque { display: flex; flex-direction: column; gap: var(--esp-2); }
.subtitulo { font-size: var(--texto-sm); font-weight: 700; color: var(--tinta-suave); }
.parrafo { max-width: var(--ancho-lectura); white-space: pre-wrap; overflow-wrap: anywhere; }
.lista { display: flex; flex-direction: column; gap: var(--esp-3); }
.lista li { display: flex; flex-direction: column; gap: 2px; padding-left: var(--esp-3); border-left: 2px solid var(--ia-borde); }
.lista span { color: var(--tinta-suave); }
.pie { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--esp-3); padding-top: var(--esp-4); border-top: 1px solid var(--borde); }
.meta { font-size: var(--texto-sm); color: var(--tinta-suave); }
```

#### 7.15.5 ItemAlerta

```jsx
// client/src/components/dominio/ItemAlerta.jsx
import { Link } from 'react-router';
import { Badge } from '../ui/Badge.jsx';
import { Button } from '../ui/Button.jsx';
import { formatearFechaHora } from '../../services/formato.js';
import { SEVERIDAD_ALERTA, TIPO_ALERTA, etiquetaDe } from './etiquetas.js';
import styles from './ItemAlerta.module.css';

const LOMO = { alta: 'peligro', media: 'aviso', baja: 'neutral' };

export function ItemAlerta({ alerta, onMarcarLeida, marcando = false }) {
  const severidad = etiquetaDe(SEVERIDAD_ALERTA, alerta.severidad);

  return (
    <article
      className={[
        styles.item,
        styles[`lomo_${LOMO[alerta.severidad] ?? 'neutral'}`],
        alerta.leida ? styles.leida : '',
      ].filter(Boolean).join(' ')}
    >
      <header className={styles.cabecera}>
        <div className={styles.etiquetas}>
          <Badge tono={severidad.tono}>{severidad.texto}</Badge>
          <span className={styles.tipo}>{TIPO_ALERTA[alerta.tipo] ?? 'Alerta académica'}</span>
        </div>
        <time className={styles.fecha} dateTime={alerta.created_at}>
          {formatearFechaHora(alerta.created_at)}
        </time>
      </header>
      <p className={styles.mensaje}>{alerta.mensaje}</p>
      <footer className={styles.pie}>
        {alerta.tutoria_id && (
          <Link to={`/profesor/tutorias/${alerta.tutoria_id}`} className={styles.enlace}>
            Ver tutoría relacionada
          </Link>
        )}
        {alerta.leida ? (
          <span className={styles.leidaTexto}>
            Leída{alerta.leida_en ? ` el ${formatearFechaHora(alerta.leida_en)}` : ''}
          </span>
        ) : (
          <Button
            variante="secondary"
            tamano="sm"
            onClick={() => onMarcarLeida(alerta.id)}
            cargando={marcando}
          >
            Marcar como leída
          </Button>
        )}
      </footer>
    </article>
  );
}
```

```css
/* ItemAlerta.module.css (reglas clave) */
.item { display: flex; flex-direction: column; gap: var(--esp-3); padding: var(--esp-4) var(--esp-5); border: 1px solid var(--borde); border-left: 4px solid var(--borde-fuerte); border-radius: var(--radio-panel); background: var(--hoja); }
.lomo_alta { border-left-color: var(--peligro); }
.lomo_media { border-left-color: var(--aviso); }
.lomo_baja { border-left-color: var(--borde-fuerte); }
.leida { background: var(--hoja-hundida); }
.leida .mensaje { color: var(--tinta-suave); }
.cabecera, .pie { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--esp-3); }
.etiquetas { display: flex; flex-wrap: wrap; align-items: center; gap: var(--esp-2); }
.tipo { font-size: var(--texto-sm); font-weight: 600; color: var(--tinta-suave); }
.fecha { font-size: var(--texto-xs); color: var(--tinta-suave); font-variant-numeric: tabular-nums; }
.mensaje { max-width: var(--ancho-lectura); white-space: pre-wrap; overflow-wrap: anywhere; }
.enlace { font-size: var(--texto-sm); font-weight: 600; }
.leidaTexto { font-size: var(--texto-sm); color: var(--tinta-suave); }
```

#### 7.15.6 CeldaNota y ControlAsistencia

`CeldaNota` es controlada: el texto vive en la página para poder comparar contra el valor original y construir el lote de cambios. Acepta coma o punto decimal; la página valida rango (0 a `nota_maxima`), que una nota ya guardada no quede vacía y que el valor sea numérico. El error se muestra con borde rojo, `aria-invalid` y un texto para lectores; la página además muestra un resumen de errores antes de guardar.

```jsx
// client/src/components/dominio/CeldaNota.jsx
import { useId } from 'react';
import styles from './CeldaNota.module.css';

export function CeldaNota({ valor, onCambiar, onBlur, etiqueta, error, disabled = false }) {
  const errorId = useId();
  return (
    <span className={styles.envoltura}>
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        className={[styles.celda, error ? styles.error : ''].filter(Boolean).join(' ')}
        value={valor ?? ''}
        onChange={(evento) => onCambiar(evento.target.value)}
        onBlur={onBlur}
        aria-label={etiqueta}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        title={error || undefined}
        placeholder="—"
        maxLength={8}
        disabled={disabled}
      />
      {error && <span id={errorId} className="solo-lectores">{error}</span>}
    </span>
  );
}
```

```css
/* CeldaNota.module.css (reglas clave) */
.envoltura { display: inline-flex; }
.celda {
  width: 84px;
  min-height: 40px;
  padding: 0 var(--esp-2);
  border: 1px solid transparent;
  border-radius: var(--radio-control);
  background: transparent;
  color: var(--tinta);
  font-variant-numeric: tabular-nums;
  text-align: right;
  transition: border-color var(--dur-instantanea) var(--ease-salida), background-color var(--dur-instantanea) var(--ease-salida);
}
.celda:hover:not(:disabled) { border-color: var(--borde-fuerte); background: var(--hoja); }
.celda:focus-visible { outline: 2px solid var(--foco); outline-offset: 1px; border-color: var(--cobalto); background: var(--hoja); }
.celda::placeholder { color: var(--tinta-tenue); }
.error { border-color: var(--peligro); background: var(--peligro-bg); }
.celda:disabled { color: var(--tinta-tenue); cursor: not-allowed; }
@media (pointer: coarse) { .celda { min-height: 44px; width: 92px; } }
```

`ControlAsistencia` usa radios nativos ocultos dentro de etiquetas: una sola parada de tabulación por estudiante, flechas para cambiar de estado y clic en toda la etiqueta. El estado activo se distingue por color, fondo y peso; nunca solo por color.

```jsx
// client/src/components/dominio/ControlAsistencia.jsx
import { useId } from 'react';
import styles from './ControlAsistencia.module.css';

const OPCIONES = [
  { valor: 'presente', texto: 'Presente' },
  { valor: 'ausente', texto: 'Ausente' },
  { valor: 'justificado', texto: 'Justificado' },
];

export function ControlAsistencia({ valor, onCambiar, etiqueta, disabled = false }) {
  const nombre = useId();
  return (
    <fieldset className={styles.grupo} disabled={disabled}>
      <legend className="solo-lectores">Asistencia de {etiqueta}</legend>
      <div className={styles.opciones}>
        {OPCIONES.map((opcion) => (
          <label
            key={opcion.valor}
            className={[
              styles.opcion,
              styles[opcion.valor],
              valor === opcion.valor ? styles.activa : '',
            ].filter(Boolean).join(' ')}
          >
            <input
              type="radio"
              name={nombre}
              value={opcion.valor}
              checked={valor === opcion.valor}
              onChange={() => onCambiar(opcion.valor)}
              className="solo-lectores"
            />
            <span>{opcion.texto}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
```

```css
/* ControlAsistencia.module.css (reglas clave) */
.grupo { min-width: 0; margin: 0; padding: 0; border: 0; }
.opciones { display: inline-flex; border: 1px solid var(--borde-fuerte); border-radius: var(--radio-control); background: var(--hoja); overflow: hidden; }
.opcion { position: relative; display: inline-flex; align-items: center; justify-content: center; min-height: 40px; padding: 0 var(--esp-3); color: var(--tinta-suave); font-size: var(--texto-sm); font-weight: 500; white-space: nowrap; cursor: pointer; transition: background-color var(--dur-instantanea) var(--ease-salida), color var(--dur-instantanea) var(--ease-salida); }
.opcion + .opcion { border-left: 1px solid var(--borde); }
.opcion:hover { background: var(--hoja-hundida); }
.opcion:has(input:focus-visible) { outline: 2px solid var(--foco); outline-offset: -2px; z-index: 1; }
.activa { font-weight: 700; }
.presente.activa { background: var(--ok-bg); color: var(--ok); }
.ausente.activa { background: var(--peligro-bg); color: var(--peligro); }
.justificado.activa { background: var(--aviso-bg); color: var(--aviso); }
@media (pointer: coarse) { .opcion { min-height: 44px; } }
```

#### 7.15.7 BurbujaChat y CampoMensaje

`BurbujaChat` renderiza un `<li>` dentro de la lista de mensajes. Los mensajes del sistema van centrados y sin burbuja; los del estudiante a la derecha con borde neutro; los de la IA a la izquierda con fondo y lomo violeta, siempre etiquetados “Tutora IA” (el color no es el único indicador). El contenido usa `white-space: pre-wrap` y `overflow-wrap: anywhere`; no se interpreta Markdown ni HTML.

```jsx
// client/src/components/dominio/BurbujaChat.jsx
import { formatearHora } from '../../services/formato.js';
import styles from './BurbujaChat.module.css';

export function BurbujaChat({ mensaje }) {
  if (mensaje.emisor === 'sistema') {
    return (
      <li className={styles.sistema}>
        <p>{mensaje.contenido}</p>
        <time dateTime={mensaje.created_at}>{formatearHora(mensaje.created_at)}</time>
      </li>
    );
  }

  const esEstudiante = mensaje.emisor === 'estudiante';
  return (
    <li className={[styles.burbuja, esEstudiante ? styles.estudiante : styles.ia].join(' ')}>
      {!esEstudiante && <span className={styles.autor}>Tutora IA</span>}
      <p className={styles.contenido}>{mensaje.contenido}</p>
      <time className={styles.hora} dateTime={mensaje.created_at}>
        {mensaje.enviando ? 'Enviando…' : formatearHora(mensaje.created_at)}
      </time>
    </li>
  );
}
```

```css
/* BurbujaChat.module.css: las reglas base de .burbuja, .estudiante y .ia están en §6.4.6 */
.autor { font-size: var(--texto-xs); font-weight: 700; color: var(--ia); }
.contenido { white-space: pre-wrap; overflow-wrap: anywhere; }
.hora { display: block; margin-top: var(--esp-1); font-size: var(--texto-xs); color: var(--tinta-suave); font-variant-numeric: tabular-nums; }
.estudiante .hora { text-align: right; }
.sistema { align-self: center; max-width: 80%; text-align: center; font-size: var(--texto-sm); color: var(--tinta-suave); }
.sistema time { display: block; margin-top: 2px; font-size: var(--texto-xs); }
```

`CampoMensaje` es el único compositor del chat. `Enter` envía solo en dispositivos de puntero fino y sin `Shift`; en táctil se usa el botón. Mientras se espera la respuesta de la IA se muestra el indicador de escritura y el campo se bloquea. Si `onEnviar` devuelve `false`, el texto se restaura íntegro y el foco vuelve al campo; si lanza, se comporta igual. El contador de caracteres es visible y el límite de 2000 coincide con el backend.

```jsx
// client/src/components/dominio/CampoMensaje.jsx
import { useId, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import { Button } from '../ui/Button.jsx';
import styles from './CampoMensaje.module.css';

const MAXIMO = 2000;

export function CampoMensaje({ onEnviar, deshabilitado = false, restantes = null, maximo = MAXIMO }) {
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const areaRef = useRef(null);
  const campoId = useId();
  const ayudaId = useId();
  const bloqueado = deshabilitado || enviando;

  async function enviar() {
    const limpio = texto.trim();
    if (!limpio || bloqueado) return;
    setEnviando(true);
    setTexto('');
    let resultado;
    try {
      resultado = await onEnviar(limpio);
    } catch {
      resultado = false;
    }
    if (resultado === false) {
      setTexto(limpio);
      areaRef.current?.focus();
    }
    setEnviando(false);
  }

  function manejarTecla(evento) {
    if (evento.key !== 'Enter' || evento.shiftKey || evento.nativeEvent.isComposing) return;
    if (!window.matchMedia('(pointer: fine)').matches) return;
    evento.preventDefault();
    enviar();
  }

  return (
    <form
      className={styles.formulario}
      onSubmit={(evento) => {
        evento.preventDefault();
        enviar();
      }}
    >
      <label htmlFor={campoId} className="solo-lectores">
        Escribe tu mensaje a la tutora
      </label>
      <textarea
        ref={areaRef}
        id={campoId}
        className={styles.area}
        value={texto}
        onChange={(evento) => setTexto(evento.target.value.slice(0, maximo))}
        onKeyDown={manejarTecla}
        placeholder={deshabilitado ? 'La conversación está cerrada' : 'Escribe tu pregunta'}
        rows={1}
        maxLength={maximo}
        disabled={bloqueado}
        aria-describedby={ayudaId}
        enterKeyHint="send"
      />
      <div className={styles.pie}>
        <p id={ayudaId} className={styles.ayuda}>
          {restantes != null && `Quedan ${restantes} mensajes en esta tutoría. `}
          <span className={styles.atajo}>Enter envía. Shift+Enter agrega una línea.</span>
        </p>
        <span className={styles.contador} aria-hidden="true">
          {texto.length}/{maximo}
        </span>
        <Button
          type="submit"
          iconoDerecha={Send}
          cargando={enviando}
          disabled={deshabilitado || !texto.trim()}
        >
          Enviar
        </Button>
      </div>
    </form>
  );
}
```

```css
/* CampoMensaje.module.css (reglas clave) */
.formulario { display: grid; gap: var(--esp-2); padding: var(--esp-3); border: 1px solid var(--borde-fuerte); border-radius: var(--radio-panel); background: var(--hoja); transition: border-color var(--dur-instantanea) var(--ease-salida); }
.formulario:focus-within { border-color: var(--cobalto); box-shadow: 0 0 0 1px var(--cobalto); }
.area { width: 100%; min-height: 24px; max-height: 160px; padding: 0; border: 0; outline: none; background: transparent; line-height: 1.5; resize: none; field-sizing: content; }
.area:disabled { color: var(--tinta-tenue); cursor: not-allowed; }
@supports not (field-sizing: content) { .area { min-height: 48px; } }
.pie { display: flex; flex-wrap: wrap; align-items: center; gap: var(--esp-2); }
.ayuda { flex: 1 1 220px; font-size: var(--texto-xs); color: var(--tinta-suave); }
.contador { font-size: var(--texto-xs); color: var(--tinta-suave); font-variant-numeric: tabular-nums; }
@media (pointer: coarse) { .atajo { display: none; } }
```

### 7.16 Composiciones de página

Dos piezas tienen suficiente lógica de dominio como para vivir fuera de la página, pero se especifican aquí de forma compacta porque su estructura depende de los componentes anteriores.

**`HojaNotas`** (`components/dominio/HojaNotas.jsx`) es la matriz editable de un corte:

| Prop | Tipo | Nota |
|---|---|---|
| `materia` | `{ id, codigo, nombre, escala_maxima, nota_aprobatoria }` | Encabezado y umbrales |
| `corte` | `{ id, numero_corte, nombre_corte, ponderacion_corte }` | Corte activo |
| `evaluaciones` | `[{ id, titulo, ponderacion, nota_maxima }]` | Columnas de la matriz |
| `estudiantes` | filas de `GET .../notas` | Incluye `evaluaciones` con `calificacion_obtenida`, `nota_corte`, `completa`, `evaluaciones_calificadas` |
| `valores` | `Record<string, string>` | Clave `${inscripcion_id}:${evaluacion_id}` |
| `errores` | `Record<string, string>` | Mismos ids; mensaje por celda |
| `onCambiar` / `onBlur` | `(clave, valor) => void` | La página actualiza el borrador y valida |
| `onDescargarPlantilla` / `onImportar` | `() => void` / `(File) => void` | Descarga blob e importación |

Composición: `Tabla` con primera columna “Estudiante” (nombre y cédula), una columna por evaluación con encabezado de dos líneas (“Parcial 1” y “30%, sobre 20”), celdas `CeldaNota`, y última columna “Nota del corte” con la cifra del servidor y `ProgressBar` (umbral `nota_aprobatoria` de la materia). Si el estudiante no tiene ninguna nota en el corte, la última columna dice “Sin notas”. Si la evaluación no tiene nota, la celda queda vacía con placeholder “—”. Bajo la tabla, `BarraGuardado` con `pendientes` igual al número de celdas modificadas.

**`EditorProgramacion`** (`components/dominio/EditorProgramacion.jsx`) es el editor de 4 cortes que comparten el profesor (`?tab=programacion`) y el admin (`/admin/materias/:id/programacion`):

- Recibe `materiaId`, `programacionInicial`, `onGuardada` y `soloLectura` (no se usa en MVP, queda para admin si se decide).
- Estado local: `cortes` (4), `abierto` (número de corte expandido), `sucio`.
- Cada corte es un acordeón (§6.4.5) con `nombre_corte`, `ponderacion_corte`, lista ordenable de temas (título, descripción opcional, `orden`) y lista de evaluaciones (título, ponderación, `nota_maxima`, `tema_ids` restringidos a los temas del mismo corte).
- Indicadores en vivo: suma de ponderaciones de cortes (debe ser 100) y suma de ponderaciones de evaluaciones por corte (debe ser 100). Si no cuadran, el botón de guardar queda deshabilitado y se explica cuánto falta (“Faltan 10 puntos para llegar a 100.”).
- Barra de herramientas: “Descargar plantilla”, `FileDropzone` para importar `.xlsx` (POST multipart y recarga de la programación) y `BarraGuardado` con “Guardar programación”.
- Errores de `VALIDACION`: se mapean por `path` (`cortes[1].evaluaciones.ponderacion`) al corte y a la sección correspondiente, y se muestran como `Alert` dentro del acordeón. Errores `CORTE_CON_DEPENDENCIAS` o `EVALUACION_CON_CALIFICACIONES` se muestran como `Alert` de peligro arriba de la barra.
- Sin programación: estado vacío con dos acciones: “Crear programación inicial” (crea 4 cortes con ponderación 25 y una evaluación “Evaluación 1” de ponderación 100 y nota máxima 20 en cada uno, una base válida para editar) e “Importar plantilla”.

---

## 8. Datos, API y estado del servidor

### 8.1 Capa HTTP: `services/api.js`

Es el único archivo que conoce la URL base, el token, el formato `{ ok, data, error }` y los códigos HTTP. Devuelve directamente `data` cuando la respuesta es correcta y lanza `ApiError` cuando no. El token se guarda en `localStorage` bajo la clave `tutoria.token`; ante un `401` en una petición autenticada se invoca el manejador registrado por `AuthContext` para cerrar la sesión y dejar que `RequireAuth` redirija.

```js
// client/src/services/api.js
const BASE = (import.meta.env.VITE_API_URL ?? '/api').replace(/\/$/, '');
const CLAVE_TOKEN = 'tutoria.token';

export class ApiError extends Error {
  constructor({ status = 0, code = 'ERROR_INTERNO', message = 'No pudimos completar la solicitud.', details } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let alParExpirarSesion = null;

export function configurarExpiracionSesion(manejador) {
  alParExpirarSesion = manejador;
}

export function obtenerToken() {
  try {
    return localStorage.getItem(CLAVE_TOKEN);
  } catch {
    return null;
  }
}

export function guardarToken(token) {
  try {
    if (token) localStorage.setItem(CLAVE_TOKEN, token);
    else localStorage.removeItem(CLAVE_TOKEN);
  } catch {
    // Si el navegador bloquea el almacenamiento, la sesión dura lo que la pestaña.
  }
}

export function construirQuery(parametros = {}) {
  const busqueda = new URLSearchParams();
  for (const [clave, valor] of Object.entries(parametros)) {
    if (valor === undefined || valor === null || valor === '') continue;
    busqueda.set(clave, String(valor));
  }
  const texto = busqueda.toString();
  return texto ? `?${texto}` : '';
}

export async function solicitar(
  ruta,
  { metodo = 'GET', body, auth = true, signal, headers: cabeceras } = {},
) {
  const headers = new Headers(cabeceras);
  headers.set('Accept', 'application/json');
  if (auth) {
    const token = obtenerToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
  }

  let cuerpo;
  if (body instanceof FormData) {
    // El navegador agrega el boundary de multipart; no fijar Content-Type.
    cuerpo = body;
  } else if (body !== undefined) {
    headers.set('Content-Type', 'application/json');
    cuerpo = JSON.stringify(body);
  }

  let respuesta;
  try {
    respuesta = await fetch(`${BASE}${ruta}`, { method: metodo, headers, body: cuerpo, signal });
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw new ApiError({
      status: 0,
      code: 'SIN_CONEXION',
      message: 'No pudimos conectarnos con el servidor.',
    });
  }

  let payload = null;
  const tipo = respuesta.headers.get('content-type') ?? '';
  if (tipo.includes('application/json')) {
    try {
      payload = await respuesta.json();
    } catch {
      payload = null;
    }
  }

  if (respuesta.status === 401 && auth) {
    alParExpirarSesion?.();
  }

  if (!respuesta.ok || payload?.ok === false) {
    const error = payload?.error;
    let code = error?.code;
    if (!code && respuesta.status === 401) code = 'NO_AUTENTICADO';
    // Vercel corta el cuerpo de la función en ~4,5 MB antes de llegar a Express: 413 sin JSON.
    if (!code && respuesta.status === 413) code = 'ARCHIVO_INVALIDO';
    throw new ApiError({
      status: respuesta.status,
      code: code ?? 'ERROR_INTERNO',
      message: error?.message ?? 'No pudimos completar la solicitud.',
      details: error?.details,
    });
  }

  if (payload && typeof payload === 'object' && 'ok' in payload) return payload.data;
  return payload;
}

function nombreDesdeCabecera(cabecera, respaldo) {
  if (!cabecera) return respaldo;
  const coincidencia = /filename\*?=(?:UTF-8''|")?([^";]+)/i.exec(cabecera);
  if (!coincidencia) return respaldo;
  const nombre = coincidencia[1].replace(/"/g, '').trim();
  try {
    return decodeURIComponent(nombre);
  } catch {
    return nombre;
  }
}

export async function descargar(ruta, { signal } = {}) {
  const headers = new Headers({ Accept: 'application/octet-stream' });
  const token = obtenerToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);

  let respuesta;
  try {
    respuesta = await fetch(`${BASE}${ruta}`, { headers, signal });
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw new ApiError({ status: 0, code: 'SIN_CONEXION', message: 'No pudimos conectarnos con el servidor.' });
  }

  if (!respuesta.ok) {
    let payload = null;
    try {
      payload = await respuesta.json();
    } catch {
      payload = null;
    }
    if (respuesta.status === 401) alParExpirarSesion?.();
    throw new ApiError({
      status: respuesta.status,
      code: payload?.error?.code ?? 'ERROR_INTERNO',
      message: payload?.error?.message ?? 'No pudimos descargar el archivo.',
      details: payload?.error?.details,
    });
  }

  const blob = await respuesta.blob();
  const nombre = nombreDesdeCabecera(
    respuesta.headers.get('content-disposition'),
    'descarga.xlsx',
  );
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
  return nombre;
}

function archivoMultipart(archivo) {
  const formulario = new FormData();
  formulario.append('archivo', archivo);
  return formulario;
}

export const api = {
  auth: {
    login: (datos) => solicitar('/auth/login', { metodo: 'POST', body: datos, auth: false }),
    activar: (datos) => solicitar('/auth/activar', { metodo: 'POST', body: datos, auth: false }),
    me: (opciones) => solicitar('/auth/me', opciones),
  },
  usuarios: {
    listar: (filtros = {}, opciones = {}) => solicitar(`/usuarios${construirQuery(filtros)}`, opciones),
    crear: (datos) => solicitar('/usuarios', { metodo: 'POST', body: datos }),
    actualizar: (id, datos) => solicitar(`/usuarios/${id}`, { metodo: 'PATCH', body: datos }),
  },
  materias: {
    listar: (opciones) => solicitar('/materias', opciones),
    obtener: (id, opciones) => solicitar(`/materias/${id}`, opciones),
    crear: (datos) => solicitar('/materias', { metodo: 'POST', body: datos }),
    actualizar: (id, datos) => solicitar(`/materias/${id}`, { metodo: 'PATCH', body: datos }),
    eliminar: (id) => solicitar(`/materias/${id}`, { metodo: 'DELETE' }),
    estudiantes: (id, opciones) => solicitar(`/materias/${id}/estudiantes`, opciones),
    inscribir: (id, datos) => solicitar(`/materias/${id}/inscripciones`, { metodo: 'POST', body: datos }),
    evaluarRiesgo: (id) => solicitar(`/materias/${id}/evaluar-riesgo`, { metodo: 'POST' }),
  },
  programacion: {
    obtener: (materiaId, opciones) => solicitar(`/materias/${materiaId}/programacion`, opciones),
    guardar: (materiaId, programacion) =>
      solicitar(`/materias/${materiaId}/programacion`, { metodo: 'PUT', body: programacion }),
    descargarPlantilla: (materiaId, opciones) =>
      descargar(`/materias/${materiaId}/plantillas/programacion`, opciones),
    importar: (materiaId, archivo) =>
      solicitar(`/materias/${materiaId}/importar/programacion`, {
        metodo: 'POST',
        body: archivoMultipart(archivo),
      }),
  },
  notas: {
    obtener: (materiaId, corteId, opciones) =>
      solicitar(`/materias/${materiaId}/cortes/${corteId}/notas`, opciones),
    guardar: (materiaId, corteId, items) =>
      solicitar(`/materias/${materiaId}/cortes/${corteId}/notas`, { metodo: 'PUT', body: { items } }),
    descargarPlantilla: (materiaId, corteId, opciones) =>
      descargar(`/materias/${materiaId}/cortes/${corteId}/plantilla-notas`, opciones),
    importar: (materiaId, corteId, archivo) =>
      solicitar(`/materias/${materiaId}/cortes/${corteId}/importar/notas`, {
        metodo: 'POST',
        body: archivoMultipart(archivo),
      }),
  },
  asistencias: {
    listar: (materiaId, filtros = {}, opciones = {}) =>
      solicitar(`/materias/${materiaId}/asistencias${construirQuery(filtros)}`, opciones),
    guardar: (materiaId, items) =>
      solicitar(`/materias/${materiaId}/asistencias`, { metodo: 'PUT', body: { items } }),
    descargarPlantilla: (materiaId, opciones) =>
      descargar(`/materias/${materiaId}/plantilla-asistencia`, opciones),
    importar: (materiaId, archivo) =>
      solicitar(`/materias/${materiaId}/importar/asistencia`, {
        metodo: 'POST',
        body: archivoMultipart(archivo),
      }),
  },
  estudiante: {
    misNotas: (materiaId, opciones) =>
      solicitar(`/estudiante/materias/${materiaId}/notas`, opciones),
  },
  tutorias: {
    listar: (filtros = {}, opciones = {}) => solicitar(`/tutorias${construirQuery(filtros)}`, opciones),
    obtener: (id, opciones) => solicitar(`/tutorias/${id}`, opciones),
    crear: (datos) => solicitar('/tutorias', { metodo: 'POST', body: datos }),
    solicitar: (datos) => solicitar('/tutorias/solicitud', { metodo: 'POST', body: datos }),
    aprobar: (id, datos = {}) => solicitar(`/tutorias/${id}/aprobar`, { metodo: 'PATCH', body: datos }),
    rechazar: (id) => solicitar(`/tutorias/${id}/rechazar`, { metodo: 'PATCH' }),
    enviarMensaje: (id, contenido, { signal } = {}) =>
      solicitar(`/tutorias/${id}/mensajes`, { metodo: 'POST', body: { contenido }, signal }),
    cerrar: (id) => solicitar(`/tutorias/${id}/cerrar`, { metodo: 'POST' }),
    reporte: (id, opciones) => solicitar(`/tutorias/${id}/reporte`, opciones),
    marcarReporteLeido: (id) => solicitar(`/tutorias/${id}/reporte/leido`, { metodo: 'PATCH' }),
    subirMaterial: (id, archivo) =>
      solicitar(`/tutorias/${id}/material`, { metodo: 'POST', body: archivoMultipart(archivo) }),
  },
  alertas: {
    listar: (filtros = {}, opciones = {}) => solicitar(`/alertas${construirQuery(filtros)}`, opciones),
    marcarLeida: (id) => solicitar(`/alertas/${id}/leida`, { metodo: 'PATCH' }),
  },
};
```

**Reglas de uso de la capa HTTP:**

- Toda función de `api` recibe opcionalmente `{ signal }` para `GET`; las mutaciones no se abortan al desmontar (el servidor puede haber completado la operación y la UI debe recargar para saber el estado real).
- Los `GET` de una pantalla se hacen con `useResource`; las mutaciones con `useMutation`. Ninguna página llama `fetch` directamente.
- Las descargas usan `descargar()` y no abren una pestaña nueva: el navegador recibe el blob y el nombre sale de `Content-Disposition` (`plantilla-programacion.xlsx`, `plantilla-notas-corte-{corteId}.xlsx`, `plantilla-asistencia.xlsx`).
- Las importaciones y la subida de material usan `FormData` con el campo `archivo`; el wrapper no fija `Content-Type` para que el navegador agregue el boundary. Límite de 5 MB validado también en `FileDropzone`.
- Un `401` en `auth: true` limpia el token y la sesión; un `401` en login o activar (`auth: false`) se muestra como credenciales inválidas o token de activación, no como sesión expirada.
- `construirQuery` omite `null`, `undefined` y cadenas vacías; los booleanos se envían como `true`/`false` (el backend los espera así en `leida`).

### 8.2 Hooks de datos

```js
// client/src/hooks/useResource.js
import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Carga un recurso con cancelación. `dependencias` es el contrato explícito de recarga:
 * la función `cargar` puede cambiar en cada render sin disparar un bucle.
 */
export function useResource(cargar, dependencias = [], { habilitado = true } = {}) {
  const [estado, setEstado] = useState({ data: null, cargando: habilitado, error: null });
  const [version, setVersion] = useState(0);
  const cargarRef = useRef(cargar);
  cargarRef.current = cargar;

  useEffect(() => {
    if (!habilitado) {
      setEstado({ data: null, cargando: false, error: null });
      return undefined;
    }
    const control = new AbortController();
    let activo = true;
    setEstado((previo) => ({ ...previo, cargando: true, error: null }));

    Promise.resolve(cargarRef.current(control.signal))
      .then((data) => {
        if (activo) setEstado({ data, cargando: false, error: null });
      })
      .catch((error) => {
        if (!activo || error?.name === 'AbortError') return;
        setEstado((previo) => ({ ...previo, cargando: false, error }));
      });

    return () => {
      activo = false;
      control.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dependencias declaradas por la página
  }, [...dependencias, habilitado, version]);

  const recargar = useCallback(() => setVersion((actual) => actual + 1), []);

  const setData = useCallback((actualizador) => {
    setEstado((previo) => ({
      ...previo,
      data: typeof actualizador === 'function' ? actualizador(previo.data) : actualizador,
    }));
  }, []);

  return { ...estado, recargar, setData };
}
```

```js
// client/src/hooks/useMutation.js
import { useCallback, useRef, useState } from 'react';

export function useMutation(fn) {
  const [estado, setEstado] = useState({ cargando: false, error: null });
  const fnRef = useRef(fn);
  fnRef.current = fn;

  const ejecutar = useCallback(async (...args) => {
    setEstado({ cargando: true, error: null });
    try {
      const data = await fnRef.current(...args);
      setEstado({ cargando: false, error: null });
      return { ok: true, data };
    } catch (error) {
      setEstado({ cargando: false, error });
      return { ok: false, error };
    }
  }, []);

  const limpiarError = useCallback(() => setEstado((previo) => ({ ...previo, error: null })), []);

  return { ...estado, ejecutar, limpiarError };
}
```

`useMutation` nunca lanza hacia la página: devuelve `{ ok, data }` o `{ ok: false, error }`, de modo que cada acción decide si muestra un `Alert` inline, un toast o navega. Las mutaciones concurrentes sobre el mismo recurso se evitan deshabilitando el botón con `cargando`.

```js
// client/src/hooks/useUnsavedChanges.js
import { useEffect } from 'react';

/** Avisa al cerrar o recargar la pestaña si hay cambios sin guardar. */
export function useUnsavedChanges(activo) {
  useEffect(() => {
    if (!activo) return undefined;
    const manejar = (evento) => {
      evento.preventDefault();
      evento.returnValue = '';
    };
    window.addEventListener('beforeunload', manejar);
    return () => window.removeEventListener('beforeunload', manejar);
  }, [activo]);
}
```

> `beforeunload` cubre recarga, cierre de pestaña y salida del sitio. La navegación interna dentro de la SPA no se bloquea en el MVP porque `BrowserRouter` declarativo no ofrece `useBlocker`; la `BarraGuardado` permanece visible y el botón de guardar es la acción primaria. Si se migra a `createBrowserRouter`, se activa `useBlocker` con un `ConfirmDialog` (§18).

```js
// client/src/hooks/useDocumentTitle.js
import { useEffect } from 'react';

export function useDocumentTitle(titulo) {
  useEffect(() => {
    document.title = titulo ? `${titulo} | Tutorías` : 'Tutorías';
  }, [titulo]);
}
```

### 8.3 Errores: `services/codigosError.js`

El backend devuelve códigos estables; algunos mensajes del servidor tienen caracteres mal codificados. Por eso la UI **mapea por `code`** y nunca muestra `error.message` crudo para códigos conocidos. Los detalles de validación (`VALIDACION`) y de importación (`IMPORTACION_INVALIDA`) sí se traducen a mensajes por campo o por fila.

```js
// client/src/services/codigosError.js
export const MENSAJES_ERROR = {
  // Sesión y autenticación
  CREDENCIALES_INVALIDAS: 'La cédula, el correo o la contraseña no son correctos.',
  NO_AUTENTICADO: 'Tu sesión expiró. Inicia sesión de nuevo.',
  TOKEN_INVALIDO: 'Tu sesión expiró. Inicia sesión de nuevo.',
  NO_AUTORIZADO: 'La solicitud no está autorizada.',
  DEMASIADAS_SOLICITUDES: 'Hiciste demasiados intentos. Espera unos minutos antes de volver a intentar.',

  // Activación de cuenta
  NO_EN_NOMINA: 'No encontramos tu cédula en la nómina. Pide a tu profesor que te inscriba antes de activar la cuenta.',
  CUENTA_ACTIVA: 'Esta cuenta ya está activa. Inicia sesión con tu correo y contraseña.',
  CORREO_NO_COINCIDE: 'El correo no coincide con el que registró tu profesor. Usa el mismo correo o pídele que lo corrija.',
  CORREO_EN_USO: 'Ese correo ya está registrado en otra cuenta. Usa otro correo.',
  CUENTA_INACTIVA: 'Tu cuenta aún no está activa. Actívala con tu cédula y correo.',

  // Permisos y reglas generales
  SIN_PERMISO: 'No tienes permiso para hacer esta acción.',
  CAMPO_NO_PERMITIDO: 'No puedes cambiar ese campo.',
  NO_INSCRITO: 'No estás inscrito en esta materia.',
  ROL_INVALIDO: 'El rol seleccionado no es válido.',
  VALIDACION: 'Revisa los datos marcados. Hay campos vacíos o con formato incorrecto.',
  JSON_INVALIDO: 'No pudimos leer los datos enviados. Recarga la página e inténtalo de nuevo.',

  // Materias, inscripciones y programación
  MATERIA_NO_ENCONTRADA: 'No encontramos esta materia. Puede haber sido eliminada.',
  CORTE_NO_ENCONTRADO: 'No encontramos este corte en la materia.',
  INSCRIPCION_DUPLICADA: 'Ese estudiante ya está inscrito en la materia.',
  INSCRIPCION_NO_ENCONTRADA: 'No encontramos la inscripción del estudiante en esta materia.',
  CEDULA_DUPLICADA: 'Ya existe una cuenta con esa cédula.',
  PROFESOR_INVALIDO: 'El docente seleccionado no es válido.',
  CORTE_CON_DEPENDENCIAS: 'No puedes eliminar este corte porque tiene notas, asistencias o tutorías asociadas.',
  EVALUACION_CON_CALIFICACIONES: 'No puedes eliminar esta evaluación porque ya tiene calificaciones.',

  // Notas, asistencia e importaciones
  ARCHIVO_REQUERIDO: 'Selecciona un archivo antes de continuar.',
  ARCHIVO_INVALIDO: 'El archivo no es válido o supera el tamaño permitido.',
  IMPORTACION_INVALIDA: 'El archivo tiene errores. Corrige las filas señaladas y vuelve a importarlo.',
  STORAGE_ERROR: 'No pudimos guardar el archivo. Inténtalo de nuevo en unos minutos.',
  STORAGE_NO_CONFIGURADO: 'El almacenamiento de archivos no está configurado. Avisa al administrador.',

  // Tutorías e IA
  TUTORIA_NO_ENCONTRADA: 'No encontramos esta tutoría o no tienes acceso a ella.',
  SOLICITUD_ACTIVA: 'Ya tienes una solicitud abierta para esta materia. Continúa la conversación en Mis tutorías.',
  TRANSICION_INVALIDA: 'La tutoría cambió de estado. Recarga la página para ver su estado actual.',
  LIMITE_MENSAJES: 'Esta tutoría llegó al límite de 40 mensajes. Finalízala para recibir tu informe.',
  MENSAJES_INSUFICIENTES: 'Primero conversa con la tutora: envía al menos un mensaje antes de finalizar.',
  IA_ERROR: 'La tutora no pudo responder en este momento. Tu mensaje quedó guardado; escríbele de nuevo para reintentar.',
  IA_REPORTE_INVALIDO: 'No pudimos generar un informe válido. La tutoría sigue abierta; vuelve a intentar finalizarla.',
  IA_NO_CONFIGURADA: 'La tutora IA no está configurada en este entorno. Avisa al administrador.',
  REPORTE_NO_ENCONTRADO: 'La tutoría aún no tiene informe.',

  // Alertas y usuarios
  ALERTA_NO_ENCONTRADA: 'No encontramos esta alerta.',
  USUARIO_NO_ENCONTRADO: 'No encontramos este usuario.',
  ESTUDIANTE_NO_ENCONTRADO: 'No encontramos este estudiante.',

  // Conflictos e integridad
  CONFLICTO: 'Ya existe un registro con esos datos.',
  REFERENCIA_INVALIDA: 'El registro está en uso o ya no existe. Recarga la página.',

  // Infraestructura y red
  RUTA_NO_ENCONTRADA: 'La dirección solicitada no existe.',
  ERROR_INTERNO: 'Tuvimos un problema en el servidor. Inténtalo de nuevo en unos minutos.',
  SIN_CONEXION: 'No pudimos conectarnos con el servidor. Revisa tu conexión e inténtalo de nuevo.',
};

const MENSAJE_GENERICO = 'No pudimos completar la acción. Inténtalo de nuevo en unos minutos.';

export function mensajeDeError(error) {
  if (!error) return MENSAJE_GENERICO;
  if (error.name === 'AbortError') return '';
  if (error.code && MENSAJES_ERROR[error.code]) return MENSAJES_ERROR[error.code];
  if (error.status === 0) return MENSAJES_ERROR.SIN_CONEXION;
  return MENSAJE_GENERICO;
}

/**
 * Normaliza los dos formatos de `details` del backend:
 * - validación zod: { path: 'campo.sub', message }
 * - importación xlsx: { hoja, fila, columna, mensaje }
 */
export function detallesDeError(error) {
  const detalles = Array.isArray(error?.details) ? error.details : [];
  return detalles.map((detalle) => {
    if (detalle && typeof detalle === 'object' && 'mensaje' in detalle) {
      return {
        tipo: 'archivo',
        hoja: String(detalle.hoja ?? ''),
        fila: Number(detalle.fila) || 0,
        columna: String(detalle.columna ?? ''),
        mensaje: String(detalle.mensaje ?? ''),
      };
    }
    const ruta = String(detalle?.path ?? '');
    return {
      tipo: 'campo',
      campo: ruta.split('.')[0] || 'general',
      ruta,
      mensaje: String(detalle?.message ?? ''),
    };
  });
}

export function erroresDeCampos(error) {
  const mapa = {};
  for (const detalle of detallesDeError(error)) {
    if (detalle.tipo !== 'campo') continue;
    const clave = detalle.ruta || detalle.campo;
    if (!mapa[clave]) mapa[clave] = detalle.mensaje;
  }
  return mapa;
}

export function mensajeDeCampo(error, campo) {
  const detalle = detallesDeError(error).find(
    (item) => item.tipo === 'campo' && (item.ruta === campo || item.campo === campo),
  );
  return detalle?.mensaje ?? null;
}

export function esErrorDeCampo(error, campo) {
  return Boolean(mensajeDeCampo(error, campo));
}

export function describirDetalleArchivo(detalle) {
  const partes = [];
  if (detalle.hoja) partes.push(`Hoja ${detalle.hoja}`);
  if (detalle.fila > 0) partes.push(`fila ${detalle.fila}`);
  if (detalle.columna) partes.push(`columna ${detalle.columna}`);
  const ubicacion = partes.join(', ');
  return ubicacion ? `${ubicacion}: ${detalle.mensaje}` : detalle.mensaje;
}
```

### 8.4 Formato y validaciones

```js
// client/src/services/formato.js
const formatoNota = new Intl.NumberFormat('es-EC', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const formatoNumero = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 1 });
const formatoFecha = new Intl.DateTimeFormat('es-EC', { day: 'numeric', month: 'short', year: 'numeric' });
const formatoHora = new Intl.DateTimeFormat('es-EC', { hour: 'numeric', minute: '2-digit' });
const formatoFechaHora = new Intl.DateTimeFormat('es-EC', {
  day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit',
});

function parsearFecha(valor) {
  if (valor instanceof Date) return valor;
  if (typeof valor === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    const [anio, mes, dia] = valor.split('-').map(Number);
    return new Date(anio, mes - 1, dia);
  }
  return new Date(valor);
}

export function formatearNota(valor) {
  if (valor === null || valor === undefined || valor === '' || Number.isNaN(Number(valor))) return 'Sin nota';
  return formatoNota.format(Number(valor));
}

export function formatearPorcentaje(valor) {
  if (valor === null || valor === undefined || Number.isNaN(Number(valor))) return 'Sin registros';
  return `${formatoNumero.format(Number(valor))}%`;
}

export function formatearFechaCorta(valor) {
  const fecha = parsearFecha(valor);
  return Number.isNaN(fecha.getTime()) ? '' : formatoFecha.format(fecha);
}

export function formatearFechaHora(valor) {
  const fecha = parsearFecha(valor);
  return Number.isNaN(fecha.getTime()) ? '' : formatoFechaHora.format(fecha);
}

export function formatearHora(valor) {
  const fecha = parsearFecha(valor);
  return Number.isNaN(fecha.getTime()) ? '' : formatoHora.format(fecha);
}

export function fechaLocalISO(fecha = new Date()) {
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

export function diferenciaEnDias(valor) {
  const objetivo = parsearFecha(valor);
  if (Number.isNaN(objetivo.getTime())) return 0;
  const hoy = new Date();
  const inicioObjetivo = Date.UTC(objetivo.getFullYear(), objetivo.getMonth(), objetivo.getDate());
  const inicioHoy = Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  return Math.round((inicioObjetivo - inicioHoy) / 86400000);
}

export function formatearTamano(bytes) {
  const valor = Number(bytes) || 0;
  if (valor < 1024) return `${valor} B`;
  if (valor < 1024 * 1024) return `${formatoNumero.format(valor / 1024)} KB`;
  return `${formatoNumero.format(valor / (1024 * 1024))} MB`;
}
```

> `fechaLocalISO` se usa para el input `type="date"` de asistencia y para `dateTime` de plazos; nunca `toISOString().slice(0, 10)`, que cambia de día según la zona horaria. Las fechas `YYYY-MM-DD` se interpretan como fecha local.

```js
// client/src/services/validaciones.js
export function normalizarNumero(texto) {
  if (typeof texto === 'number') return texto;
  const limpio = String(texto ?? '').trim().replace(',', '.');
  if (limpio === '') return null;
  const numero = Number(limpio);
  return Number.isFinite(numero) ? numero : NaN;
}

export function validarNota(texto, notaMaxima, { obligatoria = false } = {}) {
  const numero = normalizarNumero(texto);
  if (numero === null) return obligatoria ? 'Escribe una calificación.' : null;
  if (Number.isNaN(numero)) return 'Usa solo números. Por ejemplo, 14,5.';
  if (numero < 0) return 'La calificación no puede ser negativa.';
  if (numero > notaMaxima) return `La calificación no puede superar ${notaMaxima}.`;
  return null;
}

export function validarPassword(valor) {
  if (!valor) return 'Escribe una contraseña.';
  if (valor.length < 6) return 'Usa al menos 6 caracteres.';
  if (valor.length > 72) return 'Usa como máximo 72 caracteres.';
  return null;
}

export function esCorreo(valor) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(valor ?? '').trim());
}

export function sumarPonderaciones(lista, campo) {
  return lista.reduce((total, item) => total + (Number(item?.[campo]) || 0), 0);
}

export function esCasi100(valor) {
  return Math.abs(Number(valor) - 100) < 0.01;
}

export function validarSolicitud({ materiaId, temaIds, motivo }) {
  const errores = {};
  if (!materiaId) errores.materia_id = 'Elige una materia.';
  if (!Array.isArray(temaIds) || temaIds.length === 0) errores.tema_ids = 'Selecciona al menos un tema.';
  if (temaIds?.length > 50) errores.tema_ids = 'Selecciona como máximo 50 temas.';
  if (String(motivo ?? '').trim().length > 1000) errores.motivo = 'El motivo no puede superar 1000 caracteres.';
  return errores;
}

/**
 * Devuelve una lista de { campo, mensaje } con las reglas del backend
 * (4 cortes, ponderaciones de cortes y de evaluaciones que suman 100).
 */
export function validarProgramacion(cortes) {
  const errores = [];
  if (!Array.isArray(cortes) || cortes.length !== 4) {
    errores.push({ campo: 'cortes', mensaje: 'La programación debe tener exactamente 4 cortes.' });
    return errores;
  }
  const numeros = cortes.map((corte) => Number(corte.numero_corte));
  if (new Set(numeros).size !== 4 || numeros.some((n) => !Number.isInteger(n) || n < 1 || n > 4)) {
    errores.push({ campo: 'cortes', mensaje: 'Los números de corte deben ser 1, 2, 3 y 4 sin repetirse.' });
  }
  if (!esCasi100(sumarPonderaciones(cortes, 'ponderacion_corte'))) {
    errores.push({ campo: 'cortes.ponderacion_corte', mensaje: 'Las ponderaciones de los 4 cortes deben sumar 100.' });
  }
  cortes.forEach((corte, indiceCorte) => {
    const prefijo = `cortes[${indiceCorte}]`;
    if (!String(corte.nombre_corte ?? '').trim()) {
      errores.push({ campo: `${prefijo}.nombre_corte`, mensaje: `El corte ${corte.numero_corte} necesita un nombre.` });
    }
    if (!(Number(corte.ponderacion_corte) > 0)) {
      errores.push({ campo: `${prefijo}.ponderacion_corte`, mensaje: `La ponderación del corte ${corte.numero_corte} debe ser mayor que 0.` });
    }
    const evaluaciones = corte.evaluaciones ?? [];
    if (evaluaciones.length === 0) {
      errores.push({ campo: `${prefijo}.evaluaciones`, mensaje: `El corte ${corte.numero_corte} necesita al menos una evaluación.` });
    }
    if (!esCasi100(sumarPonderaciones(evaluaciones, 'ponderacion'))) {
      errores.push({
        campo: `${prefijo}.evaluaciones.ponderacion`,
        mensaje: `Las evaluaciones del corte ${corte.numero_corte} deben sumar 100.`,
      });
    }
    evaluaciones.forEach((evaluacion, indiceEvaluacion) => {
      const ruta = `${prefijo}.evaluaciones[${indiceEvaluacion}]`;
      if (!String(evaluacion.titulo ?? '').trim()) {
        errores.push({ campo: `${ruta}.titulo`, mensaje: 'Cada evaluación necesita un título.' });
      }
      if (!(Number(evaluacion.nota_maxima) > 0)) {
        errores.push({ campo: `${ruta}.nota_maxima`, mensaje: 'La nota máxima debe ser mayor que 0.' });
      }
    });
    const ordenes = (corte.temas ?? []).map((tema) => Number(tema.orden));
    if (new Set(ordenes).size !== ordenes.length) {
      errores.push({ campo: `${prefijo}.temas`, mensaje: `El corte ${corte.numero_corte} tiene órdenes de tema repetidos.` });
    }
  });
  return errores;
}
```

### 8.5 Reglas de importación y descarga

| Acción | Endpoint | Campos del archivo | Respuesta que se muestra |
|---|---|---|---|
| Descargar plantilla de programación | `GET /materias/:id/plantillas/programacion` | — | Descarga directa; toast “Descargamos la plantilla de programación.” |
| Importar programación | `POST /materias/:id/importar/programacion` | `archivo` `.xlsx` | Si hay errores `IMPORTACION_INVALIDA`, lista de `hoja/fila/columna/mensaje`; si no, recarga y toast |
| Descargar plantilla de notas | `GET /materias/:id/cortes/:corteId/plantilla-notas` | — | Descarga `plantilla-notas-corte-{corteId}.xlsx` |
| Importar notas | `POST /materias/:id/cortes/:corteId/importar/notas` | `archivo` `.xlsx` | `{ estudiantesProcesados, preCargados, notasActualizadas, riesgo }` en `Alert` de éxito y recarga de la matriz |
| Descargar plantilla de asistencia | `GET /materias/:id/plantilla-asistencia` | — | Descarga `plantilla-asistencia.xlsx` |
| Importar asistencia | `POST /materias/:id/importar/asistencia` | `archivo` `.xlsx` | `{ filasProcesadas, preCargados, asistenciasActualizadas, riesgo }` en `Alert` de éxito y recarga |
| Subir material de tutoría | `POST /tutorias/:id/material` | `archivo` `.pdf`, `.txt` o `.docx` | Recarga el detalle y toast “Material adjunto a la tutoría.” |

Los errores de importación se muestran dentro de un `Alert` de peligro con una lista de hasta 8 filas y un texto “y N errores más” si exceden; el archivo seleccionado se conserva para que el usuario pueda corregirlo y volver a subirlo, o se quita con el botón del `FileDropzone`.

---

## 9. Autenticación, rutas y shell

### 9.1 Arranque de la aplicación

`client/index.html`

```html
<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="theme-color" content="#EEF1F5" />
    <meta name="description" content="Tutorías académicas con acompañamiento de IA." />
    <title>Tutorías</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.jsx"></script>
  </body>
</html>
```

`client/src/main.jsx`

```jsx
import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import '@fontsource-variable/instrument-sans';
import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
```

`client/src/App.jsx`

```jsx
import { BrowserRouter } from 'react-router';
import { AuthProvider } from './context/AuthContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { AppRoutes } from './routes/AppRoutes.jsx';

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
```

### 9.2 Sesión: `context/AuthContext.jsx`

```jsx
// client/src/context/AuthContext.jsx
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, configurarExpiracionSesion, guardarToken, obtenerToken } from '../services/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(null);
  const [cargando, setCargando] = useState(() => Boolean(obtenerToken()));

  const logout = useCallback(() => {
    guardarToken(null);
    setUsuario(null);
  }, []);

  useEffect(() => {
    configurarExpiracionSesion(logout);
    return () => configurarExpiracionSesion(null);
  }, [logout]);

  useEffect(() => {
    if (!obtenerToken()) {
      setCargando(false);
      return undefined;
    }
    let activo = true;
    api.auth
      .me()
      .then((datos) => {
        if (activo) setUsuario(datos);
      })
      .catch(() => {
        if (!activo) return;
        guardarToken(null);
        setUsuario(null);
      })
      .finally(() => {
        if (activo) setCargando(false);
      });
    return () => {
      activo = false;
    };
  }, []);

  const login = useCallback(async (credenciales) => {
    const { token, usuario: datosUsuario } = await api.auth.login(credenciales);
    guardarToken(token);
    setUsuario(datosUsuario);
    return datosUsuario;
  }, []);

  const value = useMemo(
    () => ({ usuario, cargando, login, logout }),
    [usuario, cargando, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const contexto = useContext(AuthContext);
  if (!contexto) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return contexto;
}
```

Comportamiento:

- Al montar con token en `localStorage`, llama `GET /auth/me`; mientras tanto `cargando` es `true` y las rutas muestran un spinner de página completa. Si `me` falla, limpia el token.
- `login` guarda el token y el usuario de la respuesta `{ token, usuario }`; la página navega con `inicioPorRol(usuario.rol)`.
- `logout` limpia token y usuario; `RequireAuth` redirige a `/login`.
- Un `401` en cualquier petición autenticada ejecuta `logout`; la próxima renderización de `RequireAuth` redirige a `/login` con `state={{ motivo: 'sesion-expirada' }}`. No se muestra el mensaje crudo del backend.

### 9.3 Rutas y guardias

`client/src/routes/inicioPorRol.js`

```js
export const INICIO_POR_ROL = {
  admin: '/admin/materias',
  profesor: '/profesor/materias',
  estudiante: '/estudiante/materias',
};

export function inicioPorRol(rol) {
  return INICIO_POR_ROL[rol] ?? '/login';
}
```

`client/src/routes/RequireAuth.jsx`

```jsx
import { Navigate, Outlet, useLocation } from 'react-router';
import { Spinner } from '../components/ui/Spinner.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { inicioPorRol } from './inicioPorRol.js';

export function RequireAuth({ rol }) {
  const { usuario, cargando } = useAuth();
  const ubicacion = useLocation();

  if (cargando) {
    return (
      <div className="cargando-sesion">
        <Spinner etiqueta="Cargando tu sesión" tamano={28} />
      </div>
    );
  }
  if (!usuario) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ desde: `${ubicacion.pathname}${ubicacion.search}`, motivo: 'sesion-expirada' }}
      />
    );
  }
  if (rol && usuario.rol !== rol) {
    return <Navigate to={inicioPorRol(usuario.rol)} replace />;
  }
  return <Outlet />;
}
```

`client/src/routes/SoloPublico.jsx`

```jsx
import { Navigate, Outlet } from 'react-router';
import { Spinner } from '../components/ui/Spinner.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { inicioPorRol } from './inicioPorRol.js';

export function SoloPublico() {
  const { usuario, cargando } = useAuth();
  if (cargando) {
    return (
      <div className="cargando-sesion">
        <Spinner etiqueta="Cargando tu sesión" tamano={28} />
      </div>
    );
  }
  if (usuario) return <Navigate to={inicioPorRol(usuario.rol)} replace />;
  return <Outlet />;
}
```

> En `RequireAuth`, cuando no hay usuario se envía `motivo: 'sesion-expirada'`; en una primera visita sin sesión el login mostrará el aviso de sesión expirada, lo cual es aceptable pero se puede afinar con un estado `habiaToken` en `AuthContext`. Si se prefiere un copy neutral, usar `motivo: 'inicia-sesion'` cuando no había token.

`client/src/routes/AppRoutes.jsx`

```jsx
import { Navigate, Route, Routes } from 'react-router';
import { AppShell } from '../components/layout/AppShell.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { ActivarCuenta } from '../pages/auth/ActivarCuenta.jsx';
import { Login } from '../pages/auth/Login.jsx';
import { Materias as MateriasAdmin } from '../pages/admin/Materias.jsx';
import { ProgramacionMateria } from '../pages/admin/ProgramacionMateria.jsx';
import { Usuarios } from '../pages/admin/Usuarios.jsx';
import { ChatTutoria } from '../pages/estudiante/ChatTutoria.jsx';
import { DetalleMateria } from '../pages/estudiante/DetalleMateria.jsx';
import { MisMaterias as MisMateriasEstudiante } from '../pages/estudiante/MisMaterias.jsx';
import { MisTutorias } from '../pages/estudiante/MisTutorias.jsx';
import { SolicitarTutoria } from '../pages/estudiante/SolicitarTutoria.jsx';
import { NoEncontrada } from '../pages/NoEncontrada.jsx';
import { Alertas } from '../pages/profesor/Alertas.jsx';
import { BandejaTutorias } from '../pages/profesor/BandejaTutorias.jsx';
import { DetalleTutoria } from '../pages/profesor/DetalleTutoria.jsx';
import { Materia } from '../pages/profesor/Materia.jsx';
import { MisMaterias as MisMateriasProfesor } from '../pages/profesor/MisMaterias.jsx';
import { RequireAuth } from './RequireAuth.jsx';
import { SoloPublico } from './SoloPublico.jsx';
import { inicioPorRol } from './inicioPorRol.js';

function Inicio() {
  const { usuario } = useAuth();
  return <Navigate to={inicioPorRol(usuario.rol)} replace />;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<SoloPublico />}>
        <Route path="/login" element={<Login />} />
        <Route path="/activar" element={<ActivarCuenta />} />
      </Route>

      <Route element={<RequireAuth />}>
        <Route element={<AppShell />}>
          <Route path="/" element={<Inicio />} />

          <Route element={<RequireAuth rol="profesor" />}>
            <Route path="/profesor" element={<Navigate to="/profesor/materias" replace />} />
            <Route path="/profesor/materias" element={<MisMateriasProfesor />} />
            <Route path="/profesor/materias/:id" element={<Materia />} />
            <Route path="/profesor/tutorias" element={<BandejaTutorias />} />
            <Route path="/profesor/tutorias/:id" element={<DetalleTutoria />} />
            <Route path="/profesor/alertas" element={<Alertas />} />
          </Route>

          <Route element={<RequireAuth rol="estudiante" />}>
            <Route path="/estudiante" element={<Navigate to="/estudiante/materias" replace />} />
            <Route path="/estudiante/materias" element={<MisMateriasEstudiante />} />
            <Route path="/estudiante/materias/:id" element={<DetalleMateria />} />
            <Route path="/estudiante/tutorias" element={<MisTutorias />} />
            <Route path="/estudiante/tutorias/:id" element={<ChatTutoria />} />
            <Route path="/estudiante/solicitar" element={<SolicitarTutoria />} />
          </Route>

          <Route element={<RequireAuth rol="admin" />}>
            <Route path="/admin" element={<Navigate to="/admin/materias" replace />} />
            <Route path="/admin/usuarios" element={<Usuarios />} />
            <Route path="/admin/materias" element={<MateriasAdmin />} />
            <Route path="/admin/materias/:id/programacion" element={<ProgramacionMateria />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<NoEncontrada />} />
    </Routes>
  );
}
```

`NoEncontrada` vive fuera del shell para funcionar con o sin sesión; si hay usuario muestra un enlace a `inicioPorRol(usuario.rol)` y si no, a `/login`. El `h1` de la página es “No encontramos esta página.”, con la cifra “404” en Instrument Serif como elemento visual.

### 9.4 Pantallas de acceso

**`Login.jsx`** implementa el flujo completo: valida lo mínimo, llama `login`, respeta `state.desde` solo si es una ruta interna (`startsWith('/') && !startsWith('//')`) y muestra los avisos de sesión expirada o cuenta activada.

```jsx
// client/src/pages/auth/Login.jsx
import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { Eye, EyeOff, LogIn } from 'lucide-react';
import { AuthLayout } from '../../components/auth/AuthLayout.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { inicioPorRol } from '../../routes/inicioPorRol.js';
import { mensajeDeError } from '../../services/codigosError.js';
import styles from './Login.module.css';

export function Login() {
  useDocumentTitle('Iniciar sesión');
  const { login } = useAuth();
  const navegar = useNavigate();
  const ubicacion = useLocation();
  const motivo = ubicacion.state?.motivo;
  const [identificador, setIdentificador] = useState(ubicacion.state?.identificador ?? '');
  const [password, setPassword] = useState('');
  const [verPassword, setVerPassword] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState(null);
  const [errores, setErrores] = useState({});

  async function enviar(evento) {
    evento.preventDefault();
    const nuevos = {};
    if (!identificador.trim()) nuevos.identificador = 'Escribe tu cédula o correo.';
    if (!password) nuevos.password = 'Escribe tu contraseña.';
    setErrores(nuevos);
    if (Object.keys(nuevos).length > 0) return;

    setCargando(true);
    setError(null);
    try {
      const usuario = await login({ identificador: identificador.trim(), password });
      const desde = ubicacion.state?.desde;
      const destino =
        typeof desde === 'string' && desde.startsWith('/') && !desde.startsWith('//')
          ? desde
          : inicioPorRol(usuario.rol);
      navegar(destino, { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setCargando(false);
    }
  }

  return (
    <AuthLayout
      titulo="Inicia sesión"
      descripcion="Entra con tu cédula o correo institucional para ver tus materias y tutorías."
    >
      {motivo === 'sesion-expirada' && (
        <Alert tono="aviso" titulo="Tu sesión expiró.">
          Inicia sesión de nuevo para continuar.
        </Alert>
      )}
      {motivo === 'cuenta-activada' && (
        <Alert tono="ok" titulo="Cuenta activa.">
          Ya puedes iniciar sesión con tu correo y contraseña.
        </Alert>
      )}
      {error && (
        <Alert tono="peligro" titulo="No pudimos iniciar sesión.">
          {mensajeDeError(error)}
        </Alert>
      )}

      <form className="pila" onSubmit={enviar} noValidate>
        <Input
          label="Cédula o correo"
          name="identificador"
          autoComplete="username"
          inputMode="email"
          value={identificador}
          onChange={(evento) => setIdentificador(evento.target.value)}
          error={errores.identificador}
          autoFocus
        />
        <div className={styles.campoPassword}>
          <Input
            label="Contraseña"
            name="password"
            type={verPassword ? 'text' : 'password'}
            autoComplete="current-password"
            value={password}
            onChange={(evento) => setPassword(evento.target.value)}
            error={errores.password}
          />
          <button
            type="button"
            className={styles.ver}
            onClick={() => setVerPassword((valor) => !valor)}
            aria-label={verPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
            aria-pressed={verPassword}
          >
            {verPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
          </button>
        </div>
        <Button type="submit" tamano="lg" cargando={cargando} iconoIzquierda={LogIn}>
          Iniciar sesión
        </Button>
      </form>

      <p className={styles.pie}>
        ¿Primera vez? <Link to="/activar">Activa tu cuenta</Link>
      </p>
    </AuthLayout>
  );
}
```

```css
/* Login.module.css (reglas clave) */
.campoPassword { position: relative; }
.ver {
  position: absolute;
  top: 28px;
  right: 4px;
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border: 0;
  border-radius: var(--radio-control);
  background: transparent;
  color: var(--tinta-suave);
  cursor: pointer;
}
.ver:hover { background: var(--hoja-hundida); }
.pie { font-size: var(--texto-sm); color: var(--tinta-suave); }
```

**`ActivarCuenta.jsx`** replica el patrón: campos cédula, correo, contraseña y repetir contraseña; validación en cliente con `esCorreo` y `validarPassword`; al éxito navega a `/login` con `state: { motivo: 'cuenta-activada', identificador: correo }`. El backend exige `{ cedula, correo, password }`; la cédula debe existir en la nómina del profesor y el correo debe coincidir si ya estaba registrado. El error `CUENTA_ACTIVA` muestra un enlace directo a login con el correo precargado.

```jsx
// Fragmento clave de ActivarCuenta.jsx
const nuevos = {};
if (!valores.cedula.trim()) nuevos.cedula = 'Escribe tu cédula.';
if (!esCorreo(valores.correo)) nuevos.correo = 'Escribe un correo válido.';
const problemaPassword = validarPassword(valores.password);
if (problemaPassword) nuevos.password = problemaPassword;
if (valores.repetir !== valores.password) nuevos.repetir = 'Las contraseñas no coinciden.';

// ...
await api.auth.activar({
  cedula: valores.cedula.trim(),
  correo: valores.correo.trim().toLowerCase(),
  password: valores.password,
});
navegar('/login', {
  replace: true,
  state: { motivo: 'cuenta-activada', identificador: valores.correo.trim().toLowerCase() },
});
```

`AuthLayout` (`components/auth/AuthLayout.jsx`) es el marco de las dos pantallas: `main` con dos columnas en escritorio (formulario a la izquierda, panel decorativo en tinta a la derecha con la tira de libreta de ejemplo, `aria-hidden="true"`) y solo el formulario en móvil. El logotipo “Tutorías” va arriba del `h1` en Instrument Serif.

### 9.5 Shell: `AppShell`, `MenuCuenta` y navegación

`AppShell` vive dentro de `RequireAuth`, así que `usuario` siempre existe. Carga los contadores de navegación una vez y los comparte con las páginas hijas mediante el contexto de `Outlet`; las páginas llaman `refrescarContadores()` después de aprobar una tutoría, rechazarla, marcarla como leída o crear una solicitud.

```jsx
// client/src/components/layout/AppShell.jsx
import { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useOutletContext } from 'react-router';
import { AlertTriangle, BookOpen, MessageSquare, PlusCircle, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { api } from '../../services/api.js';
import { MenuCuenta } from './MenuCuenta.jsx';
import styles from './AppShell.module.css';

const NAVEGACION = {
  profesor: [
    { a: '/profesor/materias', etiqueta: 'Materias', icono: BookOpen },
    { a: '/profesor/tutorias', etiqueta: 'Tutorías', icono: MessageSquare, contador: 'tutorias' },
    { a: '/profesor/alertas', etiqueta: 'Alertas', icono: AlertTriangle, contador: 'alertas' },
  ],
  estudiante: [
    { a: '/estudiante/materias', etiqueta: 'Materias', icono: BookOpen },
    { a: '/estudiante/tutorias', etiqueta: 'Tutorías', icono: MessageSquare, contador: 'tutorias' },
    { a: '/estudiante/solicitar', etiqueta: 'Solicitar', icono: PlusCircle },
  ],
  admin: [
    { a: '/admin/usuarios', etiqueta: 'Usuarios', icono: Users },
    { a: '/admin/materias', etiqueta: 'Materias', icono: BookOpen },
  ],
};

const PANEL = {
  profesor: 'Panel del profesor',
  estudiante: 'Panel del estudiante',
  admin: 'Panel de administración',
};

export function useAppShell() {
  return useOutletContext();
}

export function AppShell() {
  const { usuario } = useAuth();
  const ubicacion = useLocation();
  const [contadores, setContadores] = useState({ tutorias: 0, alertas: 0 });
  const primeraRuta = useRef(true);
  const destinos = NAVEGACION[usuario.rol] ?? [];

  const refrescarContadores = useCallback(async () => {
    try {
      if (usuario.rol === 'profesor') {
        const [sugeridas, alertas] = await Promise.all([
          api.tutorias.listar({ estado: 'sugerida' }),
          api.alertas.listar({ leida: false }),
        ]);
        setContadores({ tutorias: sugeridas.length, alertas: alertas.length });
      } else if (usuario.rol === 'estudiante') {
        const tutorias = await api.tutorias.listar();
        setContadores({
          tutorias: tutorias.filter((t) => t.estado === 'asignada' || t.estado === 'en_progreso').length,
          alertas: 0,
        });
      }
    } catch {
      // Los contadores son informativos; un fallo no bloquea la navegación.
    }
  }, [usuario.rol]);

  useEffect(() => {
    refrescarContadores();
  }, [refrescarContadores]);

  useEffect(() => {
    if (primeraRuta.current) {
      primeraRuta.current = false;
      return;
    }
    document.querySelector('#contenido-principal h1')?.focus();
  }, [ubicacion.pathname]);

  function renderizarDestinos() {
    return (
      <ul className={styles.lista}>
        {destinos.map((destino) => {
          const Icono = destino.icono;
          const cantidad = destino.contador ? contadores[destino.contador] : 0;
          return (
            <li key={destino.a}>
              <NavLink
                to={destino.a}
                className={({ isActive }) =>
                  [styles.enlace, isActive ? styles.activo : ''].filter(Boolean).join(' ')
                }
              >
                <Icono size={20} aria-hidden="true" />
                <span className={styles.etiqueta}>{destino.etiqueta}</span>
                {cantidad > 0 && (
                  <span className={styles.contador}>
                    {cantidad}
                    <span className="solo-lectores"> pendientes</span>
                  </span>
                )}
              </NavLink>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <div className={styles.shell}>
      <a href="#contenido-principal" className="saltar-contenido">
        Saltar al contenido
      </a>

      <aside className={styles.lateral}>
        <div className={styles.marca}>
          <span className={styles.logo}>Tutorías</span>
          <span className={styles.panel}>{PANEL[usuario.rol]}</span>
        </div>
        <nav aria-label="Navegación principal" className={styles.navLateral}>
          {renderizarDestinos()}
        </nav>
        <div className={styles.cuentaLateral}>
          <MenuCuenta />
        </div>
      </aside>

      <header className={styles.barraSuperior}>
        <span className={styles.logo}>Tutorías</span>
        <MenuCuenta />
      </header>

      <main id="contenido-principal" className={styles.contenido} tabIndex={-1}>
        <div className="contenedor">
          <Outlet context={{ contadores, refrescarContadores }} />
        </div>
      </main>

      <nav aria-label="Navegación principal" className={styles.navInferior}>
        {renderizarDestinos()}
      </nav>
    </div>
  );
}
```

```css
/* AppShell.module.css (reglas clave) */
.shell { min-height: 100dvh; }
.lateral { display: none; }
.barraSuperior {
  position: sticky;
  top: 0;
  z-index: var(--z-barra);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--esp-3);
  min-height: 56px;
  padding: var(--esp-2) var(--esp-4);
  border-bottom: 1px solid var(--borde);
  background: var(--hoja);
  box-shadow: var(--sombra-barra);
}
.logo { font-family: var(--fuente-display); font-size: 1.625rem; line-height: 1; color: var(--tinta); }
.contenido { padding-block: var(--esp-pagina) calc(64px + env(safe-area-inset-bottom) + var(--esp-8)); }
.contenido:focus { outline: none; }
.navInferior {
  position: fixed;
  inset: auto 0 0;
  z-index: var(--z-barra);
  padding-bottom: env(safe-area-inset-bottom);
  border-top: 1px solid var(--borde);
  background: var(--hoja);
}
.navInferior .lista { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; }
.navInferior .enlace { flex-direction: column; gap: 2px; min-height: 64px; padding: var(--esp-1); font-size: var(--texto-xs); border-top: 2px solid transparent; }
.navInferior .activo { border-top-color: var(--tinta); color: var(--tinta); }
.lista { display: flex; flex-direction: column; gap: var(--esp-1); }
.enlace {
  display: flex;
  align-items: center;
  gap: var(--esp-3);
  min-height: 44px;
  padding: 0 var(--esp-3);
  border-left: 3px solid transparent;
  border-radius: var(--radio-control);
  color: var(--tinta-suave);
  font-weight: 500;
  text-decoration: none;
  transition: background-color var(--dur-instantanea) var(--ease-salida), color var(--dur-instantanea) var(--ease-salida);
}
.enlace:hover { background: var(--hoja-hundida); color: var(--tinta); }
.activo { border-left-color: var(--tinta); color: var(--tinta); font-weight: 600; }
.etiqueta { flex: 1; }
.contador {
  min-width: 22px;
  padding: 2px 6px;
  border-radius: var(--radio-pildora);
  background: var(--marcador);
  color: var(--tinta);
  font-size: var(--texto-xs);
  font-weight: 700;
  text-align: center;
  font-variant-numeric: tabular-nums;
}
.marca { display: flex; flex-direction: column; gap: 2px; padding: var(--esp-2) var(--esp-3) var(--esp-5); }
.panel { font-size: var(--texto-xs); color: var(--tinta-suave); }
.cuentaLateral { margin-top: auto; padding-top: var(--esp-4); border-top: 1px solid var(--borde); }

@media (min-width: 1024px) {
  .shell { display: grid; grid-template-columns: var(--ancho-barra-lateral) minmax(0, 1fr); }
  .lateral {
    position: sticky;
    top: 0;
    display: flex;
    flex-direction: column;
    height: 100dvh;
    padding: var(--esp-5) var(--esp-3) var(--esp-4);
    border-right: 1px solid var(--borde);
    background: var(--hoja);
  }
  .navLateral { flex: 1; }
  .barraSuperior,
  .navInferior { display: none; }
  .contenido { padding-block: var(--esp-10); }
}
```

> Los contadores usan el marcador amarillo solo en la navegación (son indicadores de acción pendiente). En el contenido de cada pantalla el marcador se reserva para el dato protagonista; no se repite en la misma vista.

`MenuCuenta` usa `popover` nativo. El botón abre el menú y calcula su posición con `getBoundingClientRect()`; el menú se cierra con clic fuera o `Escape` sin código adicional. En escritorio se muestra al pie de la barra lateral con nombre y rol; en móvil aparece como avatar con iniciales en la barra superior.

```jsx
// client/src/components/layout/MenuCuenta.jsx (fragmento clave)
const menuId = useId().replace(/:/g, '');
const botonRef = useRef(null);
const [posicion, setPosicion] = useState({ left: 12, top: 64 });

function abrir() {
  const rect = botonRef.current?.getBoundingClientRect();
  if (!rect) return;
  const ancho = 240;
  const left = Math.max(12, Math.min(rect.left, window.innerWidth - ancho - 12));
  const abreArriba = rect.top > window.innerHeight / 2;
  setPosicion(
    abreArriba
      ? { left, bottom: window.innerHeight - rect.top + 8 }
      : { left, top: rect.bottom + 8 },
  );
}

function salir() {
  document.getElementById(menuId)?.hidePopover();
  logout();
  navegar('/login', { replace: true });
}

// <button ref={botonRef} type="button" popoverTarget={menuId} onClick={abrir} aria-label={`Cuenta de ${usuario.nombre}`}>
//   <span aria-hidden="true">{iniciales(usuario.nombre)}</span>
//   <span>{usuario.nombre}</span>
//   <span>{NOMBRE_ROL[usuario.rol]}</span>
// </button>
// <div id={menuId} popover="auto" className={styles.menu} style={posicion}>
//   <p>{usuario.nombre}</p>
//   <p>{usuario.correo}</p>
//   <button type="button" onClick={salir}><LogOut size={18} aria-hidden="true" />Cerrar sesión</button>
// </div>
```

`NOMBRE_ROL = { admin: 'Administrador', profesor: 'Profesor', estudiante: 'Estudiante' }` se exporta desde `components/dominio/etiquetas.js` junto con los demás mapas. El CSS de `.menu` es el de §6.4.3 (entrada con `@starting-style` y `allow-discrete`); el resto de reglas del botón y del menú van en `MenuCuenta.module.css`.

---

## 10. Pantallas por rol

Todas las pantallas comparten el mismo esqueleto: `PageHeader` con `h1` (enfocable al cambiar de ruta), `useDocumentTitle`, un `useResource` para los datos iniciales, `useMutation` para las acciones y los tres estados obligatorios: carga con `Skeleton`, error con `ErrorState` y vacío con `EmptyState` y copy específico. Las pestañas, filtros, cortes y fechas viven en la URL.

### 10.1 Acceso: `/login` y `/activar`

**Objetivo:** entrar o activar la cuenta con el mínimo de fricción y sin ambigüedad sobre qué escribir.

**Composición:** `AuthLayout` en dos columnas. El formulario usa `Input`, `Button` `lg`, `Alert` para avisos y errores. El panel derecho (solo escritorio) muestra la tira de libreta con una fila de ejemplo: materia, nombre, una nota resaltada con el marcador y el estado “Tutoría sugerida”; es decorativo y va con `aria-hidden="true"`.

```
┌──────────────────────────────────────────────┬───────────────────────────┐
│ Tutorías                                     │  Cálculo I (DEMO101)      │
│                                              │  Ana Pérez                │
│ Inicia sesión                                │  Corte 1                  │
│ Entra con tu cédula o correo institucional   │  Nota  [ 8,50 ]  ← trazo  │
│ para ver tus materias y tutorías.            │  Tutoría sugerida         │
│                                              │                           │
│ Cédula o correo                              │  “Tu promedio está por    │
│ [__________________________________]         │   debajo del umbral.      │
│ Contraseña                                   │   Conversa con la tutora  │
│ [__________________________________] [ojo]   │   para preparar tu        │
│ [ Iniciar sesión                         ]   │   próximo examen.”        │
│ ¿Primera vez? Activa tu cuenta               │                           │
└──────────────────────────────────────────────┴───────────────────────────┘
```

| Estado | Login | Activar cuenta |
|---|---|---|
| Carga | Botón `cargando`, campos deshabilitados | Botón `cargando`, campos deshabilitados |
| Error de validación | Mensaje bajo el campo (“Escribe tu cédula o correo.”) | Mensajes por campo; contraseñas que no coinciden |
| Error de negocio | `Alert` de peligro con `mensajeDeError`: credenciales inválidas, demasiados intentos, conexión | `Alert` de peligro: no está en nómina, cuenta activa (con enlace a login), correo no coincide, correo en uso |
| Éxito | Navega a `state.desde` (solo ruta interna) o a `inicioPorRol` | Navega a `/login` con aviso “Cuenta activa.” y el correo precargado |

**Microcopy:** “Cédula o correo”, “Contraseña”, “Iniciar sesión”, “Activa tu cuenta”. Ayuda de contraseña al activar: “Entre 6 y 72 caracteres.” Sin mostrar las credenciales demo en la interfaz.

### 10.2 Profesor: `/profesor/materias`

**Objetivo:** ver de un vistazo qué materias gestiona y cuántas cosas esperan su revisión.

**Datos:** `GET /materias` con `useResource`. Los contadores salen del contexto de `AppShell` (`useAppShell().contadores`) y se refrescan con `refrescarContadores()`.

**Composición:**

- `PageHeader`: título “Mis materias”, descripción “Materias que tienes asignadas en este periodo.”
- Franja de resumen con dos bloques: “Tutorías por revisar” y “Alertas sin leer”. Si hay tutorías por revisar, el número lleva el marcador de la pantalla y el bloque incluye el enlace “Revisar tutorías”; si no hay, el bloque dice “Nada por revisar” y no lleva marcador.
- Rejilla de `TarjetaMateria` con `rol="profesor"`, `a={`/profesor/materias/${materia.id}`}`.
- Sin acción primaria de creación: las materias las crea el admin. Si el profesor no tiene materias, el estado vacío lo explica.

**Estados:**

| Estado | Contenido |
|---|---|
| Carga | `PageHeader` + tres tarjetas `Skeleton` con `aria-busy` y texto para lectores “Cargando tus materias…” |
| Vacío | “Aún no tienes materias asignadas. Pide al administrador que te asigne una materia en este periodo.” |
| Error | `ErrorState` con “No pudimos cargar tus materias.” y botón “Reintentar” |
| Éxito | Tarjetas y franja de resumen |

### 10.3 Profesor: `/profesor/materias/:id`

**Objetivo:** gestionar una materia en cinco pestañas, cada una con una sola tarea.

**Datos base:** `GET /materias/:id` con `useResource`. La pestaña activa se lee de `?tab=resumen|programacion|estudiantes|notas|asistencia`; si falta o es inválida, se usa `resumen` sin escribir la URL. `Tabs` recibe `items` con esas cinco etiquetas y `onChange` actualiza `setSearchParams` conservando los demás parámetros.

```
Mis materias
Cálculo I (Demo)   [Editar materia]
DEMO101, periodo 2026-1
[Resumen] [Programación] [Estudiantes] [Notas] [Asistencia]
──────────────────────────────────────────────────────────────────────
(contenido de la pestaña activa)
```

#### 10.3.1 Resumen

**Datos:** `GET /materias/:id/estudiantes` y `GET /tutorias?materia_id=:id` en un solo `useResource` con `Promise.all` y la misma señal.

**Composición:**

- Tres cifras: “Estudiantes” (total en nómina), “Tutorías abiertas” (`asignada` + `en_progreso`) y “Sugerencias por revisar” (`sugerida`). La cifra de sugeridas por revisar lleva el marcador si es mayor que cero.
- Hoja “Configuración de la materia” con `dl`: escala (0 a `escala_maxima`), nota aprobatoria, asistencia mínima y máximo de ausencias. Acción secundaria “Editar materia” que abre un `Modal` con `Input` para nombre, periodo, escala máxima, nota aprobatoria, porcentaje mínimo de asistencia y máximo de ausencias. `PATCH /materias/:id` con los campos modificados; validación local: aprobatoria ≤ escala, asistencia entre 0 y 100, ausencias entero positivo. Toast “Materia actualizada.” y recarga.
- Hoja “Revisión de riesgo” con el texto “Revisa las notas y asistencias registradas. El sistema sugiere tutorías y crea alertas para los estudiantes que lo necesiten.” y el botón primario “Recalcular riesgo” (`POST /materias/:id/evaluar-riesgo`). Al terminar: toast “Revisión lista: {t} tutorías sugeridas y {a} alertas nuevas.” (o “Revisión lista. No hay tutorías ni alertas nuevas.”), `refrescarContadores()` y recarga de las tutorías de la materia. El botón queda `cargando` mientras dura.
- Enlace “Ver tutorías de esta materia” a `/profesor/tutorias?materia={id}`.

**Estados:** carga con dos hojas `Skeleton`; error con `ErrorState`; si no hay estudiantes, la cifra es 0 y un `Alert` informativo invita a inscribirlos en la pestaña Estudiantes (sin bloquear la revisión de riesgo).

#### 10.3.2 Programación

Renderiza `EditorProgramacion` (§7.16) con `GET /materias/:id/programacion`, `PUT /materias/:id/programacion`, `GET /materias/:id/plantillas/programacion` y `POST /materias/:id/importar/programacion`.

**Estados:** carga con acordeones `Skeleton`; error de carga con `ErrorState`; sin programación, estado vacío “Esta materia aún no tiene programación. Crea los 4 cortes o importa la plantilla.” con acciones “Crear programación inicial” e “Importar plantilla”; error de guardado con `Alert` (incluye `VALIDACION`, `CORTE_CON_DEPENDENCIAS`, `EVALUACION_CON_CALIFICACIONES`); éxito con toast “Programación guardada. Las ponderaciones suman 100%.” y `BarraGuardado` que desaparece.

#### 10.3.3 Estudiantes

**Datos:** `GET /materias/:id/estudiantes`.

**Composición:**

- Acción primaria “Inscribir estudiante” que abre un `Modal` con `Input` cédula (`inputMode="numeric"`), `Input` nombre, ayuda “El estudiante quedará pendiente hasta que active su cuenta con su cédula y este correo.” y botón “Inscribir estudiante”. Envía `POST /materias/:id/inscripciones` con `{ cedula, nombre }`. Errores: `INSCRIPCION_DUPLICADA`, `CEDULA_DUPLICADA` (si la cédula ya pertenece a otra cuenta, el backend decide; se muestra el mensaje mapeado), `VALIDACION`.
- `Tabla` con columnas: Estudiante (nombre y cédula), Correo, Estado (`Badge` con `ESTADO_CUENTA`), Promedio (`formatearNota` o “Sin notas”), Asistencia (`formatearPorcentaje` o “Sin registros”). Los promedios y porcentajes pueden ser `null`; nunca se muestran como 0.
- En móvil la tabla se desplaza horizontalmente con la columna Estudiante fija.

**Estados:** carga con `Skeleton` de filas; vacío “Aún no hay estudiantes en esta materia. Inscribe al primero con su cédula y nombre.” con botón que abre el modal; error con `ErrorState`; éxito al inscribir con toast “Estudiante inscrito. Queda pendiente hasta que active su cuenta.” y recarga de la nómina.

#### 10.3.4 Notas

**Datos:** primero `GET /materias/:id/programacion` para conocer los cortes con `id`; luego `GET /materias/:id/cortes/:corteId/notas` con el corte activo. El corte vive en `?corte=` (número de corte o id; se usa el id para la API y se muestra “Corte N: nombre, ponderación %”). Si no hay `?corte=`, se usa el primer corte con `id`.

**Composición:**

- Barra de herramientas: selector de corte, botón “Descargar plantilla” (`GET .../plantilla-notas`, descarga blob) y botón “Importar Excel” que abre un `Modal` con `FileDropzone` (`accept=".xlsx"`, 5 MB), instrucciones (“Usa la plantilla del corte. No cambies los encabezados.”) y botón “Importar archivo” (`POST .../importar/notas`). Al importar con éxito se muestra un `Alert` de éxito con `estudiantesProcesados`, `preCargados`, `notasActualizadas` y, si `riesgo.tutoriasCreadas` o `riesgo.alertasCreadas` son mayores que cero, la frase “Se sugirieron {t} tutorías y {a} alertas.”; luego se recarga la matriz y se llama `refrescarContadores()`.
- `HojaNotas` (§7.16) con la matriz del corte. Las celdas se editan con `CeldaNota`; la última columna muestra la nota del corte calculada por el servidor y una `ProgressBar` con el umbral `nota_aprobatoria` de la materia.
- Debajo de la tabla, un texto de ayuda: “Escribe la calificación sobre la nota máxima de cada evaluación. Las celdas vacías no se envían.” Si una nota ya guardada se borra, se marca error y no se envía.

```
Cálculo I (Demo)   [Resumen] [Programación] [Estudiantes] [Notas] [Asistencia]
Corte: [1. Primer corte (25%) ▾]        [Descargar plantilla] [Importar Excel]
┌────────────────────┬──────────────┬──────────────┬──────────────┬───────────────┐
│ Estudiante         │ Parcial 1    │ Taller 1     │ Examen final │ Nota del corte│
│                    │ 30%, sobre 20│ 20%, sobre 20│ 50%, sobre 20│               │
├────────────────────┼──────────────┼──────────────┼──────────────┼───────────────┤
│ Ana Pérez          │ [ 8,00 ]     │ [ 9,00 ]     │ [ 8,50 ]     │ 8,45  ▓▓▓░░   │
│ 3000000001         │              │              │              │ En riesgo     │
├────────────────────┼──────────────┼──────────────┼──────────────┼───────────────┤
│ Bruno Díaz         │ [12,00 ]     │ [ 9,50 ]     │ [13,00 ]     │ 12,05 ▓▓▓▓▓   │
│ 3000000002         │              │              │              │               │
└────────────────────┴──────────────┴──────────────┴──────────────┴───────────────┘
[ 3 cambios sin guardar                              [Descartar] [Guardar cambios] ]
```

**Lógica de guardado (en la página, no en `HojaNotas`):**

1. `original` es un mapa `clave → número | null` construido con la respuesta del servidor; `valores` es el borrador de strings.
2. Una celda está sucia si `normalizarNumero(valores[clave]) !== original[clave]`. Los cambios se cuentan sobre celdas sucias.
3. Al guardar se validan todas las celdas sucias con `validarNota(texto, nota_maxima, { obligatoria: original[clave] !== null })`. Si hay errores, se marcan en `errores`, se muestra un `Alert` de peligro con el resumen (“Revisa 2 celdas: la calificación no puede superar 20.”) y no se llama a la API.
4. Se construye `items` solo con las celdas sucias válidas: `{ inscripcion_id, evaluacion_id, calificacion_obtenida: numero }` y se envía `PUT`.
5. La respuesta `{ actualizadas, notas, riesgo }` actualiza `original` y limpia el borrador. Toast “Guardamos {n} notas.”; si `riesgo` trae sugerencias o alertas nuevas, se añade “Se sugirieron {t} tutorías y {a} alertas.” y se llama `refrescarContadores()`. Si falla, el borrador se conserva y el error va en un `Alert` dentro de la hoja.

**Estados:**

| Situación | Contenido |
|---|---|
| Carga de programación o matriz | `Skeleton` de barra y tabla con `aria-busy` |
| Materia sin cortes con `id` | `EmptyState`: “Esta materia aún no tiene cortes. Configura la programación para cargar notas.” con botón “Ir a Programación” |
| Sin estudiantes | `EmptyState`: “Aún no hay estudiantes inscritos. Inscríbelos en la pestaña Estudiantes para cargar notas.” con botón “Ir a Estudiantes” |
| Corte sin notas | La matriz se muestra con celdas vacías y un texto arriba: “Aún no hay notas en este corte. Descarga la plantilla o escribe la primera calificación.” |
| Error de carga | `ErrorState` con “No pudimos cargar las notas de este corte.” y “Reintentar” |
| Error de guardado | `Alert` de peligro dentro de la hoja; los cambios siguen pendientes |
| Importación con errores | `Alert` de peligro con la lista de `hoja/fila/columna/mensaje` (máximo 8 visibles y “y N errores más”) |

#### 10.3.5 Asistencia

**Datos:** `GET /materias/:id/estudiantes` y `GET /materias/:id/asistencias?fecha=YYYY-MM-DD`. La fecha activa vive en `?fecha=`; si falta, se usa `fechaLocalISO()` (hoy) sin escribir la URL hasta que el usuario cambie la fecha. La lista se compone con **todos** los estudiantes de la nómina: si un estudiante ya tiene registro para esa fecha se usa su `estado` y `alerta_manual_asistencia`; si no, se muestra `presente` por defecto (la mayoría de la clase) y se marca como pendiente de guardar. El botón “Guardar asistencia” envía **todas** las filas de la fecha, aunque no haya cambios, para poder registrar el día con los valores por defecto.

**Composición:**

- Barra: `Input type="date"` “Fecha” (con `max` no se restringe; se permite registrar fechas pasadas), botón “Descargar plantilla” y botón “Importar Excel” (`Modal` con `FileDropzone` `.xlsx`; respuesta `{ filasProcesadas, preCargados, asistenciasActualizadas, riesgo }` en `Alert` de éxito + recarga). Mientras haya cambios sin guardar, el campo de fecha se deshabilita con la ayuda “Guarda o descarta los cambios antes de cambiar de fecha.”
- `Tabla` con columnas: Estudiante (nombre y cédula), Estado (`ControlAsistencia`), Alerta manual (`Checkbox` con etiqueta visible “Alerta manual” en el encabezado y `aria-label` “Marcar alerta manual para {nombre}”). El checkbox marca `alerta_manual_asistencia` en el item.
- Botón primario “Guardar asistencia” en la barra; si hay cambios pendientes aparece además `BarraGuardado` con “Descartar” y “Guardar cambios”. Ambos ejecutan la misma mutación.

```
Asistencia   Fecha [2026-12-21]       [Descargar plantilla] [Importar Excel]
┌──────────────────────────┬─────────────────────────────────────┬──────────────┐
│ Estudiante               │ Estado                              │ Alerta manual│
├──────────────────────────┼─────────────────────────────────────┼──────────────┤
│ Ana Pérez (3000000001)   │ (●Presente) ( Ausente ) (Justif.)   │ [ ]          │
│ Bruno Díaz (3000000002)  │ ( Presente ) (●Ausente) (Justif.)   │ [x]          │
│ Carla Ruiz (3000000003)  │ (●Presente) ( Ausente ) (Justif.)   │ [ ]          │
└──────────────────────────┴─────────────────────────────────────┴──────────────┘
[ Guardar asistencia ]
```

**Guardado:** `PUT /materias/:id/asistencias` con `{ items: [{ inscripcion_id, fecha, estado, corte_id, alerta_manual_asistencia }] }`. El `corte_id` se conserva del registro existente o se envía `null` si es nuevo. Respuesta `{ actualizadas, asistencias, riesgo }`: se actualiza la instantánea, se limpia lo sucio, toast “Asistencia guardada para el {fecha}.” y, si hubo riesgo nuevo, la frase correspondiente y `refrescarContadores()`.

**Estados:** carga con `Skeleton` de filas; sin estudiantes, `EmptyState` “Aún no hay estudiantes inscritos. Inscríbelos para registrar asistencia.” con botón “Ir a Estudiantes”; error de carga con `ErrorState`; error de guardado con `Alert` que conserva los cambios; importación con errores igual que en Notas.

### 10.4 Profesor: `/profesor/tutorias`

**Objetivo:** revisar sugerencias y seguir las tutorías abiertas sin perderse en listas largas.

**Datos:** `GET /tutorias` con filtros. La pestaña vive en `?estado=todas|por-revisar|abiertas|completadas|otras` (por defecto `todas`) y la materia en `?materia=ID`. Para `por-revisar` se pide `estado=sugerida`; para `completadas`, `estado=completada`; para `todas`, `abiertas` y `otras` se pide la lista (con `materia_id` si hay filtro) y se filtra en memoria (`abiertas` = `asignada` + `en_progreso`; `otras` = `vencida` + `rechazada`). El selector de materia se llena con `GET /materias`.

**Composición:**

- `PageHeader`: título “Tutorías”, descripción “Revisa las sugerencias y acompaña a tus estudiantes.”, acción primaria “Crear tutoría” (modal manual).
- `Tabs` con cinco pestañas: Todas, Por revisar (contador de `useAppShell().contadores.tutorias` si está disponible), Abiertas, Completadas, Otras. El contador de “Por revisar” no se muestra si la página se cargó sin sesión de shell (no ocurre).
- Filtro `Select` “Materia” con “Todas las materias” + lista.
- Lista de `TarjetaTutoria` con `rol="profesor"`, `a={`/profesor/tutorias/${t.id}`}`. En la pestaña Todas se ordenan las sugeridas primero y luego por fecha de creación descendente. `resaltarPlazo` se activa solo en la tarjeta abierta con `fecha_limite` más próxima si vence en ≤ 2 días.

```
Tutorías                                           [ Crear tutoría ]
Revisa las sugerencias y acompaña a tus estudiantes.
[ Todas ] [ Por revisar (2) ] [ Abiertas ] [ Completadas ] [ Otras ]
Materia: [ Todas las materias ▾ ]
┌──────────────────────────────────────────────────────────────────────────┐
│ Ana Pérez                                                 [Sugerida]     │
│ Cálculo I (Demo) (DEMO101), Corte 1: Primer corte                        │
│ Promedio 8,45; dos evaluaciones por debajo de 10.                       │
│ Sugerida por el sistema, 21 dic 2026, 09:14                              │
└──────────────────────────────────────────────────────────────────────────┘
┌──────────────────────────────────────────────────────────────────────────┐
│ Bruno Díaz                                                [Asignada]     │
│ Cálculo I (Demo) (DEMO101), Corte 1: Primer corte                        │
│ Dos evaluaciones por debajo de 10.                                       │
│ Creada por el docente, 20 dic 2026, 16:02     Vence en 2 días (23 dic)   │
└──────────────────────────────────────────────────────────────────────────┘
```

**Modal “Crear tutoría manual”:**

1. `Select` Materia (obligatorio). Al cambiarla se cargan `GET /materias/:id/estudiantes` y `GET /materias/:id/programacion` para esa materia; mientras cargan se muestra un `Skeleton` dentro del modal.
2. `Select` Estudiante (obligatorio; valor `inscripcion_id`; etiqueta “Nombre (cédula)”, con “pendiente de registro” si aplica).
3. `Select` Corte (opcional; “Sin corte específico” + cortes de la programación).
4. `SelectorTemas` con los temas de la materia (si se eligió corte, solo los de ese corte; si no, agrupados por corte). Es opcional; el máximo es 50.
5. `Textarea` Motivo (opcional, máximo 1000, contador visible).
6. Botones “Cancelar” y “Crear tutoría”. Envía `POST /tutorias` con `{ inscripcion_id, corte_id: corteId || undefined, tema_ids, motivo: motivo.trim() || undefined }`. La tutoría nace en `asignada` con plazo de 7 días. Al éxito: toast “Tutoría creada y asignada al estudiante.”, `refrescarContadores()` y navegación a `/profesor/tutorias/${resultado.id}`. Errores dentro del modal con `Alert`.

**Estados:**

| Situación | Contenido |
|---|---|
| Carga | `Skeleton` de dos o tres tarjetas con `aria-busy` |
| Sin tutorías (sin filtros) | `EmptyState`: “Aún no hay tutorías. Cuando registres notas o asistencias y recalcules el riesgo, aparecerán aquí las sugerencias.” con botón “Ir a mis materias” |
| Filtro sin resultados | `EmptyState`: “No hay tutorías en este estado.” con botón “Ver todas” que limpia `?estado` |
| Error de carga | `ErrorState` con “No pudimos cargar las tutorías.” y “Reintentar” |
| Error al crear | `Alert` dentro del modal; si es `VALIDACION`, mensaje por campo |

### 10.5 Profesor: `/profesor/tutorias/:id`

**Objetivo:** decidir sobre una sugerencia o acompañar una tutoría ya asignada, y leer el informe al final.

**Datos:** `GET /tutorias/:id` con `useResource`. El detalle incluye `temas`, `mensajes`, `reporte`, `material_url`, `material_texto_extraido`, `fecha_limite` y los datos de materia, estudiante y corte.

**Composición por estado:**

- **Encabezado:** `PageHeader` con `volver={{ a: '/profesor/tutorias', etiqueta: 'Tutorías' }}`, título `Tutoría de ${estudiante_nombre}`, descripción `${materia_nombre} (${materia_codigo}), ${corte}` y badge de estado en `acciones`.
- **`sugerida`:** hoja “Revisar y asignar” con `SelectorTemas` (temas sugeridos preseleccionados, todos los temas de la materia disponibles), `FileDropzone` para material de apoyo (opcional; `.pdf`, `.txt`, `.docx`, 5 MB) y pie con “Rechazar sugerencia” (secundario) y “Aprobar y asignar” (primario). Flujo de aprobación:
  1. `PATCH /tutorias/:id/aprobar` con `{ tema_ids: seleccionados }`. Si falla, `Alert` y no se sube nada.
  2. Si hay archivo, `POST /tutorias/:id/material` (multipart, campo `archivo`). Si esta parte falla, la tutoría ya quedó asignada: se muestra un `Alert` de aviso “La tutoría quedó asignada, pero el material no se pudo subir: {mensaje}. Puedes intentarlo de nuevo desde el detalle.” y se recarga.
  3. Toast “Tutoría asignada. {Nombre} tiene 7 días para conversar.”, `refrescarContadores()` y recarga del detalle.
  - “Rechazar sugerencia” abre `ConfirmDialog` (“¿Rechazar esta sugerencia?” / “La tutoría no se asignará y no aparecerá en las tutorías del estudiante.” / confirmar “Rechazar sugerencia”). Al éxito: toast “Sugerencia rechazada.”, `refrescarContadores()` y vuelta a la bandeja.
- **`asignada` o `en_progreso`:** diseño de dos columnas en escritorio (conversación a la izquierda, materiales y plazo a la derecha). La conversación es de solo lectura para el profesor: lista de `BurbujaChat`; si está vacía, texto “La conversación aún no empieza. {Nombre} tiene hasta el {fecha} para conversar con la tutora.” En la columna lateral: `PlazoTexto` con `resaltar` si vence en ≤ 2 días, material actual (enlace “Abrir material” con `target="_blank" rel="noopener noreferrer"` si existe) y hoja “Material de apoyo” con `FileDropzone` + botón “Subir material” (`POST /:id/material`; toast “Material adjunto a la tutoría.” y recarga).
- **`completada`:** `TarjetaReporte` con `mostrarLectura` y `onMarcarLeido` (`PATCH /:id/reporte/leido`; actualiza el reporte en el estado local con `setData`, toast “Informe marcado como leído.”). Debajo, la conversación completa en solo lectura. En móvil el informe va primero.
- **`vencida`:** `Alert` de peligro “El plazo de 7 días terminó sin completar la tutoría. El estudiante ya no puede enviar mensajes.” y conversación en solo lectura si existe.
- **`rechazada`:** `Alert` neutral “Esta sugerencia fue rechazada.” y sin acciones.

```
Tutorías / Tutoría de Ana Pérez                                  [Sugerida]
Cálculo I (Demo) (DEMO101), Corte 1: Primer corte
┌──────────────────────────────────────────────────────────────────────────┐
│ Revisar y asignar                                                        │
│ Temas para la tutoría                          2 de 50 seleccionados     │
│ Corte 1: Primer corte                                                    │
│ [x] Límites y continuidad                                                │
│ [x] Derivadas: reglas básicas                                            │
│ Corte 2: Segundo corte                                                   │
│ [ ] Integrales definidas                                                 │
│                                                                          │
│ Material de apoyo (opcional)                                             │
│ ┌──────────────────────────────────────────────────────────────────────┐ │
│ │ Arrastra el archivo aquí o elige uno                                 │ │
│ │ PDF, TXT o DOCX de hasta 5 MB                                        │ │
│ └──────────────────────────────────────────────────────────────────────┘ │
│ [ Rechazar sugerencia ]                            [ Aprobar y asignar ]  │
└──────────────────────────────────────────────────────────────────────────┘
```

```
Tutoría de Bruno Díaz                                            [En progreso]
Cálculo I (Demo) (DEMO101), Corte 1: Primer corte
┌──────────────────────────────────────────────────┬───────────────────────────┐
│ Conversación (solo lectura)                      │ Material de apoyo         │
│ ┌──────────────────────────────────────────────┐ │ Abrir material            │
│ │ [Tutora IA]                                  │ │                           │
│ │ Para empezar, ¿qué entiendes por derivada?   │ │ Vence en 2 días (23 dic)  │
│ └──────────────────────────────────────────────┘ │                           │
│                     ┌────────────────────────────┐ │ Material de apoyo         │
│                     │ [Estudiante]               │ │ ┌───────────────────────┐ │
│                     │ Es la pendiente de la recta│ │ │ Arrastra un archivo   │ │
│                     └────────────────────────────┘ │ └───────────────────────┘ │
│                                                  │ [ Subir material ]        │
└──────────────────────────────────────────────────┴───────────────────────────┘
```

**Estados:** carga con `Skeleton` de encabezado y dos hojas; error con `ErrorState` (“No pudimos abrir esta tutoría.” y “Reintentar” si no es 404/403; el enlace “Tutorías” del encabezado sigue disponible); error de aprobar/rechazar/subir/marcar con `Alert` dentro de la hoja correspondiente; éxito con toast y recarga.

### 10.6 Profesor: `/profesor/alertas`

**Objetivo:** atender primero lo que el sistema marcó como importante y dejar constancia de que se leyó.

**Datos:** `GET /alertas?leida=` con `?leida=false` (Sin leer), `?leida=true` (Leídas) o sin parámetro (Todas). El filtro vive en la URL; por defecto, “Sin leer”. `PATCH /alertas/:id/leida` para marcar.

**Composición:**

- `PageHeader`: “Alertas”, descripción “Avisos de riesgo académico o de asistencia generados por el sistema.”; en `acciones`, `Badge` o texto con el conteo de `useAppShell().contadores.alertas` si está disponible.
- `Tabs` con Sin leer (contador de `contadores.alertas`), Leídas y Todas.
- Lista de `ItemAlerta`; cada tarjeta muestra badge de severidad, tipo, mensaje, fecha, enlace “Ver tutoría relacionada” si `tutoria_id` existe y botón “Marcar como leída” si no está leída. Mientras se marca una, su botón queda `cargando` (`marcandoId`).
- Al marcar: `PATCH /alertas/:id/leida`; si la pestaña es “Sin leer”, el elemento se quita de la lista con `setData`; si es “Leídas” o “Todas”, se actualiza `leida: true` y `leida_en`. Toast “Alerta marcada como leída.” y `refrescarContadores()`.

```
Alertas                                                    3 sin leer
[ Sin leer (3) ] [ Leídas ] [ Todas ]
┌──────────────────────────────────────────────────────────────────────────┐
│ [Severidad alta]  Bajo rendimiento                    21 dic 2026, 09:14│
│ Ana Pérez: promedio 8,45 por debajo de 10; dos evaluaciones con nota     │
│ menor a 10 en el Corte 1.                                                │
│ Ver tutoría relacionada                              [ Marcar como leída]│
└──────────────────────────────────────────────────────────────────────────┘
┌──────────────────────────────────────────────────────────────────────────┐
│ [Severidad media]  Inasistencia                       21 dic 2026, 09:14│
│ Bruno Díaz: 2 ausencias en el Corte 1.                                   │
│ Ver tutoría relacionada                              [ Marcar como leída]│
└──────────────────────────────────────────────────────────────────────────┘
```

**Estados:** carga con `Skeleton` de dos tarjetas; vacío sin filtro “No hay alertas. Cuando el sistema detecte bajo rendimiento o inasistencias, aparecerán aquí.”; vacío en “Sin leer” “No tienes alertas sin leer. Todo está al día.”; vacío en “Leídas” “Aún no has marcado alertas como leídas.”; error de carga con `ErrorState`; error al marcar con `Alert` sobre la lista sin quitar el elemento.

### 10.7 Estudiante: `/estudiante/materias`

**Objetivo:** responder “¿cómo voy en mis materias?” en una sola pantalla, con la nota y el riesgo visibles.

**Datos:** un `useResource` que carga `GET /materias` y, con la misma señal, `Promise.all` de `GET /estudiante/materias/:id/notas` para cada materia y `GET /tutorias`. Devuelve `{ materias: materias.map((m, i) => ({ ...m, notas: notas[i] })), tutorias }`.

**Cálculo en cliente (solo presentación):**

- `promedio` de cada materia = `notas.nota_final` (puede ser `null`).
- `enRiesgo` = `promedio != null && promedio < materia.nota_aprobatoria`.
- `promedioGeneral` = media de los `nota_final` no nulos; `null` si ninguna materia tiene notas.
- `tutoriasAbiertas` = tutorías en `asignada` o `en_progreso`.

**Composición:**

- `PageHeader`: “Mis materias”, descripción “Tu periodo {periodo} y el avance de cada materia.” (si hay materias; si no, sin descripción).
- Franja superior: bloque “Promedio general” con `display-lg` en Instrument Serif (`formatearNota(promedioGeneral)` o “Sin notas todavía” y ayuda “Calculado con las materias que ya tienen notas”) y bloque “Tutorías abiertas” con la cifra y un enlace “Ver mis tutorías” si es mayor que cero.
- Rejilla de `TarjetaMateria` con `rol="estudiante"`, `resumen={{ promedio, enRiesgo }}`, `a={`/estudiante/materias/${materia.id}`}`.
- **Marcador (uno solo):** si hay materias en riesgo, se aplica `resaltar` a la tarjeta con el promedio más bajo; si no hay ninguna en riesgo pero sí tutorías abiertas, el marcador va en la cifra de tutorías abiertas. Nunca en ambos.

```
Mis materias
Tu periodo 2026-1 y el avance de cada materia.
┌──────────────────────────────┐  ┌──────────────────────────────┐
│ Promedio general             │  │ Tutorías abiertas            │
│ 12,40                        │  │ 1           Ver mis tutorías │
└──────────────────────────────┘  └──────────────────────────────┘
┌──────────────────────────────────────┐ ┌──────────────────────────────────────┐
│ DEMO101                    [En riesgo]│ │ MAT202                      [Aprobada]│
│ Cálculo I (Demo)                     │ │ Álgebra Lineal                       │
│ Periodo 2026-1                       │ │ Periodo 2026-1                       │
│ 8,50 / 20                            │ │ 15,20 / 20                           │
│ ▓▓▓▓░░░░░░░░|░░░░░░  Apruebas con 10  │ │ ▓▓▓▓▓▓▓▓░░░░|░░░░░  Apruebas con 10  │
│ Ver notas por corte                  │ │ Ver notas por corte                  │
└──────────────────────────────────────┘ └──────────────────────────────────────┘
```

**Estados:**

| Estado | Contenido |
|---|---|
| Carga | Franja y tres tarjetas `Skeleton` con `aria-busy` |
| Vacío | `EmptyState`: “Aún no tienes materias inscritas. Cuando tu profesor te inscriba, aparecerán aquí.” con botón “Ver mis tutorías” |
| Error | `ErrorState` “No pudimos cargar tus materias.” + “Reintentar” (si falla una sola materia, se muestra el error general; no hay datos parciales engañosos) |
| Éxito | Franja, tarjetas y marcador único |

### 10.8 Estudiante: `/estudiante/materias/:id`

**Objetivo:** entender la nota final y de dónde sale, corte por corte y evaluación por evaluación.

**Datos:** `GET /estudiante/materias/:id/notas`, que devuelve `{ materia: { id, codigo, nombre, escala_maxima, nota_aprobatoria }, inscripcion_id, cortes: [{ id, numero_corte, nombre_corte, ponderacion_corte, evaluaciones: [{ id, titulo, ponderacion, nota_maxima, calificacion_obtenida }], nota_corte, completa, evaluaciones_calificadas }], nota_final }`.

**Composición:**

- `PageHeader` con `volver={{ a: '/estudiante/materias', etiqueta: 'Mis materias' }}`, título `materia.nombre`, descripción `${materia.codigo}`.
- Bloque héroe: etiqueta “Nota final”, cifra `display-lg` con `formatearNota(nota_final)` (o “Sin nota todavía”) y texto “Apruebas con {nota_aprobatoria} de {escala_maxima}.” Si `nota_final` es `null`: “Se calcula cuando tengas al menos una evaluación calificada.” Si hay cortes sin completar: “Es una nota proyectada con los cortes que ya tienen notas.” Si `nota_final < nota_aprobatoria`, la cifra lleva el marcador de la pantalla y un `Badge` de peligro “En riesgo”; si no, `Badge` ok “Aprobada” cuando hay nota.
- Una `Sheet` por corte, en orden 1 a 4. Cabecera: `Corte {numero_corte}: {nombre_corte}`, descripción “Ponderación {ponderacion_corte}% del curso.”, acciones: `Badge` “Completo” (ok) o “En curso” (aviso) y la cifra “Nota del corte: {nota_corte}” con `ProgressBar` (máximo `escala_maxima`, umbral `nota_aprobatoria`). Si no hay nota de corte, “Sin notas todavía”.
- Dentro de la hoja, `Tabla` con columnas Evaluación, Ponderación, Nota máxima y Calificación. Cada fila muestra `titulo`, `ponderacion%`, `nota_maxima` y la calificación formateada o “Sin calificar”. Si la evaluación tiene nota, debajo de la cifra va una `ProgressBar` fina sin umbral.
- Sin sección de asistencia: el endpoint del estudiante no expone `% asistencia` (§18). No se inventa ni se muestra un dato vacío.
- En móvil, las tablas se desplazan horizontalmente; el nombre de la evaluación queda en la primera columna fija.

```
Mis materias / Cálculo I (Demo)
Nota final
8,50 / 20   [En riesgo]        Apruebas con 10 de 20.
Es una nota proyectada con los cortes que ya tienen notas.
┌────────────────────────────────────────────────────────────────────────────┐
│ Corte 1: Primer corte                  [En curso]   Nota del corte: 8,45   │
│ Ponderación 25% del curso.                          ▓▓▓▓▓▓░░░░░░|░░░░░░░    │
│ ┌──────────────────────┬──────────────┬──────────────┬───────────────────┐ │
│ │ Evaluación           │ Ponderación  │ Nota máxima  │ Calificación      │ │
│ ├──────────────────────┼──────────────┼──────────────┼───────────────────┤ │
│ │ Parcial 1            │ 30%          │ 20           │ 8,00  ▓▓▓▓░░░░░░  │ │
│ │ Taller 1             │ 20%          │ 20           │ 9,00  ▓▓▓▓▓░░░░░  │ │
│ │ Examen final         │ 50%          │ 20           │ Sin calificar     │ │
│ └──────────────────────┴──────────────┴──────────────┴───────────────────┘ │
└────────────────────────────────────────────────────────────────────────────┘
┌────────────────────────────────────────────────────────────────────────────┐
│ Corte 2: Segundo corte                 [En curso]   Sin notas todavía       │
│ Ponderación 25% del curso.                                                 │
│ Este corte aún no tiene evaluaciones.                                      │
└────────────────────────────────────────────────────────────────────────────┘
```

**Estados:**

| Estado | Contenido |
|---|---|
| Carga | Héroe `Skeleton` y dos hojas `Skeleton` |
| Vacío de cortes | `EmptyState`: “Esta materia aún no tiene cortes configurados. Tu profesor los publicará pronto.” |
| Corte sin evaluaciones | Texto dentro de la hoja: “Este corte aún no tiene evaluaciones.” |
| Evaluaciones sin calificar | La fila muestra “Sin calificar”; la nota de corte dice “Sin notas todavía” |
| Error 404/403 | `ErrorState` con “No encontramos esta materia o no estás inscrito en ella.” |
| Otro error | `ErrorState` “No pudimos cargar tus notas.” + “Reintentar” |

### 10.9 Estudiante: `/estudiante/tutorias`

**Objetivo:** ver sus tutorías, entrar a la conversación abierta y volver a leer informes anteriores.

**Datos:** `GET /tutorias` una vez; el filtro se aplica en memoria y vive en `?estado=abiertas|completadas|cerradas|todas` (por defecto `abiertas`). `abiertas` = `asignada` + `en_progreso`; `completadas` = `completada`; `cerradas` = `vencida` + `rechazada`; `todas` = sin filtro.

**Composición:**

- `PageHeader`: “Mis tutorías”, descripción “Conversaciones con la tutora IA y sus informes.”, acción primaria “Solicitar tutoría” (navega a `/estudiante/solicitar`).
- `Tabs` con Abiertas, Completadas, Vencidas y rechazadas, Todas.
- Lista de `TarjetaTutoria` con `rol="estudiante"`, `a={`/estudiante/tutorias/${t.id}`}`. En Abiertas, `resaltarPlazo` se activa solo en la tarjeta con el plazo más cercano si vence en ≤ 2 días.

**Estados:** carga con `Skeleton` de dos tarjetas; sin tutorías en absoluto, `EmptyState` “Todavía no tienes tutorías. Si una materia se te complica, solicita una tutoría y conversa con la tutora.” con botón “Solicitar tutoría”; filtro sin resultados, “No tienes tutorías en esta sección.” con botón “Ver todas”; error de carga, `ErrorState` + “Reintentar”.

### 10.10 Estudiante: `/estudiante/tutorias/:id` (chat)

**Objetivo:** conversar con la tutora IA sin fricción, entender cuándo terminar y recibir un informe claro como cierre.

**Datos:** `GET /tutorias/:id`; `POST /tutorias/:id/mensajes` con `{ contenido }` devuelve `{ mensaje_estudiante, mensaje_ia, estado }`; `POST /tutorias/:id/cerrar` devuelve `{ tutoria, reporte }`. El límite es de 40 mensajes en total (`mensajes.length`); el backend rechaza con `LIMITE_MENSAJES` al llegar a 40 y con `MENSAJES_INSUFICIENTES` si se intenta cerrar sin mensajes del estudiante.

**Comportamiento del envío:**

- Al enviar, `CampoMensaje` limpia el campo y muestra `cargando`; el chat muestra el indicador “La tutora está escribiendo…” y deshabilita el envío.
- Éxito: se añaden `mensaje_estudiante` y `mensaje_ia` al estado local y se actualiza `estado` (normalmente pasa de `asignada` a `en_progreso`). El scroll baja al final.
- `IA_ERROR` (502): el backend ya guardó el mensaje del estudiante. Se muestra el `Alert` con el copy de `IA_ERROR`, se recarga el detalle para que el mensaje aparezca y `CampoMensaje` limpia el texto (no se pierde lo enviado). El estudiante puede escribir de nuevo para reintentar.
- `LIMITE_MENSAJES` o `TRANSICION_INVALIDA`: se muestra el error, se recarga el detalle y se deshabilita el compositor.
- Error de red o `500`: se muestra el `Alert`, `CampoMensaje` restaura el texto y devuelve el foco al campo.
- Finalizar: solo disponible en `en_progreso`. Abre `ConfirmDialog`; al confirmar, `POST /:id/cerrar`. Éxito: se actualiza la tutoría, se muestra `TarjetaReporte` arriba de la conversación, se oculta el compositor, se muestra el toast “Tutoría finalizada. Tu informe está listo.” y se llama `refrescarContadores()`. Errores `IA_REPORTE_INVALIDO`, `IA_NO_CONFIGURADA` o `MENSAJES_INSUFICIENTES`: `Alert` y la tutoría sigue abierta.

```
Mis tutorías / Tutoría de Cálculo I (Demo)            [En progreso]
DEMO101, Corte 1: Primer corte
[ Finalizar y generar informe ]
┌──────────────────────────────────────────────────────────────────────────┐
│ Conversación                                                             │
│ ┌──────────────────────────────────────────────────────────────────────┐ │
│ │ Tutora IA                                                            │ │
│ │ Para empezar, ¿qué entiendes por derivada?                           │ │
│ │ 09:14                                                                │ │
│ └──────────────────────────────────────────────────────────────────────┘ │
│                       ┌────────────────────────────────────────────────┐ │
│                       │ Es la pendiente de la recta tangente.          │ │
│                       │ 09:15                                          │ │
│                       └────────────────────────────────────────────────┘ │
│ ┌──────────────────────────────────────────────────────────────────────┐ │
│ │ Tutora IA                                                            │ │
│ │ Muy bien. Ahora piensa en una curva que baja: ¿cómo sería su        │ │
│ │ pendiente?                                                           │ │
│ │ 09:15                                                                │ │
│ └──────────────────────────────────────────────────────────────────────┘ │
│                                                                          │
│ ┌──────────────────────────────────────────────────────────────────────┐ │
│ │ Escribe tu pregunta                                                  │ │
│ │ Quedan 36 mensajes. Enter envía. Shift+Enter agrega una línea. 4/2000│ │
│ │                                                    [ Enviar ]        │ │
│ └──────────────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────┘
```

**Implementación de referencia:**

```jsx
// client/src/pages/estudiante/ChatTutoria.jsx
import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router';
import { BurbujaChat } from '../../components/dominio/BurbujaChat.jsx';
import { CampoMensaje } from '../../components/dominio/CampoMensaje.jsx';
import { TarjetaReporte } from '../../components/dominio/TarjetaReporte.jsx';
import { ESTADO_TUTORIA, etiquetaDe } from '../../components/dominio/etiquetas.js';
import { useAppShell } from '../../components/layout/AppShell.jsx';
import { PageHeader } from '../../components/layout/PageHeader.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.jsx';
import { ErrorState } from '../../components/ui/ErrorState.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { useResource } from '../../hooks/useResource.js';
import { api } from '../../services/api.js';
import { mensajeDeError } from '../../services/codigosError.js';
import styles from './ChatTutoria.module.css';

const LIMITE_MENSAJES = 40;

export function ChatTutoria() {
  useDocumentTitle('Tutoría');
  const { id } = useParams();
  const { refrescarContadores } = useAppShell();
  const { notificar } = useToast();
  const { data: tutoria, cargando, error, recargar, setData } = useResource(
    (signal) => api.tutorias.obtener(id, { signal }),
    [id],
  );
  const [enviando, setEnviando] = useState(false);
  const [errorAccion, setErrorAccion] = useState(null);
  const [confirmarCierre, setConfirmarCierre] = useState(false);
  const [cerrando, setCerrando] = useState(false);
  const listaRef = useRef(null);

  const mensajes = tutoria?.mensajes ?? [];
  const restantes = Math.max(0, LIMITE_MENSAJES - mensajes.length);
  const puedeEscribir =
    tutoria &&
    (tutoria.estado === 'asignada' || tutoria.estado === 'en_progreso') &&
    restantes > 0;
  const puedeFinalizar = tutoria?.estado === 'en_progreso';

  useEffect(() => {
    const lista = listaRef.current;
    if (lista) lista.scrollTop = lista.scrollHeight;
  }, [mensajes.length, enviando]);

  async function enviar(contenido) {
    setErrorAccion(null);
    setEnviando(true);
    try {
      const respuesta = await api.tutorias.enviarMensaje(id, contenido);
      setData((previa) => ({
        ...previa,
        estado: respuesta.estado,
        mensajes: [
          ...(previa.mensajes ?? []),
          respuesta.mensaje_estudiante,
          respuesta.mensaje_ia,
        ].filter(Boolean),
      }));
      return true;
    } catch (err) {
      setErrorAccion(err);
      if (
        err.code === 'IA_ERROR' ||
        err.code === 'LIMITE_MENSAJES' ||
        err.code === 'TRANSICION_INVALIDA'
      ) {
        // El mensaje del estudiante pudo quedar guardado; recargar muestra el estado real.
        recargar();
        return true;
      }
      return false;
    } finally {
      setEnviando(false);
    }
  }

  async function finalizar() {
    setCerrando(true);
    setErrorAccion(null);
    try {
      const respuesta = await api.tutorias.cerrar(id);
      setData((previa) => ({ ...previa, ...respuesta.tutoria, reporte: respuesta.reporte }));
      setConfirmarCierre(false);
      notificar('Tutoría finalizada. Tu informe está listo.');
      refrescarContadores();
    } catch (err) {
      setErrorAccion(err);
      setConfirmarCierre(false);
    } finally {
      setCerrando(false);
    }
  }

  if (cargando && !tutoria) {
    return (
      <div className="pila" aria-busy="true">
        <span className="solo-lectores">Cargando la tutoría…</span>
        <Skeleton variante="titulo" />
        <Skeleton variante="bloque" />
      </div>
    );
  }

  if (error && !tutoria) {
    return (
      <>
        <PageHeader
          titulo="Tutoría"
          volver={{ a: '/estudiante/tutorias', etiqueta: 'Mis tutorías' }}
        />
        <ErrorState
          error={error}
          titulo="No pudimos abrir esta tutoría."
          onReintentar={recargar}
        />
      </>
    );
  }

  if (!tutoria) return null;

  const estado = etiquetaDe(ESTADO_TUTORIA, tutoria.estado);
  const corte = tutoria.numero_corte
    ? `Corte ${tutoria.numero_corte}: ${tutoria.nombre_corte}`
    : 'Sin corte específico';

  return (
    <div className="pila pila--holgada">
      <PageHeader
        volver={{ a: '/estudiante/tutorias', etiqueta: 'Mis tutorías' }}
        titulo={`Tutoría de ${tutoria.materia_nombre}`}
        descripcion={`${tutoria.materia_codigo}, ${corte}`}
        acciones={
          <>
            <Badge tono={estado.tono}>{estado.texto}</Badge>
            {puedeFinalizar && (
              <Button variante="secondary" onClick={() => setConfirmarCierre(true)}>
                Finalizar y generar informe
              </Button>
            )}
          </>
        }
      />

      {tutoria.estado === 'asignada' && (
        <Alert tono="info" titulo="Empieza la conversación.">
          Cuéntale a la tutora qué tema te cuesta. Cuando envíes tu primer mensaje podrás
          finalizar la tutoría para recibir tu informe.
        </Alert>
      )}
      {tutoria.estado === 'vencida' && (
        <Alert tono="peligro" titulo="El plazo de esta tutoría terminó.">
          Ya no puedes enviar mensajes. Puedes solicitar una nueva tutoría para otro tema.
        </Alert>
      )}
      {tutoria.estado === 'rechazada' && (
        <Alert tono="aviso" titulo="Tu solicitud no fue aceptada.">
          Puedes solicitar otra tutoría para otro tema o consultar con tu profesor.
        </Alert>
      )}

      {tutoria.estado === 'completada' && tutoria.reporte && (
        <TarjetaReporte reporte={tutoria.reporte} />
      )}

      {tutoria.estado !== 'rechazada' && (
        <section className={styles.chat} aria-labelledby="titulo-conversacion">
          <h2 id="titulo-conversacion" className={styles.tituloSeccion}>Conversación</h2>
          <ol
            ref={listaRef}
            className={styles.mensajes}
            role="log"
            aria-live="polite"
            aria-relevant="additions"
            aria-label="Mensajes de la tutoría"
            tabIndex={0}
          >
            {mensajes.length === 0 && !enviando && (
              <li className={styles.vacio}>
                Aún no hay mensajes. Cuéntale a la tutora qué tema te cuesta; puedes empezar
                con una pregunta concreta.
              </li>
            )}
            {mensajes.map((mensaje) => (
              <BurbujaChat
                key={mensaje.id ?? `${mensaje.emisor}-${mensaje.created_at}`}
                mensaje={mensaje}
              />
            ))}
            {enviando && (
              <li className={styles.escribiendo}>
                <span className={styles.puntos} aria-hidden="true">
                  <span /><span /><span />
                </span>
                <span>La tutora está escribiendo…</span>
              </li>
            )}
          </ol>

          {errorAccion && (
            <Alert tono="peligro" titulo="No pudimos completar la acción.">
              {mensajeDeError(errorAccion)}
            </Alert>
          )}

          {restantes === 0 &&
            (tutoria.estado === 'asignada' || tutoria.estado === 'en_progreso') && (
              <Alert tono="aviso" titulo="Llegaste al límite de 40 mensajes.">
                Finaliza la tutoría para recibir tu informe.
              </Alert>
            )}

          {puedeEscribir && <CampoMensaje onEnviar={enviar} restantes={restantes} />}
        </section>
      )}

      <ConfirmDialog
        abierto={confirmarCierre}
        titulo="¿Finalizar la tutoría?"
        textoConfirmar="Finalizar y generar informe"
        textoCancelar="Seguir conversando"
        variante="primary"
        cargando={cerrando}
        onConfirmar={finalizar}
        onCerrar={() => setConfirmarCierre(false)}
      >
        <p>
          La tutora generará un informe con el resumen, los puntos por reforzar y las
          recomendaciones. No podrás seguir escribiendo en esta tutoría.
        </p>
      </ConfirmDialog>
    </div>
  );
}
```

```css
/* ChatTutoria.module.css (reglas clave) */
.chat { display: flex; flex-direction: column; gap: var(--esp-3); }
.tituloSeccion { font-size: var(--texto-xl); }
.mensajes {
  display: flex;
  flex-direction: column;
  gap: var(--esp-3);
  max-height: min(58dvh, 560px);
  padding: var(--esp-4);
  overflow-y: auto;
  border: 1px solid var(--borde);
  border-radius: var(--radio-panel);
  background: var(--hoja-hundida);
  overscroll-behavior: contain;
}
.mensajes:focus-visible { outline: 2px solid var(--foco); outline-offset: 2px; }
.vacio { padding: var(--esp-8) var(--esp-4); color: var(--tinta-suave); text-align: center; }
.escribiendo { display: flex; align-items: center; gap: var(--esp-2); align-self: flex-start; padding: var(--esp-2) var(--esp-4); border: 1px solid var(--ia-borde); border-radius: var(--radio-panel); background: var(--ia-bg); color: var(--ia); font-size: var(--texto-sm); }
.puntos { display: inline-flex; gap: 4px; }
.puntos span { width: 6px; height: 6px; border-radius: 50%; background: var(--ia); animation: punto 1.1s var(--ease-entrada) infinite; }
.puntos span:nth-child(2) { animation-delay: 0.15s; }
.puntos span:nth-child(3) { animation-delay: 0.3s; }
@keyframes punto {
  0%, 60%, 100% { transform: translateY(0); opacity: 0.45; }
  30% { transform: translateY(-4px); opacity: 1; }
}
```

### 10.11 Estudiante: `/estudiante/solicitar`

**Objetivo:** pedir una tutoría en tres decisiones: materia, temas y motivo.

**Datos:** `GET /materias`; al elegir materia, `GET /materias/:id/programacion` (endpoint abierto a cualquier autenticado). `POST /tutorias/solicitud` con `{ materia_id, tema_ids, motivo? }`.

**Composición:**

- `PageHeader` con `volver={{ a: '/estudiante/tutorias', etiqueta: 'Mis tutorías' }}`, título “Solicitar tutoría”, descripción “Elige la materia y los temas que quieres trabajar con la tutora. Ella te responderá en el chat.”
- `Select` Materia (obligatorio). Si el estudiante solo tiene una materia, se preselecciona. Si no tiene materias: `EmptyState` “Aún no tienes materias inscritas. No puedes solicitar tutoría hasta estar inscrito.” con botón “Volver a mis materias”.
- Al elegir materia se carga la programación y se aplana: `cortes.flatMap((corte) => corte.temas.map((tema) => ({ ...tema, numero_corte: corte.numero_corte, nombre_corte: corte.nombre_corte })))`. Se muestran en `SelectorTemas` con `leyenda="Temas que quieres trabajar"`; si no hay temas, `Alert` de aviso “Esta materia aún no tiene temas en su programación. Elige otra materia o pide a tu profesor que los agregue.” y se deshabilita el envío.
- `Textarea` Motivo (opcional, máximo 1000, contador visible, ayuda “Cuéntale a la tutora qué te cuesta de estos temas. Puedes dejarlo vacío.”).
- Botón primario “Solicitar tutoría” con `cargando`. Validación con `validarSolicitud`; errores por campo con `Input`/`Textarea`/`Alert` y foco en el primero.
- Al éxito: toast “Tutoría creada. Ya puedes escribirle a la tutora.”, `refrescarContadores()` y navegación a `/estudiante/tutorias/${resultado.id}` con `replace: true`. La tutoría nace en `asignada` con plazo de 7 días y aparece la alerta de baja severidad para el profesor.
- `SOLICITUD_ACTIVA`: `Alert` de aviso con el copy correspondiente y un botón “Ir a mis tutorías”. Otros errores: `Alert` de peligro con `mensajeDeError`.
- `useUnsavedChanges` activo si hay materia, temas o motivo escritos.

```
Solicitar tutoría
Elige la materia y los temas que quieres trabajar con la tutora.
┌──────────────────────────────────────────────────────────────────────────┐
│ Materia                                                                  │
│ [ Cálculo I (DEMO101)                                             ▾ ]    │
│                                                                          │
│ Temas que quieres trabajar                         2 de 50 seleccionados │
│ Corte 1: Primer corte                                                    │
│ [x] Límites y continuidad                                                │
│ [x] Derivadas: reglas básicas                                            │
│ Corte 2: Segundo corte                                                   │
│ [ ] Integrales definidas                                                 │
│                                                                          │
│ Motivo (opcional)                                              12 / 1000 │
│ [ Me cuesta entender la derivada como pendiente.                    ]    │
│ Cuéntale a la tutora qué te cuesta de estos temas.                       │
│                                                                          │
│ [ Solicitar tutoría ]                                                    │
└──────────────────────────────────────────────────────────────────────────┘
```

**Estados:** carga de materias con `Skeleton` de campos; carga de programación con `Skeleton` dentro de la sección de temas; error de materias con `ErrorState`; error de programación con `Alert` y botón “Reintentar” (recarga solo la programación); éxito navega al chat.

### 10.12 Admin: `/admin/usuarios`

**Objetivo:** crear y mantener profesores y administradores; los estudiantes se crean al inscribirlos en una materia.

**Datos:** `GET /usuarios?rol=&estado=`; los filtros viven en `?rol=admin|profesor|estudiante` y `?estado=activo|pendiente`. `POST /usuarios` para crear; `PATCH /usuarios/:id` parcial para editar.

**Composición:**

- `PageHeader`: “Usuarios”, descripción “Profesores y administradores con acceso al sistema.”, acción primaria “Crear usuario”.
- Filtros `Select` Rol (Todos, Administrador, Profesor, Estudiante) y Estado (Todos, Activo, Pendiente de registro), en una fila que se apila en móvil.
- `Tabla` con columnas: Nombre (y cédula debajo), Correo, Rol (`NOMBRE_ROL`), Estado (`Badge` con `ESTADO_CUENTA`) y Acciones (botón “Editar” con `aria-label` “Editar a {nombre}”).
- **Modal crear:** cédula, nombre, correo, contraseña (con botón mostrar/ocultar y ayuda “Entre 6 y 72 caracteres. El usuario puede cambiarla después.”), rol (`Select` con Administrador y Profesor; nota “Los estudiantes se crean al inscribirlos en una materia.”) y estado (Activo o Pendiente de registro; por defecto Activo). Envía `POST /usuarios`. Validación local: cédula y nombre no vacíos, `esCorreo`, `validarPassword`.
- **Modal editar:** mismos campos; contraseña vacía significa “no cambiar” (se omite del PATCH). Se envían solo los campos modificados. Si el usuario editado es el propio admin autenticado, los controles de rol y estado se deshabilitan con la ayuda “No puedes cambiar tu propio rol ni desactivar tu cuenta.”
- Errores de negocio: `CEDULA_DUPLICADA`, `CORREO_EN_USO`, `VALIDACION`, `USUARIO_NO_ENCONTRADO`, mostrados como `Alert` dentro del modal.
- Toasts: crear activo “Usuario creado. Ya puede iniciar sesión con su cédula o correo.”; crear pendiente “Usuario creado como pendiente. Podrá iniciar sesión cuando lo actives.”; editar “Usuario actualizado.”; recarga de la lista tras cada éxito.

**Estados:** carga con `Skeleton` de filas; vacío sin filtros “Aún no hay usuarios. Crea el primer profesor para que pueda configurar sus materias.” con botón “Crear usuario”; vacío con filtros “No hay usuarios con estos filtros.” con botón “Limpiar filtros”; error con `ErrorState`.

### 10.13 Admin: `/admin/materias` y `/admin/materias/:id/programacion`

**Objetivo:** crear materias, asignar docentes, ajustar umbrales y abrir la programación.

**Datos:** un `useResource` con `Promise.all([api.materias.listar(), api.usuarios.listar({ rol: 'profesor' })])` para tener el nombre del docente de cada materia. Crear con `POST /materias`; editar con `PATCH /materias/:id`; eliminar con `DELETE /materias/:id`.

**Composición de `/admin/materias`:**

- `PageHeader`: “Materias”, descripción “Crea materias, asigna un docente y define los umbrales de aprobación.”, acción primaria “Crear materia” (deshabilitada si no hay profesores, con un `Alert` arriba de la tabla: “Primero crea un profesor para poder asignarle una materia.” y botón “Ir a Usuarios”).
- `Tabla` con columnas: Código, Materia (nombre y periodo), Docente (nombre del profesor o “Sin asignar”), Umbrales (“Aprueba con 10 de 20. Asistencia mínima 75%.”), Acciones: enlace “Programación” a `/admin/materias/:id/programacion`, botón “Editar” y botón “Eliminar” (variante ghost/peligro).
- **Modal crear/editar:** código, nombre, periodo, docente (`Select` con profesores; si está pendiente se muestra “(pendiente)”), escala máxima (20), nota aprobatoria (10), porcentaje mínimo de asistencia (75), máximo de ausencias (4). Todos los numéricos se convierten con `Number` antes de enviar. Validación local: aprobatoria ≤ escala, asistencia entre 0 y 100, ausencias entero positivo, campos obligatorios. Al crear, toast “Materia creada. Ya puedes configurar su programación.”; al editar, “Materia actualizada.”.
- **Eliminar:** `ConfirmDialog` con título `¿Eliminar ${materia.nombre}?`, cuerpo “Se eliminará la materia junto con sus datos asociados. Esta acción no se puede deshacer.” y confirmar “Eliminar materia” (variante peligro). Error `REFERENCIA_INVALIDA` o `CONFLICTO` dentro del diálogo o como toast de error; éxito “Materia eliminada.” y recarga.

```
Materias                                                  [ Crear materia ]
Crea materias, asigna un docente y define los umbrales de aprobación.
┌──────────┬────────────────────────┬──────────────────┬──────────────────────┬────────────────────────────┐
│ Código   │ Materia                │ Docente          │ Umbrales             │ Acciones                   │
├──────────┼────────────────────────┼──────────────────┼──────────────────────┼────────────────────────────┤
│ DEMO101  │ Cálculo I (Demo)       │ Profesor Demo    │ Aprueba con 10 de 20.│ Programación  Editar  Elim.│
│          │ Periodo 2026-1         │                  │ Asistencia mínima 75%│                            │
└──────────┴────────────────────────┴──────────────────┴──────────────────────┴────────────────────────────┘
```

**`/admin/materias/:id/programacion`:** carga `GET /materias/:id` y `GET /materias/:id/programacion` en un solo `useResource`; `PageHeader` con `volver={{ a: '/admin/materias', etiqueta: 'Materias' }}`, título `Programación de ${materia.nombre}`, descripción `${materia.codigo}, periodo ${materia.periodo}`; renderiza `EditorProgramacion` con las mismas operaciones que la pestaña del profesor. Carga con `Skeleton`, error con `ErrorState` y éxito con toast “Programación guardada. Las ponderaciones suman 100%.”.

**Estados de `/admin/materias`:** carga con `Skeleton` de filas; vacío “Aún no hay materias. Crea la primera y asígnale un docente.” con botón “Crear materia” (si hay profesores) o el `Alert` de profesores; error con `ErrorState`; errores de formulario dentro del modal.

### 10.14 `*`: página no encontrada

`NoEncontrada` muestra “404” en Instrument Serif, `h1` “No encontramos esta página.”, texto “Revisa la dirección o vuelve al inicio.” y un enlace: “Volver al inicio” (a `inicioPorRol(usuario.rol)`) si hay sesión, o “Ir a iniciar sesión” si no. Se usa el mismo `contenedor` y `useDocumentTitle('Página no encontrada')`.

---

## 11. Catálogo consolidado de estados

Cada pantalla tiene tres estados obligatorios (DoD Fase 6) además del estado con datos. Este catálogo es la referencia para revisar que ninguna quede incompleta y para no repetir copy distinto para la misma situación.

### 11.1 Reglas generales

1. **Carga:** `Skeleton` con la forma del contenido real (tarjetas, filas, hojas) dentro de una región con `aria-busy="true"` y un texto `solo-lectores` (“Cargando tus materias…”). El `Spinner` se reserva para sesión y botones; nunca se centra un spinner en una página que ya tiene encabezado.
2. **Recarga con datos previos:** si `cargando` es verdadero pero ya hay `data`, no se reemplaza el contenido por esqueletos; se mantiene visible y se deshabilita la acción en curso. El `Skeleton` solo aparece en la carga inicial.
3. **Vacío:** distingue “todavía no hay nada” (explica qué lo creará) de “no hay resultados para este filtro” (ofrece limpiar el filtro). Tono informativo, sin icono de error, con una acción siguiente concreta.
4. **Error de carga:** `ErrorState` con título específico de la pantalla, el mensaje mapeado por `code`, y “Reintentar” cuando tiene sentido reintentar (red, 5xx). En 403/404 el botón se reemplaza por un enlace de salida (volver al listado o al inicio).
5. **Error de acción:** siempre inline y cerca del control que lo provocó (`Alert` en la hoja o dentro del modal); el borrador se conserva y el foco se mueve al primer campo con error. Los toasts son solo para éxito o información transitoria.
6. **Éxito:** toast corto en pasado (“Guardamos 6 notas.”), actualización del estado con la respuesta del servidor o `recargar()`, y `refrescarContadores()` cuando la acción cambia tutorías o alertas pendientes.
7. **Doble envío:** todo botón de mutación usa `cargando` (deshabilitado + spinner + `aria-busy`); los formularios ignoran `submit` mientras están enviando.
8. **Recursos secundarios:** si falla un recurso accesorio (contadores de navegación, selector de materias), la pantalla principal sigue funcionando y el recurso secundario muestra su propio estado reducido.

### 11.2 Tabla por pantalla

| Pantalla | Carga | Vacío | Error |
|---|---|---|---|
| Login | Botón `cargando` | No aplica | `Alert` de peligro con `mensajeDeError` (credenciales, demasiados intentos, conexión) |
| Activar cuenta | Botón `cargando` | No aplica | `Alert` de peligro (no está en nómina, cuenta activa con enlace a login, correo no coincide, correo en uso) |
| Profesor: Mis materias | Franja y 3 tarjetas `Skeleton` | “Aún no tienes materias asignadas. Pide al administrador que te asigne una materia en este periodo.” | `ErrorState` “No pudimos cargar tus materias.” |
| Profesor: Materia, Resumen | 2 hojas `Skeleton` | Cifras en 0 y `Alert` informativo para inscribir estudiantes | `ErrorState` “No pudimos cargar esta materia.” |
| Profesor: Materia, Programación | Acordeones `Skeleton` | “Esta materia aún no tiene programación. Crea los 4 cortes o importa la plantilla.” con “Crear programación inicial” e “Importar plantilla” | `ErrorState` al cargar; `Alert` dentro del acordeón al guardar |
| Profesor: Materia, Estudiantes | Filas `Skeleton` | “Aún no hay estudiantes en esta materia. Inscribe al primero con su cédula y nombre.” | `ErrorState` “No pudimos cargar la nómina.”; errores de alta dentro del modal |
| Profesor: Materia, Notas | Barra y tabla `Skeleton` | Sin cortes: “Esta materia aún no tiene cortes. Configura la programación para cargar notas.” Sin estudiantes: “Aún no hay estudiantes inscritos. Inscríbelos en la pestaña Estudiantes para cargar notas.” Corte sin notas: matriz vacía con texto informativo | `ErrorState` “No pudimos cargar las notas de este corte.”; `Alert` en la hoja al guardar; `Alert` con filas al importar |
| Profesor: Materia, Asistencia | Filas `Skeleton` | “Aún no hay estudiantes inscritos. Inscríbelos para registrar asistencia.” | `ErrorState` “No pudimos cargar la asistencia de esta fecha.”; `Alert` al guardar o importar |
| Profesor: Tutorías | 2 o 3 tarjetas `Skeleton` | Sin filtros: “Aún no hay tutorías. Cuando registres notas o asistencias y recalcules el riesgo, aparecerán aquí las sugerencias.” Con filtro: “No hay tutorías en este estado.” | `ErrorState` “No pudimos cargar las tutorías.”; error de creación dentro del modal |
| Profesor: Detalle de tutoría | Encabezado y 2 hojas `Skeleton` | Conversación: “La conversación aún no empieza. {Nombre} tiene hasta el {fecha} para conversar con la tutora.” | `ErrorState` “No pudimos abrir esta tutoría.”; errores de aprobar, rechazar, subir o marcar dentro de su hoja |
| Profesor: Alertas | 2 tarjetas `Skeleton` | Sin leer: “No tienes alertas sin leer. Todo está al día.” Leídas: “Aún no has marcado alertas como leídas.” Todas: “No hay alertas. Cuando el sistema detecte bajo rendimiento o inasistencias, aparecerán aquí.” | `ErrorState` “No pudimos cargar las alertas.”; error al marcar como `Alert` sobre la lista |
| Estudiante: Mis materias | Franja y 3 tarjetas `Skeleton` | “Aún no tienes materias inscritas. Cuando tu profesor te inscriba, aparecerán aquí.” con “Ver mis tutorías” | `ErrorState` “No pudimos cargar tus materias.” |
| Estudiante: Detalle de materia | Héroe y 2 hojas `Skeleton` | “Esta materia aún no tiene cortes configurados. Tu profesor los publicará pronto.” Corte sin evaluaciones: texto dentro de la hoja | 403/404: “No encontramos esta materia o no estás inscrito en ella.” Otro: `ErrorState` “No pudimos cargar tus notas.” |
| Estudiante: Mis tutorías | 2 tarjetas `Skeleton` | Sin tutorías: “Todavía no tienes tutorías. Si una materia se te complica, solicita una tutoría y conversa con la tutora.” Con filtro: “No tienes tutorías en esta sección.” | `ErrorState` “No pudimos cargar tus tutorías.” |
| Estudiante: Chat | Encabezado y bloque `Skeleton` | “Aún no hay mensajes. Cuéntale a la tutora qué tema te cuesta; puedes empezar con una pregunta concreta.” | `ErrorState` “No pudimos abrir esta tutoría.”; `Alert` de acción con `IA_ERROR`, `LIMITE_MENSAJES`, `IA_REPORTE_INVALIDO`, `MENSAJES_INSUFICIENTES` |
| Estudiante: Solicitar tutoría | Campos `Skeleton`; temas `Skeleton` al cargar programación | Sin materias: “Aún no tienes materias inscritas. No puedes solicitar tutoría hasta estar inscrito.” Materia sin temas: `Alert` de aviso | `ErrorState` al cargar materias; `Alert` con “Reintentar” si falla la programación; `SOLICITUD_ACTIVA` con enlace a Mis tutorías |
| Admin: Usuarios | Filas `Skeleton` | Sin filtros: “Aún no hay usuarios. Crea el primer profesor para que pueda configurar sus materias.” Con filtros: “No hay usuarios con estos filtros.” | `ErrorState` “No pudimos cargar los usuarios.”; errores dentro del modal |
| Admin: Materias | Filas `Skeleton` | “Aún no hay materias. Crea la primera y asígnale un docente.” | `ErrorState` “No pudimos cargar las materias.”; errores de crear, editar o eliminar en modal o `ConfirmDialog` |
| Admin: Programación | Hojas `Skeleton` | Igual que la pestaña Programación del profesor | `ErrorState` “No pudimos cargar la programación.”; `Alert` por corte |
| No encontrada | No aplica | No aplica | Es en sí el estado de error de ruta: “404. No encontramos esta página.” |

### 11.3 Errores que no son de pantalla

| Situación | Dónde se muestra | Copy |
|---|---|---|
| `401` en petición autenticada | `RequireAuth` redirige a `/login` | `Alert` de aviso “Tu sesión expiró. Inicia sesión de nuevo para continuar.” |
| Sin conexión (`SIN_CONEXION`) | `ErrorState` o `Alert` de la acción | “No pudimos conectarnos con el servidor. Revisa tu conexión e inténtalo de nuevo.” |
| `429` (`DEMASIADAS_SOLICITUDES`) | `Alert` en Login | “Hiciste demasiados intentos. Espera unos minutos antes de volver a intentar.” |
| `502` de IA al enviar mensaje | `Alert` en el chat | “La tutora no pudo responder en este momento. Tu mensaje quedó guardado; escríbele de nuevo para reintentar.” |
| `502` de IA al cerrar | `Alert` en el chat; la tutoría sigue abierta | “No pudimos generar un informe válido. La tutoría sigue abierta; vuelve a intentar finalizarla.” |
| `503` de IA | `Alert` en el chat o al cerrar | “La tutora IA no está configurada en este entorno. Avisa al administrador.” |
| `503` de almacenamiento | `Alert` al subir material o importar | “El almacenamiento de archivos no está configurado. Avisa al administrador.” |

---

## 12. Accesibilidad (WCAG 2.2 AA)

La accesibilidad no es una capa final: cada componente del catálogo ya nace con semántica nativa, foco visible y nombre accesible. Esta sección fija los criterios que se verifican en revisión y en las pruebas automáticas.

### 12.1 Estructura y navegación

- `<html lang="es">`; un solo `h1` por página (`PageHeader` o el título del chat); jerarquía `h1 → h2 → h3` sin saltos. Los títulos de `Sheet` y `TarjetaReporte` son `h2`; los subtítulos internos, `h3`.
- Regiones: `<aside>` y `<nav aria-label="Navegación principal">` en `AppShell`, `<main id="contenido-principal">` con `tabIndex={-1}`. En móvil hay una sola `nav` visible a la vez; la barra lateral y la inferior comparten `aria-label` porque nunca coexisten.
- Enlace “Saltar al contenido” como primer elemento enfocable; aparece con foco visible.
- Al cambiar de ruta, el foco se mueve al `h1` de la nueva página (`tabIndex={-1}`, sin contorno al recibir foco programático) y `useDocumentTitle` actualiza el título de la pestaña.
- El elemento activo de navegación usa `NavLink` (`aria-current="page"` automático) además del lomo y el peso; nunca solo el color.
- `NoEncontrada` y las páginas de error ofrecen siempre una salida (inicio de sesión, inicio por rol o volver al listado).

### 12.2 Teclado y foco

| Componente | Comportamiento de teclado |
|---|---|
| Enlaces y botones | `Tab` / `Shift+Tab`; `Enter` y `Espacio` activan. Botones de icono con `aria-label` visible o `etiqueta` obligatoria |
| `Modal` y `ConfirmDialog` | `<dialog>` nativo: `showModal()` enfoca el primer control, atrapa el foco, `Escape` cierra (salvo mientras `cargando`), al cerrar devuelve el foco al disparador. Foco inicial en “Cancelar” en acciones destructivas |
| `MenuCuenta` | `popover="auto"`: `Enter` o `Espacio` abre, `Escape` cierra y devuelve el foco al botón; `Tab` recorre los elementos del menú |
| `Tabs` | `role="tablist"`, flechas izquierda y derecha mueven y activan, `Home` y `End` a los extremos, `Tab` entra al panel |
| `FileDropzone` | El input real recibe foco con `Tab` y se activa con `Enter` o `Espacio`; arrastrar es una alternativa, nunca el único camino (WCAG 2.5.7) |
| `ControlAsistencia` | Una parada de tabulación por estudiante; flechas cambian entre Presente, Ausente y Justificado |
| `SelectorTemas` | `Tab` por checkbox; `Espacio` alterna; el contador en vivo anuncia el cambio |
| `CampoMensaje` | `Enter` envía en puntero fino, `Shift+Enter` inserta salto; en táctil se usa el botón |
| `Tabla` | La región `role="region"` con `tabIndex={0}` se desplaza horizontalmente con flechas cuando tiene scroll |
| `BarraGuardado` | Sticky pero nunca tapa el control enfocado: `scroll-padding-bottom` reserva su altura (§12.4) |

- El indicador de foco es siempre visible: `outline: 2px solid var(--foco); outline-offset: 2px` (o `-2px` dentro de controles compuestos). Nunca `outline: none` sin sustituto.
- Los modales no se implementan a mano: el `<dialog>` nativo resuelve `aria-modal`, foco atrapado, fondo inerte y `Escape`. El único código propio es el cierre al hacer clic en el fondo y la restauración del foco.
- Los cambios de estado que no mueven el foco se anuncian con regiones vivas: toasts (`aria-live="polite"`), lista de mensajes del chat (`role="log"`), contador de temas, contador de caracteres restantes.

### 12.3 Color, contraste y significado

- Todos los pares de la paleta usados en texto cumplen 4,5:1 y los elementos de interfaz 3:1 (verificados en §4.2). El marcador (`#FFE066`) solo se usa detrás de tinta `#14213D` o tinta suave oscurecida, nunca con texto claro.
- El estado nunca se comunica solo con color: las tutorías llevan `Badge` con texto además del lomo; las alertas llevan severidad escrita; la asistencia activa cambia fondo, color y peso; las celdas con error llevan borde rojo, `aria-invalid` y texto.
- Las cifras grandes usan `tabular-nums` y siempre incluyen unidad o escala (“8,50 / 20”, “75%”) para que no dependan del contexto visual.
- El texto de la IA y los informes se muestran como texto plano con `white-space: pre-wrap`; no se usan imágenes de texto.
- Los iconos decorativos llevan `aria-hidden="true"`; los que comunican algo van acompañados de texto visible o `aria-label`.

### 12.4 Reflujo, zoom y objetivos táctiles

- Diseño móvil primero desde 320 px; sin scroll horizontal de página a 320 px ni a 400% de zoom. Las tablas anchas tienen su propio scroll horizontal con la primera columna fija.
- Objetivos táctiles: mínimo 44 × 44 px en `@media (pointer: coarse)` para botones, celdas, radios y enlaces de navegación; mínimo 24 × 24 px (WCAG 2.5.8) en escritorio. Los botones de icono dentro de filas mantienen 40 px y separación de 8 px.
- Texto ampliable al 200% sin pérdida de contenido; se usan `rem` para tipografía y espaciados, y `min-height` en lugar de `height` fija en controles.
- Elementos fijos y sticky: `html { scroll-padding-top: calc(56px + var(--esp-4)); scroll-padding-bottom: calc(64px + var(--esp-8)); }` en móvil, y `scroll-padding-top: var(--esp-6)` en escritorio. `BarraGuardado` se ancla por encima de la navegación inferior y el `main` reserva espacio inferior para que el último campo siempre pueda desplazarse por encima de ella (WCAG 2.4.11, foco no oscurecido).
- Las hojas no usan `overflow: hidden` en el contenedor de página; el único `overflow: clip` es el de `Sheet`, que no recorta foco porque no tiene controles posicionados fuera.

### 12.5 Formularios y prevención de errores

- Cada control tiene `<label>` visible asociado por `id`; la ayuda va en `aria-describedby` y el error en `aria-errormessage` o en el mismo `aria-describedby` con `role="alert"`.
- `aria-invalid="true"` solo cuando hay error; el mensaje explica cómo corregir (“Usa solo números. Por ejemplo, 14,5.”) y no solo qué falló.
- Al enviar con errores, el foco va al primer campo inválido y el resumen se anuncia en un `Alert` de peligro.
- `autocomplete` correcto: `username`, `current-password`, `new-password`, `email`, `name`. Se permite pegar en todos los campos, incluida la contraseña (WCAG 3.3.8).
- No hay pruebas cognitivas, captchas ni límites de tiempo en formularios. El único límite es el de mensajes del chat, visible como contador desde el primer mensaje.
- Las acciones destructivas (rechazar sugerencia, eliminar materia, finalizar tutoría) piden confirmación con un `ConfirmDialog` que nombra el objeto y la consecuencia.
- En asistencia, los cambios se guardan solo al pulsar “Guardar asistencia”; la `BarraGuardado` y el bloqueo del selector de fecha evitan perder el trabajo.
- Los datos ya escritos no se piden dos veces: al activar la cuenta y volver a login, el correo se precarga; al elegir materia en “Solicitar tutoría”, los temas se cargan de inmediato.

### 12.6 Movimiento y preferencias

- Todo el movimiento está bajo `@media (prefers-reduced-motion: no-preference)` (o se anula en `reduce`, §6.2). Sin `prefers-reduced-motion`, las animaciones no superan 320 ms salvo bucles funcionales (spinner, puntos de escritura) que no parpadean más de tres veces por segundo.
- No hay contenido que parpadee, se reproduzca automáticamente ni se mueva de forma continua en segundo plano.
- `@media (prefers-contrast: more)` opcional: aumentar el grosor de bordes a 2 px y quitar sombras decorativas. No es requisito del MVP.

### 12.7 Verificación

| Criterio WCAG 2.2 AA | Cómo se cumple | Cómo se comprueba |
|---|---|---|
| 1.3.1 Información y relaciones | HTML semántico, `fieldset`/`legend`, `table`/`th`, `dl` | Revisión + axe |
| 1.4.3 / 1.4.11 Contraste | Paleta verificada en §4.2 | Cálculo documentado + revisión visual |
| 1.4.4 / 1.4.10 Reflujo y zoom | Móvil primero, `rem`, tablas con scroll propio | 320 px y zoom 400% |
| 2.1.1 / 2.1.2 Teclado y sin trampas | Controles nativos, `<dialog>` nativo, `Escape` | Recorrido manual con teclado |
| 2.4.3 Orden del foco | DOM en orden visual; sin `tabIndex` positivos | Revisión de código |
| 2.4.7 Foco visible | `outline` de 2 px en `:focus-visible` | Revisión visual |
| 2.4.11 Foco no oscurecido | `scroll-padding`, espacio reservado para barras | Prueba con `BarraGuardado` visible |
| 2.5.7 Movimientos de arrastre | `FileDropzone` tiene selección por botón | Prueba con teclado |
| 2.5.8 Tamaño del objetivo | 44 px táctil, 24 px escritorio | Medición en DevTools |
| 3.3.1 / 3.3.3 Errores | Mensajes por campo, foco al primero, sugerencia de corrección | Pruebas de Login, Notas y Programación |
| 3.3.7 Entrada redundante | Correo precargado tras activar; sin pedir datos ya conocidos | Flujo de activación |
| 3.3.8 Autenticación accesible | Sin captcha, sin pruebas cognitivas, pegar permitido, mostrar contraseña | Prueba manual en Login y Activar |
| 4.1.2 Nombre, función, valor | Roles nativos, `aria-*` solo cuando falta semántica | axe |
| 4.1.3 Mensajes de estado | `aria-live`, `role="log"`, `role="alert"` | axe + lector de pantalla |

---

## 13. Seguridad del cliente

El frontend no es una barrera de seguridad: quien controla el navegador puede leer el JavaScript, el `localStorage` y modificar peticiones. La autorización real vive en el backend (rol, propiedad y reglas de negocio). Aun así, el cliente debe reducir la superficie de ataque y no filtrar información.

### 13.1 Límites y amenazas que sí importan en la SPA

| Amenaza | Mitigación en el cliente |
|---|---|
| XSS almacenado o reflejado (nombres, motivos, mensajes de IA, informes) | React escapa por defecto; prohibido `dangerouslySetInnerHTML`, `eval`, `new Function` e insertar HTML con `innerHTML`. El contenido de IA y los informes se renderizan como texto plano |
| Robo del token por XSS | El token vive en `localStorage` (decisión aceptada del proyecto) y se mitiga con CSP, sin scripts de terceros, dependencias mínimas y cierre de sesión ante `401`. No se guarda en cookies ni en la URL |
| Redirección abierta en login | `state.desde` solo se usa si es una ruta interna: empieza por `/`, no por `//` ni `/\` |
| Fuga de secretos | Solo `VITE_API_URL` llega al bundle. Nunca claves de Supabase, OpenRouter, JWT ni `CRON_SECRET` en `client/` ni en `.env` versionados |
| Enlaces externos maliciosos | `material_url` solo se convierte en enlace si usa `https:` (o `http:` en desarrollo local); siempre con `target="_blank" rel="noopener noreferrer"` |
| Archivos peligrosos | `accept` y el tamaño en `FileDropzone` son ayuda de UX, no control de seguridad; el backend valida tipo real, tamaño y contenido. El nombre del archivo se muestra como texto |
| Fuga de errores internos | La UI mapea `error.code` a copy propio; nunca muestra `error.message` crudo del backend ni trazas. `details` se muestra solo en validaciones e importaciones, con el formato controlado de §8.3 |
| Clickjacking y sniffing | Cabeceras en `vercel.json` (`frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`) |

### 13.2 Reglas de implementación

- **Token:** solo lo lee y escribe `services/api.js`. No se imprime en consola, no se incluye en parámetros de URL ni en mensajes de error. `logout` y el `401` lo borran con `guardarToken(null)`.
- **Peticiones:** siempre por `services/api.js`; no se llama a Supabase ni a OpenRouter desde el navegador. Las descargas de plantillas y el material de tutoría pasan por la API con `Authorization`.
- **Contenido generado por IA:** se trata como texto no confiable. No se renderiza Markdown ni se autoconvierten URLs en enlaces dentro de burbujas o informes. El violeta `--ia` y la etiqueta “Tutora IA” dejan claro su origen.
- **Redirecciones:** además de `Login`, cualquier componente que lea `state.desde` usa la misma guarda. Se recomienda extraer `rutaInternaSegura(valor)` a `services/navegacion.js`:

```js
// client/src/services/navegacion.js
export function rutaInternaSegura(valor) {
  if (typeof valor !== 'string') return null;
  if (!valor.startsWith('/') || valor.startsWith('//') || valor.startsWith('/\\')) return null;
  return valor;
}
```

- **URLs de material:** helper `urlMaterialSegura(valor)` que acepte `https:` (y `http:` solo si `import.meta.env.DEV`) y devuelva `null` en cualquier otro esquema (`javascript:`, `data:`). Si devuelve `null`, no se muestra el enlace “Abrir material”.
- **Formularios:** `noValidate` solo cuando la validación local es completa; el servidor sigue validando. Los mensajes de error usan los códigos reales del backend (`CUENTA_ACTIVA`, `CORREO_NO_COINCIDE`, `NO_EN_NOMINA`) sin añadir pistas adicionales sobre si un correo o una cédula existen.
- **Dependencias:** solo las del `package.json` de §3.3. Cualquier dependencia nueva se justifica en el PR; `npm audit` se revisa antes de desplegar. No se cargan scripts de terceros (analítica, mapas, fuentes remotas).
- **Fuentes:** self-hosted con `@fontsource`, sin peticiones a Google Fonts; esto también evita filtrar la IP del usuario y simplifica la CSP.
- **Almacenamiento:** en `localStorage` solo viven el token (`tutoria.token`) y, si se añade, la preferencia de tema. Ningún dato académico se persiste en el navegador; los borradores viven en memoria y se pierden al recargar (con aviso `beforeunload`).

### 13.3 CSP y cabeceras recomendadas

Se añaden al `vercel.json` de §15.3 cuando el frontend y la API comparten origen; si `VITE_API_URL` apunta a otro origen, ese origen debe agregarse a `connect-src`.

```json
{
  "headers": [
    {
      "source": "/(.*)",
      "headers": [
        {
          "key": "Content-Security-Policy",
          "value": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
        },
        { "key": "Referrer-Policy", "value": "strict-origin-when-cross-origin" },
        { "key": "X-Content-Type-Options", "value": "nosniff" },
        { "key": "Permissions-Policy", "value": "camera=(), microphone=(), geolocation=()" }
      ]
    }
  ]
}
```

> `style-src 'unsafe-inline'` es necesario porque algunos componentes usan el atributo `style` de React (posición del `MenuCuenta`, ancho de columnas de `Tabla`) y porque Vite inyecta CSS como etiquetas `<style>` en desarrollo. No permite ejecutar scripts. Si se quiere eliminar, habría que mover esas posiciones a variables CSS y aceptar que en desarrollo la CSP no aplique. No se usa `unsafe-eval`. Probar la CSP en un preview de Vercel antes de producción; si algo se bloquea, revisar la consola y ajustar solo la directiva necesaria.

### 13.4 Lo que no se hace en el cliente

- No se ocultan acciones por rol como única defensa: si un estudiante llama a un endpoint de profesor, el backend responde `SIN_PERMISO` y la UI muestra el error. Las rutas por rol son navegación, no autorización.
- No se confía en datos calculados en cliente para decisiones de negocio (nota de corte, riesgo, estado de tutoría): se muestran los valores del servidor.
- No se guardan contraseñas, ni siquiera temporalmente, fuera del estado del formulario; al cambiar de ruta se descartan.
- No se implementa “recordarme” con contraseña ni refresh tokens en el MVP: un solo token JWT emitido por el backend.

---

## 14. Pruebas

La suite de cliente usa **Vitest + React Testing Library + jsdom + axe-core**, ya listados en `client/package.json`. Se ejecuta con `npm run test:client` desde la raíz o `npm test` dentro de `client`. El backend mantiene su propia suite con `node --test`; las pruebas de cliente no lo llaman: mockean `services/api.js` o `fetch`.

### 14.1 Configuración y utilidades

```js
// client/src/test/setup.js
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
if (!HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function close(valor) {
    this.removeAttribute('open');
    if (valor !== undefined) this.returnValue = valor;
    this.dispatchEvent(new Event('close'));
  };
}
```

```jsx
// client/src/test/render.jsx
import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { ToastProvider } from '../context/ToastContext.jsx';

export function renderSimple(ui) {
  return render(<ToastProvider>{ui}</ToastProvider>);
}

export function renderConRutas(ui, { ruta = '/', rutaInicial = '/', rutas = [] } = {}) {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={[rutaInicial]}>
        <Routes>
          <Route path={ruta} element={ui} />
          {rutas.map((extra) => (
            <Route key={extra.path} path={extra.path} element={extra.element} />
          ))}
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );
}
```

> Para probar `RequireAuth` o `AuthProvider` se envuelve con `AuthProvider` real y se mockea `services/api.js`; para componentes de dominio con enlaces se usa `renderConRutas`. `ToastProvider` usa temporizadores reales en la mayoría de los tests; cuando se prueba el autocierre de un toast se usan `vi.useFakeTimers()`.

### 14.2 Ejemplos de prueba

```js
// client/src/services/api.test.js
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api, configurarExpiracionSesion, guardarToken, solicitar } from './api.js';

function respuestaJson(cuerpo, status = 200, headers = {}) {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

describe('api', () => {
  beforeEach(() => {
    guardarToken('token-de-prueba');
  });

  afterEach(() => {
    configurarExpiracionSesion(null);
  });

  it('devuelve data cuando la respuesta es correcta', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuestaJson({ ok: true, data: [{ id: 1 }] })));
    await expect(api.materias.listar()).resolves.toEqual([{ id: 1 }]);
    const [, opciones] = fetch.mock.calls[0];
    expect(opciones.headers.get('Authorization')).toBe('Bearer token-de-prueba');
  });

  it('lanza ApiError con code, status y details', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        respuestaJson(
          { ok: false, error: { code: 'VALIDACION', message: 'x', details: [{ path: 'nombre', message: 'Requerido' }] } },
          400,
        ),
      ),
    );
    const error = await api.materias.crear({}).catch((err) => err);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 400, code: 'VALIDACION' });
    expect(error.details).toEqual([{ path: 'nombre', message: 'Requerido' }]);
  });

  it('avisa la expiración de sesión en 401 autenticado y no en login', async () => {
    const alExpirar = vi.fn();
    configurarExpiracionSesion(alExpirar);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        respuestaJson({ ok: false, error: { code: 'NO_AUTENTICADO', message: 'x' } }, 401),
      ),
    );
    await expect(api.auth.me()).rejects.toMatchObject({ code: 'NO_AUTENTICADO' });
    expect(alExpirar).toHaveBeenCalledTimes(1);
    await expect(api.auth.login({ identificador: 'a', password: 'b' })).rejects.toMatchObject({
      code: 'NO_AUTENTICADO',
    });
    expect(alExpirar).toHaveBeenCalledTimes(1);
  });

  it('no fija Content-Type cuando el cuerpo es FormData', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuestaJson({ ok: true, data: { id: 9 } })));
    const archivo = new File(['hola'], 'notas.xlsx');
    await api.notas.importar(1, 2, archivo);
    const [, opciones] = fetch.mock.calls[0];
    expect(opciones.body).toBeInstanceOf(FormData);
    expect(opciones.headers.get('Content-Type')).toBeNull();
  });

  it('convierte un fallo de red en SIN_CONEXION', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(solicitar('/materias')).rejects.toMatchObject({ status: 0, code: 'SIN_CONEXION' });
  });
});
```

```jsx
// client/src/components/dominio/CampoMensaje.test.jsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { CampoMensaje } from './CampoMensaje.jsx';

function punteroFino(matches) {
  window.matchMedia = vi.fn().mockReturnValue({ matches, addEventListener() {}, removeEventListener() {} });
}

describe('CampoMensaje', () => {
  it('envía con Enter en puntero fino y limpia el campo', async () => {
    punteroFino(true);
    const onEnviar = vi.fn().mockResolvedValue(true);
    render(<CampoMensaje onEnviar={onEnviar} />);
    const campo = screen.getByLabelText(/escribe tu mensaje/i);
    await userEvent.type(campo, '¿Qué es una derivada?{Enter}');
    expect(onEnviar).toHaveBeenCalledWith('¿Qué es una derivada?');
    expect(campo).toHaveValue('');
  });

  it('con Shift+Enter agrega una línea y no envía', async () => {
    punteroFino(true);
    const onEnviar = vi.fn();
    render(<CampoMensaje onEnviar={onEnviar} />);
    const campo = screen.getByLabelText(/escribe tu mensaje/i);
    await userEvent.type(campo, 'Línea 1{Shift>}{Enter}{/Shift}Línea 2');
    expect(onEnviar).not.toHaveBeenCalled();
    expect(campo).toHaveValue('Línea 1\nLínea 2');
  });

  it('restaura el texto si onEnviar devuelve false', async () => {
    punteroFino(true);
    const onEnviar = vi.fn().mockResolvedValue(false);
    render(<CampoMensaje onEnviar={onEnviar} />);
    const campo = screen.getByLabelText(/escribe tu mensaje/i);
    await userEvent.type(campo, 'Hola{Enter}');
    expect(await screen.findByDisplayValue('Hola')).toBeInTheDocument();
    expect(campo).toHaveFocus();
  });

  it('en táctil Enter no envía', async () => {
    punteroFino(false);
    const onEnviar = vi.fn();
    render(<CampoMensaje onEnviar={onEnviar} />);
    await userEvent.type(screen.getByLabelText(/escribe tu mensaje/i), 'Hola{Enter}');
    expect(onEnviar).not.toHaveBeenCalled();
  });
});
```

```jsx
// client/src/test/a11y.test.jsx (patrón)
import { axe } from 'axe-core';
import { describe, expect, it } from 'vitest';

export async function sinViolaciones(container) {
  const resultado = await axe.run(container, {
    rules: { 'color-contrast': { enabled: false } }, // jsdom no calcula contraste; se verifica en §4.2
  });
  expect(resultado.violations).toEqual([]);
}
```

### 14.3 Inventario de pruebas

| Archivo | Qué cubre |
|---|---|
| `services/api.test.js` | Desempaquetado `{ ok, data }`, `ApiError`, `401` con y sin `auth`, `FormData` sin `Content-Type`, `SIN_CONEXION`, `descargar` con `Content-Disposition`, `construirQuery` omite vacíos y conserva `false` |
| `services/codigosError.test.js` | Todo código de `MENSAJES_ERROR` tiene texto no vacío; código desconocido da el genérico; `detallesDeError` con formato zod y formato xlsx; `erroresDeCampos`; `describirDetalleArchivo` |
| `services/validaciones.test.js` | `validarNota` (coma, punto, rango, vacío obligatorio, texto), `validarPassword`, `validarSolicitud`, `validarProgramacion` (4 cortes, sumas 100, corte sin evaluaciones, órdenes repetidos, nota máxima) |
| `services/formato.test.js` | `formatearNota(null)`, `formatearPorcentaje(null)`, `fechaLocalISO` sin desfase de zona, `diferenciaEnDias`, `formatearTamano` |
| `ui/Button.test.jsx` | `cargando` deshabilita y marca `aria-busy`; no dispara dos veces; icono decorativo oculto |
| `ui/Tabs.test.jsx` | Roles `tablist`/`tab`/`tabpanel`, flechas, `Home`/`End`, `aria-controls` y `aria-labelledby` |
| `ui/Modal.test.jsx` y `ConfirmDialog.test.jsx` | `showModal` al abrir, `Escape` cierra si no está cargando, foco inicial en Cancelar, devolución de foco al disparador |
| `ui/FileDropzone.test.jsx` | Extensión inválida, archivo mayor a 5 MB, quitar archivo, `onArchivo(null)` en error |
| `ui/SelectorTemas.test.jsx` | Agrupación por corte, contador en vivo, no supera 50, deshabilitado |
| `ui/ProgressBar.test.jsx` | `role="progressbar"`, `aria-valuenow/min/max`, etiqueta accesible |
| `dominio/CampoMensaje.test.jsx` | Enter, Shift+Enter, táctil, restauración del texto, límite 2000 |
| `dominio/CeldaNota.test.jsx` | Valor controlado, `aria-invalid` y `aria-describedby` con error, `inputMode` decimal |
| `dominio/ControlAsistencia.test.jsx` | Un solo radio marcado, cambio por clic y por flechas, leyenda accesible |
| `dominio/PlazoTexto.test.jsx` | “Vence hoy”, “Vence mañana”, “Vence en N días”, “Venció hace N días”; nulo en estados cerrados; marcador solo con `resaltar` |
| `routes/RequireAuth.test.jsx` | Cargando muestra spinner; sin sesión redirige a `/login` con `state.desde`; rol incorrecto redirige a su inicio; rol correcto renderiza el `Outlet` |
| `context/AuthContext.test.jsx` | `me` al montar con token; token inválido limpia `localStorage`; `login` guarda token y usuario; `401` dispara logout |
| `pages/auth/Login.test.jsx` | Validación local, `CREDENCIALES_INVALIDAS`, navegación a `desde` interno, rechazo de `//externo`, aviso de sesión expirada |
| `pages/estudiante/ChatTutoria.test.jsx` | Envío pinta mensaje del estudiante y de la IA; `IA_ERROR` recarga y conserva el mensaje; finalizar muestra `TarjetaReporte`; límite de 40 deshabilita el compositor |
| `pages/profesor/Materia.test.jsx` | Pestaña desde `?tab=`, guardado de notas con celdas sucias, asistencia compuesta con nómina completa, bloqueo de fecha con cambios pendientes |
| `dominio/TarjetaMateria.test.jsx` | Promedio nulo, estado en riesgo, marcador solo con `resaltar`, enlace estirado sin botones anidados |
| `pages/estudiante/SolicitarTutoria.test.jsx` | Materia preseleccionada si es única, carga de temas, validación, `SOLICITUD_ACTIVA` con enlace a Mis tutorías, navegación al chat al crear |
| `pages/admin/Usuarios.test.jsx` y `pages/admin/Materias.test.jsx` | Filtros en URL, modal de crear y editar, errores `CEDULA_DUPLICADA` y `CORREO_EN_USO`, `ConfirmDialog` de eliminación |
| `a11y.test.jsx` | `sinViolaciones` en Login, Bandeja de tutorías, Chat, Modal y una página con `BarraGuardado` |

**Criterio de aceptación de la suite:** todas las pruebas en verde con `npm run test:client`, sin advertencias de `act()` y sin `console.error` inesperado. La cobertura no es una meta numérica en el MVP, pero `services/` y los componentes de `dominio/` con lógica (CampoMensaje, CeldaNota, PlazoTexto, HojaNotas) deben tener casos de éxito y de error. Las pruebas de integración de página mockean `api` con `vi.spyOn(api.materias, 'listar')` y similares, no `fetch`, para no acoplar el test a la forma de la respuesta HTTP.

---

## 15. Build y despliegue

### 15.1 Desarrollo local

```bash
# En la raíz, una sola vez tras agregar client a workspaces
npm install

# Terminal 1: API en http://localhost:3000
npm run dev:server

# Terminal 2: SPA en http://localhost:5173 con proxy /api
npm run dev:client
```

- El proxy de Vite (`server.proxy` en `client/vite.config.js`) envía `/api/*` a `http://localhost:3000`; el navegador ve un solo origen y no hay preflight CORS en desarrollo.
- `CORS_ORIGIN` del backend solo importa si se llama a la API sin proxy (por ejemplo, con `VITE_API_URL=http://localhost:3000/api`): en ese caso hay que incluir el origen exacto de la SPA (`http://localhost:5173`, y `http://localhost:4173` si se prueba el build con `vite preview`).
- `vite preview` no aplica `server.proxy`. Para probar el build de producción contra la API local: crear `client/.env.local` con `VITE_API_URL=http://localhost:3000/api`, ejecutar `npm run preview -w client` y agregar `http://localhost:4173` a `CORS_ORIGIN`.
- Variables del backend en `server/.env` (ver `PLAYBOOK_TECNICO.md`); el cliente no necesita `.env` en local.
- Datos demo para recorrer la interfaz: profesor `2000000001` / `Demo1234!`, estudiante `3000000001` / `Demo1234!`, materia `DEMO101`.

### 15.2 Verificación antes de integrar

```bash
npm run test:client     # Vitest + RTL + axe
npm run build           # build de producción del workspace client
npm run lint -w client  # ESLint (si se agrega en 6.1)
```

Checklist mínimo antes de cada merge a `main`:

- [ ] `npm run build` termina sin errores ni advertencias de tamaño evitables.
- [ ] `npm run test:client` en verde y `node --test` del backend sigue en verde.
- [ ] Recorrido manual de la pantalla tocada en 360 px, 768 px y 1280 px.
- [ ] Estados de carga, error y vacío revisados contra §11.
- [ ] Ningún texto de UI con `·`, `→` ni literal mojibake del backend.
- [ ] Ninguna llamada `fetch` fuera de `services/api.js` ni acceso a Supabase desde el cliente.

### 15.3 Vercel: frontend y API en un solo proyecto

`api/index.js` ya exporta la app de Express y `server/app.js` monta todas las rutas bajo `/api/*`. El `vercel.json` actual solo contiene `crons`; se reemplaza por el siguiente (mantiene el cron y añade build, rewrites y cabeceras de §13.3).

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "buildCommand": "npm run build --prefix client",
  "outputDirectory": "client/dist",
  "rewrites": [
    { "source": "/api/(.*)", "destination": "/api" },
    { "source": "/((?!api/).*)", "destination": "/index.html" }
  ],
  "headers": [
    {
      "source": "/(.*)",
      "headers": [
        {
          "key": "Content-Security-Policy",
          "value": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
        },
        { "key": "Referrer-Policy", "value": "strict-origin-when-cross-origin" },
        { "key": "X-Content-Type-Options", "value": "nosniff" },
        { "key": "Permissions-Policy", "value": "camera=(), microphone=(), geolocation=()" }
      ]
    }
  ],
  "crons": [
    {
      "path": "/api/cron/vencimientos",
      "schedule": "0 6 * * *"
    }
  ]
}
```

**Cómo funciona el enrutamiento:**

1. `api/index.js` se despliega como función serverless. Vercel dirige `/api/*` a esa función; el rewrite `/api/(.*) → /api` conserva el comportamiento actual y evita que el fallback de SPA capture rutas de API.
2. Los archivos estáticos de `client/dist` (incluidos `assets/*` con hash) se sirven desde la CDN antes de aplicar rewrites.
3. Cualquier otra ruta (`/login`, `/profesor/materias/3`, `/estudiante/tutorias/12`) devuelve `index.html` para que React Router resuelva en el cliente. La expresión `((?!api/).*)` excluye `/api/`.
4. El cron diario de vencimientos se mantiene igual (`0 6 * * *`, permitido en plan Hobby).

**Variables de entorno (solo en Vercel → Project Settings → Environment Variables):**

- Backend: `DATABASE_URL` (Transaction Pooler de Supabase), `JWT_SECRET`, `CORS_ORIGIN` (el dominio de producción o `*` si no se usan cookies; la API acepta `*`), `CRON_SECRET`, `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, credenciales de Supabase Storage y `STORAGE_BUCKET` según `PLAYBOOK_TECNICO.md`. Las variables de IA y Storage son opcionales para levantar; si faltan, los endpoints responden `IA_NO_CONFIGURADA` o `STORAGE_NO_CONFIGURADO` y la UI lo explica con su copy.
- Frontend: **ninguna obligatoria**. `VITE_API_URL` se omite porque el mismo origen sirve `/api`. Si se define, debe ser una URL pública y agregarse a `connect-src` de la CSP.
- `server/app.js` no debe llamar `app.listen()` cuando se importa desde `api/index.js`; solo escucha en local (condición `process.env.VERCEL !== '1'` o entrypoint separado).

**Límite de tamaño en Vercel (importante):** las funciones serverless de Vercel rechazan cuerpos mayores a ~4,5 MB antes de que la petición llegue a Express, aunque multer acepte 5 MB. Consecuencias:

- El `FileDropzone` mantiene el máximo de 5 MB como regla del backend, pero en producción un archivo de entre 4,5 y 5 MB fallará con un `413` sin JSON; `services/api.js` lo traduce a `ARCHIVO_INVALIDO` (“El archivo no es válido o supera el tamaño permitido.”).
- Para el MVP, los archivos de plantilla y material suelen pesar mucho menos de 4 MB. Si se necesita el límite completo de 5 MB, la solución es bajar el límite del cliente a 4 MB o migrar a subida directa a Supabase Storage con URL firmada (§18).

**Smoke test tras desplegar:**

1. `GET https://<dominio>/api/health` responde `{ ok: true }`.
2. `GET https://<dominio>/profesor/materias` recarga la página sin 404 (fallback de SPA).
3. Login con el profesor demo entra a `/profesor/materias`; recargar mantiene la sesión (`GET /auth/me`).
4. Login con el estudiante demo, abrir una tutoría y enviar un mensaje (o verificar `IA_NO_CONFIGURADA` si no hay clave).
5. Consola del navegador sin errores de CSP; fuentes cargando desde `/assets` (self-hosted).
6. Descargar una plantilla `.xlsx` y verificar el nombre del archivo.

**Rollback:** Vercel conserva los deployments; si un deploy rompe producción, promover el deployment anterior desde el panel. Como el backend y el frontend se despliegan juntos, un cambio incompatible de contrato debe hacerse en dos pasos (primero backend tolerante, luego cliente).

### 15.4 Alternativa de despliegue separado

Si el cliente se publica en otro hosting (Netlify, Cloudflare Pages, bucket estático), el build es `npm run build -w client`, el fallback de SPA es `/* → /index.html` y `VITE_API_URL` apunta al backend. En ese escenario hay que:

- Agregar el dominio del cliente a `CORS_ORIGIN`.
- Agregar el dominio de la API a `connect-src` de la CSP.
- Mantener la API y su cron en Vercel.

No es el escenario previsto para el MVP; se documenta para no acoplar el cliente a Vercel.

---

## 16. Convenciones de código del cliente

### 16.1 Nombres y archivos

| Elemento | Convención | Ejemplo |
|---|---|---|
| Componentes | PascalCase, un componente exportado por archivo, nombre igual al archivo | `TarjetaMateria.jsx` exporta `TarjetaMateria` |
| Primitivos UI | Inglés, sin dominio | `Button`, `Modal`, `FileDropzone`, `Tabla` |
| Componentes de dominio | Español | `TarjetaTutoria`, `CeldaNota`, `EditorProgramacion` |
| Hooks | `use` + PascalCase en archivo `.js` | `useResource.js`, `useUnsavedChanges.js` |
| Servicios | camelCase en `.js` | `codigosError.js`, `formato.js`, `validaciones.js` |
| Contextos | PascalCase + `Context` | `AuthContext.jsx`, `ToastContext.jsx` |
| CSS Modules | Mismo nombre que el componente + `.module.css`; clases en camelCase | `TarjetaTutoria.module.css` → `.lomo_aviso` |
| Rutas | Minúsculas, sin extensiones ni barras finales | `/profesor/tutorias/:id` |
| Páginas | PascalCase en carpeta por rol | `pages/profesor/DetalleTutoria.jsx` |

- El dominio se nombra en español (`materia`, `corte`, `tutoria`, `inscripcion`, `alerta`, `plazo`) y los conceptos de interfaz en inglés (`Button`, `Modal`, `Tabs`). No se mezclan traducciones para el mismo concepto.
- Las páginas se exportan con export nombrado (`export function Login()`); solo `App.jsx` usa `export default`.
- Los archivos de barril (`index.js`) no se usan: cada import apunta al archivo real, lo que evita ciclos y mejora el tree-shaking.

### 16.2 JavaScript y React

- ESM en todo (`import`/`export`); sin `require`, sin `process.env` (solo `import.meta.env.VITE_*`).
- Componentes como funciones con nombre, props desestructuradas con valores por defecto; sin `prop-types` ni `defaultProps` (React 19 los deprecó).
- Props: las nativas del DOM se pasan tal cual (`disabled`, `value`, `onChange`, `name`, `type`, `id`); las propias de la casa usan español coherente con el catálogo (`etiqueta`, `cargando`, `tono`, `variante`, `onArchivo`, `onCambiar`). Los callbacks empiezan con `on` y los datos no.
- Estado derivado sin `useEffect`: se calcula durante el render (`const promedio = ...`). `useMemo` solo para cálculos costosos o para estabilizar el valor de un contexto; `useCallback` para funciones que se pasan a efectos o contextos.
- Efectos solo para sincronizar con el exterior (fetch, foco, listeners, título). Toda suscripción se limpia en el `return`.
- Listas con clave estable (`id` o combinación única); nunca el índice salvo listas estáticas sin reordenamiento.
- Condicionales con `&&` solo cuando el lado izquierdo es booleano; si puede ser `0` o cadena vacía, usar ternario.
- Sin `dangerouslySetInnerHTML`, `eval` ni `innerHTML`.
- Comentarios en español solo cuando explican el porqué (una decisión, una restricción del backend, un caso raro). No hay código comentado.

### 16.3 CSS

- Solo tokens de `tokens.css`; un valor literal de color, sombra o duración en un módulo es un error de revisión salvo los casos documentados (`#c9d8ff` de bordes de badge/alert info, ya definido junto al token).
- CSS Modules por componente; las únicas clases globales viven en `base.css` (`.solo-lectores`, `.saltar-contenido`, `.marcador`) y `layout.css` (`.contenedor`, `.pila`, `.fila`, `.rejilla`, `.pila--holgada`).
- Mobile first: estilos base para móvil y `@media (min-width: 768px)` / `@media (min-width: 1024px)` para ampliar. Los únicos `max-width` permitidos son los de `@media (pointer: coarse)` y los ajustes de `AppShell` ya documentados.
- Especificidad plana: una clase por selector; `:where()` para el reset; sin `!important`; sin selectores de etiqueta dentro de módulos salvo descendientes de una clase propia (`.lista li`).
- Sin estilos inline salvo geometría dinámica (`--posicion`, ancho de columna de `Tabla`) o la posición calculada de `MenuCuenta`.
- Las animaciones siguen §6: solo `transform`, `opacity` y propiedades discretas con `transition-behavior: allow-discrete`; toda animación nueva se añade a la tabla de §6.1 y se cubre con `prefers-reduced-motion`.

### 16.4 Copy y formatos

- Español claro, frases en presente y en segunda persona (“Revisa”, “Elige”, “Guarda”); sin tecnicismos del backend (`payload`, `endpoint`, `null`).
- Títulos y botones en mayúscula inicial y sin punto final; descripciones de una o dos frases.
- Sin `·` ni `→` en texto visible; la separación va con comas o con layout. Sin signos de exclamación.
- Números con `Intl.NumberFormat('es-EC')`: coma decimal, dos decimales para notas; porcentajes con `%`; fechas con `formatearFechaCorta` o `formatearFechaHora`; nunca `toLocaleString` ad hoc en una página.
- Los códigos del backend no se muestran; se traducen con `etiquetas.js` o `codigosError.js`.
- Un solo marcador por pantalla, reservado para la cifra o acción protagonista (§4.1, §6.4.1).

### 16.5 Git y revisión

- Commits en Conventional Commits, como en `PLAYBOOK_DESARROLLO.md`: `feat(client): ...`, `fix(client): ...`, `test(client): ...`, `refactor(client): ...`, `docs(client): ...`.
- Un commit por paso de la Fase 6; el mensaje sugerido está en §17. No se hace commit con pruebas rojas ni con `npm run build` fallando.
- Cada PR describe: pantalla o componente tocado, estados cubiertos, pruebas añadidas y captura en móvil y escritorio si hay cambio visual.
- Revisión de PR: reglas de dependencia de §3.1, accesibilidad de §12, estados de §11, sin literales de backend con mojibake, sin `console.log`.

---

## 17. Roadmap de implementación (Fase 6)

Esta es la traducción de la Fase 6 de `PLAYBOOK_DESARROLLO.md` al diseño de este playbook. Se mantienen los cuatro pasos, sus commits y su DoD; se añaden los archivos nuevos que la Fase 6 original no listaba.

### 17.1 Paso 0 — Base del workspace (opcional, recomendado)

- [ ] Agregar `client` a `"workspaces"` en `package.json` raíz y los scripts `dev:client`, `build`, `test:client` (§3.3).
- [ ] Crear `client/` con Vite 8 + React 19, dependencias de §3.3 y `vite.config.js` con proxy.
- [ ] Crear `styles/tokens.css`, `base.css`, `layout.css` y cargar las fuentes en `main.jsx`.
- [ ] Crear `services/api.js`, `formato.js`, `validaciones.js`, `codigosError.js`, hooks `useResource`, `useMutation`, `useUnsavedChanges`, `useDocumentTitle` y sus pruebas.
- [ ] Commit sugerido: `feat(client): configurar Vite, estilos base y capa de API`.

### 17.2 Paso 6.1 — Auth, contexto y rutas protegidas

- [ ] `components/ui/Button.jsx`, `IconButton.jsx`, `Input.jsx`, `Textarea.jsx`, `Select.jsx`, `Alert.jsx`, `Spinner.jsx`.
- [ ] `context/AuthContext.jsx` y `context/ToastContext.jsx`.
- [ ] `components/auth/AuthLayout.jsx`, `pages/auth/Login.jsx`, `pages/auth/ActivarCuenta.jsx`.
- [ ] `routes/RequireAuth.jsx`, `SoloPublico.jsx`, `inicioPorRol.js`, `AppRoutes.jsx` y `App.jsx`.
- [ ] `components/layout/AppShell.jsx`, `MenuCuenta.jsx` (puede completarse en 6.2 al tener las rutas del profesor, pero la base de sesión y navegación se necesita aquí).
- [ ] `pages/NoEncontrada.jsx`.
- [ ] Pruebas: `api.test.js`, `codigosError.test.js`, `RequireAuth.test.jsx`, `AuthContext.test.jsx`, `Login.test.jsx`.

**Aceptación:** login, activación y logout funcionan; un usuario sin sesión que entra a una ruta protegida vuelve a `/login` y, tras iniciar sesión, regresa a la ruta pedida; un rol incorrecto redirige a su inicio; recargar con token válido mantiene la sesión; un `401` cierra la sesión.

**Equivalencias con la Fase 6 original:** `routes/ProtectedRoute.jsx` → `routes/RequireAuth.jsx`; `components/Layout.jsx` → `components/layout/AppShell.jsx`; `pages/Login.jsx` → `pages/auth/Login.jsx`; `pages/ActivarCuenta.jsx` → `pages/auth/ActivarCuenta.jsx`. Se añaden `SoloPublico.jsx` y `inicioPorRol.js`.

**Commit:** `feat(client): agregar login, activacion, contexto de auth y rutas protegidas`

### 17.3 Paso 6.2 — Panel del profesor

Orden recomendado:

- [ ] **Mis materias** (`/profesor/materias`) con `TarjetaMateria` y franja de contadores.
- [ ] **Detalle de materia** (`/profesor/materias/:id`) con `PageHeader`, `Tabs` y `?tab=`.
- [ ] **Resumen**: configuración editable en `Modal` y “Recalcular riesgo”.
- [ ] **Programación**: `EditorProgramacion` con `Sheet`, `FileDropzone`, `BarraGuardado`, `Alert`, acordeones y validación de sumas 100.
- [ ] **Estudiantes**: `Tabla` de nómina y `Modal` de inscripción por cédula y nombre.
- [ ] **Notas**: `HojaNotas`, `CeldaNota`, `ProgressBar`, `Tabla`, `BarraGuardado`, plantilla e importación.
- [ ] **Asistencia**: `ControlAsistencia`, `Checkbox` de alerta manual, fecha en URL, plantilla e importación.
- [ ] **Tutorías**: `BandejaTutorias` con `Tabs` y filtro por materia; `TarjetaTutoria`; modal de tutoría manual con `SelectorTemas`.
- [ ] **Detalle de tutoría**: `DetalleTutoria` con `SelectorTemas`, `FileDropzone`, `ConfirmDialog`, `BurbujaChat`, `TarjetaReporte`, `PlazoTexto`.
- [ ] **Alertas**: `Alertas` con filtros `leida`, `ItemAlerta`, `Badge` de severidad y marcar como leída.
- [ ] Pruebas: `Button`, `Tabs`, `Modal`, `ConfirmDialog`, `FileDropzone`, `SelectorTemas`, `Tabla`, `PlazoTexto`, `CeldaNota`, `ControlAsistencia`, `TarjetaReporte`, `Materia.test.jsx`.

**Aceptación:** recorrido completo del profesor sin tocar la API a mano; cada acción se refleja al recargar; los tres estados están cubiertos en todas las pantallas; el profesor ve una materia creada por el admin al iniciar sesión.

**Commit:** `feat(client): agregar panel del profesor (materias, programacion, notas, asistencia, tutorias, alertas)`

### 17.4 Paso 6.3 — Panel del estudiante

Orden recomendado:

- [ ] **Mis materias** (`/estudiante/materias`) con promedio general, `TarjetaMateria` en modo estudiante y marcador único.
- [ ] **Detalle de materia** (`/estudiante/materias/:id`) con nota final, cortes y evaluaciones.
- [ ] **Mis tutorías** (`/estudiante/tutorias`) con `Tabs` en URL y `TarjetaTutoria`.
- [ ] **Chat** (`/estudiante/tutorias/:id`): `BurbujaChat`, `CampoMensaje`, indicador de escritura, `ConfirmDialog` para finalizar, `TarjetaReporte` al completar, manejo de `IA_ERROR`, `LIMITE_MENSAJES`, `IA_REPORTE_INVALIDO` y `MENSAJES_INSUFICIENTES`.
- [ ] **Solicitar tutoría** (`/estudiante/solicitar`) con materia, `SelectorTemas`, motivo y `SOLICITUD_ACTIVA`.
- [ ] Pruebas: `CampoMensaje.test.jsx`, `ChatTutoria.test.jsx`, `TarjetaMateria.test.jsx`, `SolicitarTutoria.test.jsx`.

**Aceptación:** el estudiante ve sus datos, chatea con la IA, finaliza la tutoría y ve el informe; puede solicitar una tutoría y, si ya tiene una solicitud activa para esa materia, se le explica con un enlace a Mis tutorías.

**Diferencia conocida con la Fase 6 original:** el paso 6.3 pide “% asistencia” en Mis materias, pero la API del estudiante no expone ese dato (`GET /estudiante/materias/:id/notas` no incluye porcentaje de asistencia). El playbook no lo inventa: se documenta como contrato faltante en §18 y la interfaz no muestra una sección vacía. Cuando el backend agregue el dato, se añade en la franja de `MisMaterias` y en el detalle sin cambiar la estructura.

**Commit:** `feat(client): agregar panel del estudiante, chat y solicitud de tutoria`

### 17.5 Paso 6.4 — Panel del admin

- [ ] **Usuarios** (`/admin/usuarios`) con `Tabla`, filtros en URL y `Modal` de crear y editar (la API no expone borrado de usuarios).
- [ ] **Materias** (`/admin/materias`) con `Tabla`, `Modal` de crear y editar, `ConfirmDialog` de eliminación y enlace a programación.
- [ ] **Programación** (`/admin/materias/:id/programacion`) reutilizando `EditorProgramacion`.
- [ ] Pruebas: `Usuarios.test.jsx`, `Materias.test.jsx` (admin).

**Aceptación:** el admin crea un profesor y una materia; el profesor la ve al iniciar sesión; el admin abre la programación de la materia y la guarda con las mismas reglas que el profesor.

**Commit:** `feat(client): agregar panel de administracion`

### 17.6 DoD de la Fase 6

- [ ] 6.1 Auth y rutas
- [ ] 6.2 Panel profesor
- [ ] 6.3 Panel estudiante
- [ ] 6.4 Panel admin
- [ ] `npm run build` sin errores
- [ ] `npm run test:client` en verde y `node --test` del backend en verde
- [ ] `a11y.test.jsx` sin violaciones en las pantallas clave
- [ ] Recorrido manual de los tres roles contra la API local
- [ ] Merge a `main` + tag `v0.7.0`

> El escenario E2E manual de la Fase 7 (`PLAYBOOK_DESARROLLO.md`, paso 7.1) se ejecuta sobre esta interfaz; conviene hacer una pasada temprana al terminar 6.2 para validar el flujo del profesor con datos reales.

---

## 18. Decisiones abiertas y limitaciones conocidas

Ninguna de estas decisiones bloquea la Fase 6 tal como está especificada. Se listan para que no se resuelvan por accidente dentro de una pantalla.

| # | Decisión | Estado en este playbook | Opciones y cuándo resolverla |
|---|---|---|---|
| 1 | **JavaScript vs TypeScript** | JavaScript ESM + JSX. Los contratos de la API están documentados en §8 y §10 | Migrar a TS después de la Fase 6 con `allowJs` y `checkJs` graduales, o reescribir por pantallas. El costo es alto si se hace durante la Fase 6; se recomienda cerrar el MVP primero |
| 2 | **Modo oscuro** | No existe en el MVP; solo tema claro “Sala de estudio” | Los tokens ya están centralizados: un `[data-theme="oscuro"]` con los mismos nombres es viable, pero exige auditar los contrastes AA de toda la paleta y los bordes de Badge/Alert. Pos-Fase 7 |
| 3 | **% de asistencia del estudiante** | No se muestra: la API no lo expone | Ver contrato propuesto abajo. Resolver en backend antes de prometer el dato en la UI |
| 4 | **Bloqueo de navegación interna con cambios sin guardar** | Solo `beforeunload`; la navegación dentro de la SPA no se bloquea | Migrar de `<BrowserRouter>` a `createBrowserRouter` (data router) y usar `useBlocker` + `ConfirmDialog`. Hacerlo cuando exista una pantalla con pérdida de datos frecuente (Notas, Programación) |
| 5 | **Archivos de 4,5 a 5 MB en Vercel** | El cliente y el backend aceptan 5 MB; Vercel corta en ~4,5 MB y el `413` se traduce a `ARCHIVO_INVALIDO` | Bajar el límite visible a 4 MB en producción, o subir directo a Supabase Storage con URL firmada y luego confirmar el objeto en la API. Decidir antes de usar PDFs grandes como material |
| 6 | **Acceso al material de tutoría** | Se usa `material_url` tal como lo devuelve la API, con `rel="noopener noreferrer"` y validación de esquema | Si el bucket es privado, la URL debe ser firmada con expiración corta y regenerarse al abrir el detalle; si es público, documentar que cualquiera con el enlace puede leerlo. Alinear con la política de Storage del backend |
| 7 | **Paginación y búsqueda en listas** | Los endpoints devuelven arreglos completos; el cliente filtra en memoria (tutorías, alertas, usuarios) | Para cohortes grandes, agregar `?pagina`, `?limite` y `?q` en backend y controles de paginación en `Tabla`. Hasta entonces, asumir tamaños de curso normales (≤ 100 estudiantes) |
| 8 | **Streaming de respuestas de IA** | El mensaje del estudiante espera la respuesta completa de la IA; se muestra “La tutora está escribiendo…” | SSE o `ReadableStream` con `fetch` y parseo incremental; requiere cambios en el backend y un compositor que no bloquee el envío. Evaluar después del MVP por el costo y el manejo de errores parciales |
| 9 | **Pruebas E2E automatizadas** | Resuelto: suite Playwright en `e2e/` con mock de API en memoria (proyecto `chromium`) y humo real (`live`), orquestada por `PLAYBOOK_VERIFICACION.md`; el escenario de 10 pasos de `docs/E2E_ESCENARIO.md` sigue vigente como prueba manual contra BD/IA reales | Ampliar los specs existentes al cambiar cada pantalla; añadir casos al mock cuando cambie el contrato de la API |
| 10 | **Alcance del admin** | Crea y edita usuarios (admin/profesor), crea y edita materias y su programación, elimina materias | Confirmar si el admin debe inscribir estudiantes, ver notas/asistencia o gestionar tutorías. Hoy esas acciones son exclusivas del profesor dueño de la materia; ampliarlas exige cambios de permisos en backend |
| 11 | **Despliegue separado del cliente** | Mismo proyecto de Vercel, mismo origen, sin `VITE_API_URL` | Si se separa, actualizar `CORS_ORIGIN`, `connect-src` de la CSP y `VITE_API_URL`. Documentado en §15.4 |
| 12 | **Animaciones avanzadas** | CSS3 puro; View Transitions opcional y degradable | Solo incorporar una librería (GSAP, Motion) si una interacción concreta no se puede lograr con CSS y está justificada en el PR. No es el caso del MVP |
| 13 | **Tiempo real en contadores** | Los contadores de navegación se cargan al montar el shell y se refrescan tras acciones propias | Si se necesita reflejar cambios de otro usuario en vivo, añadir polling moderado o WebSocket; no es requisito del MVP |
| 14 | **Credenciales demo en producción** | Nunca se muestran en la UI; los datos demo existen en la base de desarrollo | Antes de una entrega pública, decidir si se eliminan o se protegen los usuarios demo y si se conserva la materia `DEMO101` |

### 18.1 Contrato faltante: asistencia del estudiante

La Fase 6 pedía “% asistencia” en Mis materias del estudiante, pero el backend actual solo expone asistencia al profesor dueño de la materia (`GET /api/materias/:id/asistencias`) y la nómina con porcentaje (`GET /api/materias/:id/estudiantes`). El endpoint del estudiante (`GET /api/estudiante/materias/:id/notas`) devuelve notas por corte y `nota_final`, sin asistencia.

Propuesta para cuando se decida implementarlo (no forma parte de este playbook):

```json
// GET /api/estudiante/materias/:id/notas (campo adicional)
{
  "materia": { "id": 1, "codigo": "DEMO101", "nombre": "Cálculo I (Demo)", "escala_maxima": 20, "nota_aprobatoria": 10 },
  "inscripcion_id": 5,
  "cortes": [],
  "nota_final": 8.5,
  "asistencia": {
    "porcentaje": 83.3,
    "presentes": 10,
    "ausentes": 2,
    "justificados": 0,
    "total": 12,
    "porcentaje_minimo": 75,
    "max_ausencias": 4
  }
}
```

Con ese contrato, la UI agregaría en `MisMaterias` una línea “Asistencia 83,3%” en la tarjeta y en `DetalleMateria` una hoja “Asistencia” con las cifras y una `ProgressBar` con umbral `porcentaje_minimo`; si `asistencia` es `null` o no viene, no se muestra nada. Mientras tanto, el estudiante no ve un dato inventado ni un estado vacío engañoso.

### 18.2 Riesgos aceptados

- **Token en `localStorage`:** aceptado por requisito del proyecto; se mitiga con CSP y disciplina de renderizado (§13).
- **`style-src 'unsafe-inline'`:** aceptado para permitir posiciones dinámicas y el CSS de desarrollo; no habilita scripts.
- **Listas sin paginación:** aceptado para el tamaño esperado del proyecto; se revisa si una materia supera ~100 estudiantes.
- **`beforeunload` como único aviso de cambios sin guardar:** aceptado en el MVP; la `BarraGuardado` visible y el bloqueo de fecha en Asistencia reducen el riesgo.

---

*Última actualización: 2026-12-21 — especificación inicial, sin código de cliente implementado.*
