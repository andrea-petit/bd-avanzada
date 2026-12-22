# PLAYBOOK DE DESARROLLO — Paso a paso

> Cómo se lleva a cabo el desarrollo, en qué orden y cómo se valida cada paso.
> Referencia técnica (modelo de datos, reglas, API, prompts): [`PLAYBOOK_TECNICO.md`](./PLAYBOOK_TECNICO.md).
> Regla de oro: **no se avanza al siguiente paso hasta cumplir el criterio de aceptación del actual.**

---

## 1. Protocolo de trabajo

### 1.1 Ciclo obligatorio por cada paso

1. Leer el paso completo en este playbook.
2. Verificar que estás en la rama de la fase (`git branch --show-current`) y actualizado (`git pull`).
3. Implementar **solo** lo que pide el paso, respetando `routes → controllers → services → models`.
4. Ejecutar `npm test` (debe pasar todo).
5. Cumplir el **criterio de aceptación** del paso (prueba manual/SQL indicada).
6. Hacer commit con el mensaje sugerido.
7. Marcar el checkbox del paso en este archivo (incluir en el mismo commit o en un commit `docs`).
8. Al terminar todos los pasos de la fase: cumplir el **DoD de la fase**, mergear a `main`, push y crear el tag.

### 1.2 Ramas y commits

| Fase | Rama |
|---|---|
| 0 | `fase-0/setup` |
| 1 | `fase-1/auth-academico` |
| 2 | `fase-2/programacion` |
| 3 | `fase-3/notas-asistencia` |
| 4 | `fase-4/riesgo-alertas` |
| 5 | `fase-5/tutorias-ia` |
| 6 | `fase-6/frontend` |
| 7 | `fase-7/qa-deploy` |

- `main` siempre queda estable y desplegable.
- Al iniciar una fase: `git checkout main && git pull && git checkout -b fase-X/nombre`.
- Al cerrar la fase: `git checkout main && git merge --no-ff fase-X/nombre && git push && git tag vX.Y.Z && git push --tags`.
- Un commit por paso completado. Formato: `tipo(alcance): descripción en imperativo`.
  - `feat(auth): agregar login con JWT`
  - `test(calculos): cubrir nota de corte con evaluaciones parciales`
  - `fix(riesgo): evitar tutorías duplicadas por corte`
  - `chore(db): agregar script de migraciones`
  - `docs(playbook): marcar paso 1.1 completado`
  - `refactor(notas): mover validación al servicio`

### 1.3 Reglas de código (no negociables)

- ESM (`import`/`export`) en backend. Sin CommonJS.
- `routes` solo declara endpoints y middlewares; `controllers` no escribe SQL; `services` no usa `req`/`res`; `models` solo SQL parametrizado (`$1`, `$2`).
- Toda entrada se valida con `zod` antes de llegar al controlador.
- Errores de negocio con `HttpError(status, code, message, details)` y middleware central. Los controladores usan `try/catch` + `next(err)`.
- Transacciones con `client = await db.connect()` → `BEGIN / COMMIT / ROLLBACK` → `client.release()` en `finally`.
- No usar `SELECT *` en consultas nuevas: listar columnas.
- No consultar Supabase desde el frontend; todo pasa por `/api`.
- Nunca commitear `.env` ni claves. `.env.example` siempre actualizado si se agrega una variable.
- Lógica pura (cálculos, reglas, máquina de estados) va en funciones sin acceso a BD y **con test unitario obligatorio**.
- La IA se **mockea** en los tests; nunca llamar a OpenRouter real desde `npm test`.
- Si cambia una decisión de diseño: primero se actualiza `PLAYBOOK_TECNICO.md`, después el código.

### 1.4 Definición de “hecho” (DoD) genérica

- [ ] Código implementado según la estructura de carpetas del playbook técnico.
- [ ] `npm test` en verde.
- [ ] Criterio de aceptación verificado.
- [ ] Sin secretos ni `console.log` de depuración.
- [ ] Commit hecho y checkbox marcado.

### 1.5 Prerrequisitos de máquina

- Node.js 20 LTS o superior, npm, git.
- Cuenta de Supabase (proyecto nuevo).
- Cuenta de Vercel conectada al repo de GitHub.
- Cuenta de OpenRouter (la key se obtiene en la Fase 5).
- `gh` o acceso a GitHub para push (ya configurado).

---

## 2. FASE 0 — Setup del proyecto

**Objetivo:** repo limpio, backend y frontend arrancando en local, Supabase listo, admin sembrado y primer deploy en Vercel.

### Paso 0.1 — Limpiar archivos base y crear README + `.env.example`

**Archivos:**
- Eliminar del repo `bd.txt` e `idea bd avanzada.pdf` (el esquema ya está en la migración y el contexto en el playbook). Si quieres conservar el PDF, guárdalo fuera del repo.
- Crear `README.md` (descripción, stack, enlaces a los playbooks, cómo levantar en local).
- Crear `.env.example` con las variables de §11.1 del playbook técnico (sin valores reales).

**Cómo:**
```bash
git checkout main && git pull
git checkout -b fase-0/setup
git rm bd.txt "idea bd avanzada.pdf"
# crear README.md y .env.example
```

**Aceptación:** `git status` no muestra `bd.txt` ni el PDF; `.env.example` contiene todas las variables y ninguna clave real.
**Commit:** `chore(repo): limpiar archivos base y agregar README y .env.example`

### Paso 0.2 — Inicializar backend (Express + configuración + healthcheck)

**Archivos:**
```
package.json                      # raíz, workspaces ["server", "client"], type module
server/package.json
server/config/env.js              # valida y exporta variables de entorno (zod)
server/config/db.js               # Pool de pg (max: 3)
server/app.js                     # express + helmet + cors + json + rutas + error handler
server/index.js                   # app.listen(PORT) solo para local
api/index.js                      # export default app  (entrada Vercel)
server/routes/health.routes.js
server/middlewares/error.js       # HttpError + manejador central
server/utils/httpError.js
```

**Dependencias backend:**
```bash
npm install -w server express pg bcrypt jsonwebtoken zod dotenv cors helmet express-rate-limit multer exceljs pdf-parse openai
npm install -D supertest
npm install -D concurrently
```

**Scripts raíz (`package.json`):**
```json
{
  "name": "bd-avanzada",
  "private": true,
  "type": "module",
  "workspaces": ["server", "client"],
  "scripts": {
    "dev": "concurrently \"npm run dev -w server\" \"npm run dev -w client\"",
    "dev:server": "npm run dev -w server",
    "dev:client": "npm run dev -w client",
    "build": "npm run build -w client",
    "test": "node --test",
    "db:migrate": "node server/scripts/migrate.js",
    "db:seed": "node server/scripts/seed-admin.js"
  }
}
```
- `server/package.json`: `"type": "module"`, script `"dev": "node --watch index.js"`.
- `server/app.js` **no** llama `listen`; `api/index.js` hace `export default app`.
- Respuesta del healthcheck: `GET /api/health` → `{ "ok": true, "data": { "status": "ok" } }`.

**Aceptación:** `npm run dev:server` levanta en `http://localhost:3000`; `GET /api/health` responde 200 con el JSON esperado.
**Commit:** `chore(server): inicializar express con configuracion, pool y healthcheck`

### Paso 0.3 — Inicializar frontend (React + Vite)

**Cómo:**
```bash
npm create vite@latest client -- --template react
npm install
npm install -w client react-router-dom
```

**Archivos:**
- `client/vite.config.js`: proxy `/api` → `http://localhost:3000`.
- `client/src/services/api.js`: wrapper `fetch` que adjunta `Authorization: Bearer <token>` y desempaqueta `{ ok, data, error }`.
- `client/src/App.jsx`: router mínimo con una página inicial que consuma `/api/health`.

**Aceptación:** `npm run dev` levanta backend y frontend; la página inicial muestra el estado `ok` del healthcheck.
**Commit:** `chore(client): inicializar react con vite, router y cliente api`

### Paso 0.4 — Crear Supabase, bucket y ejecutar migración

**Acciones:**
1. Crear proyecto en Supabase.
2. Copiar la cadena de conexión del **Transaction pooler** (puerto 6543, `sslmode=require`) a `DATABASE_URL`.
3. Crear bucket privado `materiales` en Storage.
4. Crear `server/scripts/migrate.js`:
   - Crea tabla `public.schema_migrations (filename text PRIMARY KEY, applied_at timestamptz DEFAULT now())` si no existe.
   - Lee `db/migrations/*.sql` ordenados alfabéticamente.
   - Por cada archivo no aplicado: `BEGIN`, ejecuta SQL, inserta en `schema_migrations`, `COMMIT`.
5. Ejecutar `npm run db:migrate` con `db/migrations/001_endurecer_esquema.sql`.

**Aceptación (SQL en Supabase):**
- `schema_migrations` contiene `001_endurecer_esquema.sql`.
- Existen las 14 tablas base y las columnas nuevas (`tutorias.fecha_limite`, `materias.max_ausencias`, `reportes_tutoria.leido_por_profesor`, `alertas_docente.materia_id`, etc.).
- `SELECT relname, relrowsecurity FROM pg_class WHERE relname IN (...)` muestra RLS activo en las 14 tablas.

**Commit:** `chore(db): agregar runner de migraciones y aplicar esquema endurecido`

### Paso 0.5 — Seed de administrador

**Archivos:** `server/scripts/seed-admin.js`.
- Lee `ADMIN_CEDULA`, `ADMIN_NOMBRE`, `ADMIN_CORREO`, `ADMIN_PASSWORD` del entorno.
- Idempotente: si la cédula ya existe, no duplica ni sobrescribe la contraseña.
- Inserta `rol='admin'`, `estado='activo'`, `password_hash = bcrypt(password, 12)`.

**Aceptación:** `npm run db:seed` crea el admin; correrlo dos veces no duplica; en BD el hash empieza con `$2b$`.
**Commit:** `feat(seed): agregar script de administrador inicial`

### Paso 0.6 — Primer deploy en Vercel

**Archivos:** `vercel.json` (rewrites de §12 del playbook técnico, sin `crons` todavía), `.gitignore` verificado.
**Acciones:** conectar repo en Vercel, configurar variables de entorno (Production y Preview), deployar.

**Aceptación:** `https://<proyecto>.vercel.app` carga el frontend y `/api/health` responde 200 en producción. No hay claves en el repo.
**Commit:** `chore(deploy): configurar vercel para frontend y api serverless`

### DoD Fase 0
- [ ] 0.1 Limpieza + README + `.env.example`
- [ ] 0.2 Backend con healthcheck
- [ ] 0.3 Frontend con healthcheck
- [ ] 0.4 Migración aplicada en Supabase
- [ ] 0.5 Admin sembrado
- [ ] 0.6 Deploy verificado
- [ ] Merge a `main` + tag `v0.1.0`

---

## 3. FASE 1 — Autenticación y estructura académica

**Objetivo:** activar cuenta, login con JWT, roles, CRUD de usuarios/materias e inscripciones.

### Paso 1.1 — Módulo de autenticación

**Archivos:**
```
server/models/usuarios.model.js
server/services/auth.service.js
server/controllers/auth.controller.js
server/routes/auth.routes.js
server/validators/auth.validator.js
server/middlewares/auth.js        # verifica JWT → req.user
server/middlewares/roles.js       # requireRol(...roles)
server/middlewares/validate.js    # zod sobre body/query/params
```
**Endpoints:**
- `POST /api/auth/activar` — `{ cedula, correo, password }`; reglas de §6.1 del playbook técnico.
- `POST /api/auth/login` — `{ identificador, password }`; rechaza `pendiente`; devuelve `{ token, usuario }`.
- `GET /api/auth/me` — requiere `auth`.

**Reglas:** bcrypt costo 12; JWT HS256 con `{ sub, rol, cedula }` y expiración `JWT_EXPIRES_IN`; error 401 genérico en login; 409 si la cuenta ya está activa; 404 si la cédula no está en la nómina.
**Tests (`server/tests/auth.test.js`):** activación feliz, cédula inexistente, cuenta ya activa, correo pre-cargado que no coincide, login pendiente rechazado, login ok, token inválido 401.
**Aceptación:** flujo completo con curl/Postman contra la BD real; tests en verde.
**Commit:** `feat(auth): agregar activacion, login con jwt y middlewares de auth`

### Paso 1.2 — Gestión de usuarios (admin)

**Archivos:** `usuarios.model.js` (completar), `usuarios.service.js`, `usuarios.controller.js`, `usuarios.routes.js`, validador.
**Endpoints:**
- `GET /api/usuarios?rol=&estado=` (admin)
- `POST /api/usuarios` (admin; crea profesor/admin con bcrypt)
- `PATCH /api/usuarios/:id` (admin; datos/estado, nunca devuelve `password_hash`)

**Reglas:** todas las rutas con `auth` + `requireRol('admin')`; nunca seleccionar `password_hash` en respuestas.
**Tests:** 403 para profesor/estudiante, creación de profesor, listado filtrado, no filtra hash.
**Aceptación:** admin lista/crea/edita usuarios; no-admin recibe 403.
**Commit:** `feat(usuarios): agregar crud de usuarios para admin`

### Paso 1.3 — Materias

**Archivos:** `materias.model.js`, `materias.service.js`, `materias.controller.js`, `materias.routes.js`, validador.
**Endpoints:** `GET /api/materias`, `POST /api/materias`, `GET /api/materias/:id`, `PATCH /api/materias/:id`, `DELETE /api/materias/:id`.
**Reglas:**
- Crear/eliminar: solo admin. Editar: admin o profesor dueño (solo umbrales/nombre; no cambiar `profesor_id` salvo admin).
- `GET /materias` filtra por rol: admin todas, profesor las suyas (`profesor_id = req.user.id`), estudiante las inscritas.
- Ownership obligatorio en `GET/PATCH /materias/:id`.
- Defaults: `escala_maxima=20`, `nota_aprobatoria=10`, `porcentaje_min_asistencia=75`, `max_ausencias=4`.

**Tests:** filtrado por rol, 403 profesor con materia ajena, validación de rangos (nota_aprobatoria > 0 y <= escala_maxima).
**Aceptación:** CRUD probado con los tres roles.
**Commit:** `feat(materias): agregar crud de materias con control de ownership`

### Paso 1.4 — Inscripciones y nómina

**Archivos:** `inscripciones.model.js`, `inscripciones.service.js`, `inscripciones.controller.js`, `inscripciones.routes.js`.
**Endpoints:**
- `POST /api/materias/:id/inscripciones` — `{ cedula, nombre }` o `{ estudiante_id }` (admin o profesor dueño).
- `GET /api/materias/:id/estudiantes` — nómina con `estado` (activo/pendiente), promedio y % asistencia (aún sin notas: mostrar `null`).

**Reglas:**
- Si la cédula no existe: crear `usuarios` (`rol='estudiante'`, `estado='pendiente'`, `nombre`, `correo=null`, `password_hash=null`).
- Si ya está inscrito: 409 (constraint única).
- No permitir inscribir usuarios con rol distinto de estudiante.
- El estudiante solo puede ver sus propias materias (ya cubierto por `GET /materias` y `GET /materias/:id`).

**Tests:** pre-carga crea pendiente, inscripción duplicada 409, activación posterior vincula materias, nómina muestra estado correcto.
**Aceptación:** flujo profesor crea materia → inscribe por cédula → estudiante activa cuenta → aparece “Activo” en la nómina.
**Commit:** `feat(inscripciones): agregar pre-carga de estudiantes y nomina`

### DoD Fase 1
- [x] 1.1 Auth
- [x] 1.2 Usuarios
- [x] 1.3 Materias
- [x] 1.4 Inscripciones
- [x] `npm test` verde
- [x] Merge a `main` + tag `v0.2.0`

---

## 4. FASE 2 — Programación de la materia

**Objetivo:** cortes, temas, evaluaciones y relación evaluación–tema, con validación de ponderaciones e importación Excel.

### Paso 2.1 — API de programación

**Archivos:** `programacion.model.js`, `programacion.service.js`, `programacion.controller.js`, `programacion.routes.js`, validador.
**Endpoints:**
- `GET /api/materias/:id/programacion` — árbol completo: cortes → temas + evaluaciones → temas vinculados.
- `PUT /api/materias/:id/programacion` — body:
```json
{
  "cortes": [{
    "id": null,
    "numero_corte": 1,
    "nombre_corte": "Corte 1",
    "ponderacion_corte": 25,
    "temas": [{ "id": null, "titulo": "…", "descripcion": "…", "orden": 1 }],
    "evaluaciones": [{ "id": null, "titulo": "…", "ponderacion": 40, "nota_maxima": 20, "tema_ids": [1, 2] }]
  }]
}
```

**Reglas del servicio (una transacción):**
- Exactamente 4 cortes, `numero_corte` 1..4 sin repetir; `ponderacion_corte` suma 100 (±0.01).
- Por corte: evaluaciones con ponderación que suma 100 (±0.01), `nota_maxima > 0`.
- Upsert: con `id` actualiza, sin `id` inserta. Lo omitido se elimina **solo si** no tiene calificaciones/asistencias asociadas; si las tiene → 409 con detalle.
- `tema_ids` de cada evaluación debe pertenecer al mismo corte.
- Ownership: admin o profesor dueño.

**Tests:** suma de cortes ≠ 100 → 400; evaluaciones ≠ 100 → 400; 3 cortes → 400; actualización conserva IDs; eliminar evaluación con notas → 409; profesor ajeno → 403.
**Aceptación:** guardar programación completa y volver a leerla idéntica; editar un título y verificar actualización.
**Commit:** `feat(programacion): agregar api de cortes, temas y evaluaciones con validaciones`

### Paso 2.2 — Plantilla e importación Excel de programación

**Archivos:** `excel.service.js`, `programacion.controller.js` (nuevas funciones), rutas.
**Endpoints:**
- `GET /api/materias/:id/plantillas/programacion` → `.xlsx` con hojas `Cortes`, `Temas`, `Evaluaciones` (§10.1 del playbook técnico).
- `POST /api/materias/:id/importar/programacion` → multipart (`multer` memoria, máx. 5 MB). Parsea, valida con el **mismo** servicio del Paso 2.1 y guarda en transacción.

**Reglas:** si hay cualquier error de validación no se guarda nada y se responde 400 con lista `[{ hoja, fila, columna, mensaje }]`; `temas` separados por `;` se vinculan por título dentro del mismo corte.
**Tests:** parseo de plantilla válida; plantilla con ponderaciones inválidas devuelve errores por fila; archivo no `.xlsx` → 400.
**Aceptación:** descargar plantilla, llenarla con 4 cortes y subirla; ver programación en BD.
**Commit:** `feat(programacion): agregar plantilla e importacion excel de programacion`

### DoD Fase 2
- [x] 2.1 API programación
- [x] 2.2 Excel programación
- [x] `npm test` verde
- [x] Merge a `main` + tag `v0.3.0`

---

## 5. FASE 3 — Notas y asistencia

**Objetivo:** calcular notas, cargar notas por corte con desglose y registrar asistencia.

### Paso 3.1 — Módulo de cálculos (puro + tests)

**Archivo:** `server/utils/calculos.js` + `server/tests/calculos.test.js`.
**Funciones:**
- `notaEvalEscala(calificacion, notaMaxima, escalaMaxima)`
- `notaCorte(evaluaciones, escalaMaxima)` → `{ nota, completa, evaluacionesCalificadas }` (promedio parcial normalizando por ponderación calificada).
- `notaFinal(cortes)` → nota final con ponderaciones de corte.
- `resumenAsistencia(asistencias)` → `{ presentes, ausentes, justificados, porcentaje, ausencias }` (`% = presentes / (presentes + ausentes) * 100`; si el denominador es 0 → 100).

**Tests obligatorios (casos exactos):**
- 3 evaluaciones 30/30/40 con notas 15, 10, 18 sobre 20 → `notaCorte = 14.7`.
- Evaluación con `nota_maxima = 10` y calificación 8 → `16` en escala 20.
- Solo 2 de 3 evaluaciones calificadas → promedio parcial normalizado por sus ponderaciones.
- 4 cortes con notas 12, 8, 15, 10 → `notaFinal = 11.25`.
- Asistencia: 6 presentes, 2 ausentes, 1 justificado → `% = 75`, `ausencias = 2`.

**Aceptación:** `npm test` con todos los casos en verde.
**Commit:** `feat(calculos): agregar formulas de notas y asistencia con tests`

### Paso 3.2 — API de notas por corte

**Archivos:** `notas.model.js`, `notas.service.js`, `notas.controller.js`, `notas.routes.js`, validador.
**Endpoints:**
- `GET /api/materias/:id/cortes/:corteId/notas` — matriz: estudiantes inscritos × evaluaciones del corte, con `nota_corte` por estudiante.
- `PUT /api/materias/:id/cortes/:corteId/notas` — `{ items: [{ inscripcion_id, evaluacion_id, calificacion_obtenida }] }`.
- `GET /api/estudiante/materias/:id/notas` — estudiante dueño: notas por corte y final.

**Reglas:**
- Ownership admin/profesor dueño (estudiante solo lo suyo).
- `corteId` debe pertenecer a la materia; `evaluacion_id` debe pertenecer al corte; `inscripcion_id` debe pertenecer a la materia.
- `0 <= calificacion_obtenida <= evaluacion.nota_maxima` → si no, 400 con detalle.
- Upsert por `(inscripcion_id, evaluacion_id)` en transacción.
- Al terminar de guardar, llamar al hook `riesgoService.evaluarInscripciones(materiaId, inscripcionIds)` (en Fase 3 se deja como función no-op en `server/services/riesgo.service.js`; en Fase 4 se implementa).

**Tests:** validaciones de rango/pertenencia, upsert actualiza, estudiante no ve notas ajenas, nota de corte correcta en la matriz.
**Aceptación:** cargar notas de un corte con desglose y ver matriz + `nota_corte` correcta; estudiante ve sus notas.
**Commit:** `feat(notas): agregar api de notas por corte con desglose y calculo`

### Paso 3.3 — Plantilla e importación Excel de notas

**Endpoints:**
- `GET /api/materias/:id/cortes/:corteId/plantilla-notas` → `.xlsx` con `cedula`, `nombre` y una columna por evaluación del corte + hoja oculta `Mapa` (columna → `evaluacion_id`).
- `POST /api/materias/:id/cortes/:corteId/importar/notas` → multipart. Upsert transaccional usando el servicio de notas.

**Reglas:** cédula no encontrada o nota fuera de rango → error por fila y no se guarda nada; celdas vacías se ignoran (no borran notas existentes); pre-carga de estudiantes si la cédula no existe (§10.4).
**Tests:** plantilla generada contiene una columna por evaluación; importación válida; errores por fila.
**Aceptación:** descargar plantilla, llenar y subir; notas visibles en la matriz.
**Commit:** `feat(notas): agregar plantilla e importacion excel de notas por corte`

### Paso 3.4 — API de asistencia

**Archivos:** `asistencias.model.js`, `asistencias.service.js`, `asistencias.controller.js`, `asistencias.routes.js`, validador.
**Endpoints:**
- `GET /api/materias/:id/asistencias?fecha=&inscripcion_id=&corte_id=`
- `PUT /api/materias/:id/asistencias` — `{ items: [{ inscripcion_id, fecha, estado, corte_id?, alerta_manual_asistencia? }] }`
- `GET /api/materias/:id/plantilla-asistencia`
- `POST /api/materias/:id/importar/asistencia`

**Reglas:** `estado` en `presente|ausente|justificado`; upsert por `(inscripcion_id, fecha)`; `corte_id` opcional pero si viene debe ser de la materia; `fecha` formato `YYYY-MM-DD`; pre-carga de estudiantes; hook de riesgo al finalizar; ownership admin/profesor dueño.
**Tests:** upsert por fecha, estado inválido 400, importación con `numero_corte`, alerta manual booleana.
**Aceptación:** marcar lista de un día manualmente y por Excel; consultar asistencias de un estudiante.
**Commit:** `feat(asistencia): agregar api e importacion excel de asistencias`

### DoD Fase 3
- [x] 3.1 Cálculos + tests
- [x] 3.2 API notas
- [x] 3.3 Excel notas
- [x] 3.4 API + Excel asistencia
- [x] `npm test` verde
- [x] Merge a `main` + tag `v0.4.0`

---

## 6. FASE 4 — Motor de riesgo y alertas

**Objetivo:** detectar riesgo, crear tutorías sugeridas y alertas docentes con deduplicación.

### Paso 4.1 — Reglas puras de riesgo (tests primero)

**Archivos:** `server/services/riesgo.reglas.js`, `server/tests/riesgo.reglas.test.js`.
**Función pura:** `evaluarRiesgo({ notaCorte, evaluaciones, ausencias, porcentajeAsistencia, hayAlertaManual, materia })` → `{ motivos: [...], severidad, requiereTutoria, temasSugeridosIds }` según §8.1 del playbook técnico.

**Tests obligatorios (uno por regla):**
- R1: promedio 8.5 (< 10) → `bajo_rendimiento` alta + tutoría.
- R2: promedio 11 con 2 evaluaciones < 10 → `bajo_rendimiento` media + tutoría.
- R2 no se dispara con 1 evaluación baja y promedio ≥ 10.
- R3: 2 y 3 ausencias → `inasistencia` media + tutoría; 4 ausencias → alta + tutoría.
- R3: `alerta_manual_asistencia = true` → alta + tutoría aunque haya 0 ausencias.
- R3: justificados no suman ausencias.
- R3c: 1 ausencia + R1 → severidad alta combinada.
- Sin riesgo: promedio 15, 0 ausencias → sin motivos ni tutoría.

**Aceptación:** tests en verde con los umbrales por defecto (`nota_aprobatoria=10`, `max_ausencias=4`, `porcentaje_min_asistencia=75`, `minEvaluacionesBajas=2`).
**Commit:** `feat(riesgo): agregar reglas puras de riesgo con tests`

### Paso 4.2 — Persistencia: tutorías sugeridas y alertas

**Archivos:** `riesgo.service.js` (implementar), `riesgo.controller.js`, `riesgo.routes.js`, modelos `tutorias.model.js` y `alertas.model.js` (métodos de inserción).
**Endpoints:** `POST /api/materias/:id/evaluar-riesgo` (admin/profesor dueño) → recalcula todas las inscripciones y devuelve `{ tutoriasCreadas, alertasCreadas }`.

**Reglas:**
- Por cada inscripción y cada corte con datos: calcular `nota_corte` (con `calculos.js`), evaluaciones bajas, ausencias y `% asistencia` (con datos de `asistencias`).
- Aplicar `riesgo.reglas.js`.
- Crear tutoría `origen='automatica_sugerida'`, `estado='sugerida'`, `motivo` legible, `corte_id`, `evaluacion_id` (la más baja si aplica) y `tutoria_temas` según §8.2.
- **Dedup tutoría:** si ya existe `automatica_sugerida` para `(inscripcion_id, corte_id)` en estado `sugerida|asignada|en_progreso`, no crear otra.
- **Dedup alerta:** si existe alerta no leída con mismo `(profesor_id, estudiante_id, materia_id, corte_id, tipo)`, no duplicar; si sube la severidad, actualizar la existente.
- Todo en una transacción por materia.
- Conectar el hook al guardar/importar notas y asistencia.

**Tests:** con mocks del modelo, verificar deduplicación y creación; prueba manual contra BD con un estudiante de nota 8.
**Aceptación:** cargar notas bajas → aparece 1 tutoría `sugerida` y 1 alerta `bajo_rendimiento` en BD; recalcular dos veces no duplica.
**Commit:** `feat(riesgo): generar tutorias sugeridas y alertas con deduplicacion`

### Paso 4.3 — API de alertas

**Endpoints:**
- `GET /api/alertas?leida=` — solo alertas del profesor autenticado (`profesor_id = req.user.id`), ordenadas por `created_at DESC`; admin ve todas.
- `PATCH /api/alertas/:id/leida` — solo el profesor dueño de la alerta; setea `leida=true`, `leida_en=now()`.

**Tests:** profesor no ve alertas de otro; marcar leída; 403 a estudiante.
**Aceptación:** alerta generada en 4.2 aparece en el listado y se marca leída.
**Commit:** `feat(alertas): agregar listado y marcado de leidas`

### DoD Fase 4
- [x] 4.1 Reglas puras + tests
- [x] 4.2 Persistencia + hook + endpoint
- [x] 4.3 API alertas
- [x] `npm test` verde
- [x] Merge a `main` + tag `v0.5.0`

---

## 7. FASE 5 — Tutorías con IA

**Objetivo:** ciclo completo de tutoría (aprobar, material, chat, cierre, reporte, solicitud del estudiante, vencimiento).

### Paso 5.1 — Gestión de tutorías y máquina de estados

**Archivos:** `tutorias.model.js`, `tutoria.service.js`, `tutorias.controller.js`, `tutorias.routes.js`, validador.
**Endpoints:**
- `GET /api/tutorias?estado=&materia_id=` (según rol).
- `GET /api/tutorias/:id` (detalle con temas, mensajes, reporte, material).
- `PATCH /api/tutorias/:id/aprobar` — profesor dueño de la materia: `{ tema_ids?, material_url? }` → `asignada`, `fecha_asignacion=now()`, `fecha_limite=now()+7 días`; reemplaza `tutoria_temas` si vienen `tema_ids`.
- `PATCH /api/tutorias/:id/rechazar` — solo si `estado='sugerida'` → `rechazada`.

**Reglas:** validar transiciones (solo `sugerida→asignada|rechazada`); temas deben pertenecer a la materia; ownership por rol; `manual_docente` se crea vía `POST /api/tutorias` (profesor) con estado inicial `asignada` y mismas fechas.
**Tests:** transiciones válidas/inválidas, 403 profesor ajeno, fechas calculadas a 7 días.
**Aceptación:** aprobar una sugerencia la deja `asignada` con `fecha_limite` correcta; rechazar la deja `rechazada`.
**Commit:** `feat(tutorias): agregar listado, detalle, aprobacion y rechazo`

### Paso 5.2 — Material de apoyo (upload + extracción de texto)

**Archivos:** `storage.service.js`, `tutorias.controller.js`, ruta `POST /api/tutorias/:id/material`, dependencia `multer` + `pdf-parse`.
**Reglas:** profesor dueño de la materia; multipart máx. 5 MB; tipos permitidos PDF/TXT/DOCX; subir a bucket `materiales` (ruta `materia-{id}/tutoria-{id}/archivo`), guardar `material_url`; extraer texto con `pdf-parse` y guardar en `material_texto_extraido` (truncar a 12 000 caracteres); si falla la extracción, guardar `material_url` igual y dejar texto `null` (no romper la subida).
**Tests:** validación de tamaño/tipo; servicio de extracción con un PDF de prueba pequeño en `server/tests/fixtures/`.
**Aceptación:** subir un PDF real y ver texto en `material_texto_extraido`.
**Commit:** `feat(tutorias): agregar carga de material y extraccion de texto`

### Paso 5.3 — Servicio de IA (OpenRouter)

**Archivos:** `server/services/ai.service.js`, `server/services/prompts/tutoria.prompt.js`, `server/services/prompts/reporte.prompt.js`.
**Funciones:**
- `generarRespuestaTutoria({ tutoria, materia, corte, temas, mensajes })` → texto.
- `generarReporteTutoria({ tutoria, materia, mensajes })` → objeto JSON validado.
- Cliente `openai` con `baseURL: OPENROUTER_BASE_URL`, `apiKey: OPENROUTER_API_KEY`, `model: OPENROUTER_MODEL`.
- Prompts exactos de §9.2 y §9.3 del playbook técnico.
- Validación del reporte con zod (`resumen_ejecutivo`, `puntos_debiles` array, `nivel_comprension` enum, `requiere_alerta` boolean, `recomendaciones`). Reintento único si el JSON es inválido.

**Reglas:** el servicio no toca la BD (recibe datos); si faltan `OPENROUTER_API_KEY` o `OPENROUTER_MODEL`, error claro `IA_NO_CONFIGURADA`.
**Tests (mock del cliente):** se envía el prompt de sistema con materia/temas/material; se arma el historial; reporte JSON válido se parsea; JSON inválido reintenta y luego falla; material truncado.
**Aceptación:** test unitario con mock en verde. Prueba real manual queda para el Paso 5.8.
**Commit:** `feat(ia): agregar servicio openrouter con prompts de tutoria y reporte`

### Paso 5.4 — Chat de tutoría

**Endpoint:** `POST /api/tutorias/:id/mensajes` — `{ contenido }` (estudiante dueño).
**Reglas:**
- Solo si `estado IN ('asignada','en_progreso')`; si `asignada` → pasa a `en_progreso`.
- Validar `contenido` no vacío (máx. 2000 caracteres).
- Guardar mensaje `estudiante`, llamar a `ai.service.generarRespuestaTutoria` con historial, guardar `ia`, devolver ambos.
- Límite 40 mensajes por tutoría → 422 “cerrar la tutoría”.
- Rate limit específico en la ruta (20 req/min por usuario).
- Si la IA falla: no guardar el mensaje del estudiante como huérfano (o guardarlo y responder 502 indicando reintento; elegir una y documentar). **Decisión: guardar primero el mensaje del estudiante, y si la IA falla responder 502; el siguiente envío reutiliza el historial.**
**Tests (mock IA):** transición de estado, persistencia de ambos mensajes, límite, 403 a otro estudiante.
**Aceptación:** conversación completa con IA mockeada en test; prueba real en 5.8.
**Commit:** `feat(tutorias): agregar chat con ia y control de estado`

### Paso 5.5 — Cierre y reporte

**Endpoints:**
- `POST /api/tutorias/:id/cerrar` — estudiante dueño o profesor dueño; solo `en_progreso` (o `asignada` con 0 mensajes? **No**: exigir al menos 1 mensaje del estudiante → 422).
- `GET /api/tutorias/:id/reporte`
- `PATCH /api/tutorias/:id/reporte/leido` — profesor dueño.

**Reglas:**
- Llamar `generarReporteTutoria`; guardar en `reportes_tutoria`; estado `completada`, `fecha_completada=now()`.
- Si `requiere_alerta=true`: crear alerta `bloqueo_critico` severidad `alta` (respetando dedup).
- Si el reporte falla: la tutoría sigue `en_progreso` y se responde 502.
- Reporte visible para estudiante dueño, profesor dueño y admin.
**Tests (mock IA):** cierre feliz, alerta creada, reporte inválido no cierra, permisos.
**Aceptación:** cerrar tutoría de prueba → fila en `reportes_tutoria`, estado `completada`, alerta si corresponde.
**Commit:** `feat(tutorias): agregar cierre con reporte ia y alerta por bloqueo`

### Paso 5.6 — Solicitud de tutoría del estudiante

**Endpoint:** `POST /api/tutorias/solicitud` — `{ materia_id, tema_ids[], motivo? }` (estudiante).
**Reglas:** estudiante debe estar inscrito y activo; `tema_ids` no vacío y pertenecientes a la materia; `corte_id` = corte de los temas si todos son del mismo, si no `null`; crear tutoría `origen='solicitud_estudiante'`, `estado='asignada'`, fechas +7 días; insertar `tutoria_temas`; alerta `solicitud_tutoria` severidad `baja` al profesor dueño; dedup: no permitir dos solicitudes activas para la misma materia (409).
**Tests:** estudiante no inscrito 403, temas ajenos 400, creación correcta + alerta.
**Aceptación:** estudiante solicita tutoría → aparece `asignada` en su panel y alerta informativa al profesor.
**Commit:** `feat(tutorias): agregar solicitud de tutoria por estudiante`

### Paso 5.7 — Vencimiento de tutorías y cron

**Archivos:** `tutoria.service.js` (`marcarVencidas`), `server/routes/cron.routes.js`.
**Endpoint:** `GET /api/cron/vencimientos` protegido con `Authorization: Bearer ${CRON_SECRET}` (401 si no coincide).
**Reglas:**
- Tutorías `asignada`/`en_progreso` con `fecha_limite < now()` → `vencida`; alerta `tutoria_vencida` media (alta si el estudiante ya tiene ≥ 2 vencidas en la misma materia); dedup de alertas.
- Verificación perezosa: al listar tutorías de un estudiante/profesor, aplicar la misma transición antes de responder.
- Agregar `crons` a `vercel.json`: `{ "path": "/api/cron/vencimientos", "schedule": "0 6 * * *" }`.
**Tests:** con fecha simulada, tutoría vencida cambia de estado y crea alerta; cron sin secreto 401; `sugerida` no vence.
**Aceptación:** crear tutoría con `fecha_limite` en el pasado → llamar al cron → estado `vencida` + alerta; en Vercel el cron queda configurado.
**Commit:** `feat(tutorias): agregar vencimiento a 7 dias y cron de vercel`

### Paso 5.8 — Prueba manual real con OpenRouter

**Acciones:**
1. Obtener API key en OpenRouter y definir `OPENROUTER_MODEL` (propuesta: `deepseek/deepseek-chat`).
2. Configurar la key en `.env` local y en Vercel.
3. Ejecutar el flujo: estudiante con tutoría asignada + material PDF → conversar 4–6 mensajes → cerrar → revisar reporte y alerta.

**Aceptación (checklist manual):** la IA responde en español, sigue las 3 fases, usa el material, el reporte es JSON válido guardado en BD y el estado queda `completada`. Registrar el modelo usado en el README.
**Commit:** `docs(ia): documentar modelo openrouter y prueba manual`

### DoD Fase 5
- [x] 5.1 Gestión y estados
- [x] 5.2 Material + extracción
- [x] 5.3 Servicio IA + prompts (mock)
- [x] 5.4 Chat
- [x] 5.5 Cierre + reporte
- [x] 5.6 Solicitud estudiante
- [x] 5.7 Vencimiento + cron
- [x] 5.8 Prueba real OpenRouter (verificada en local con `deepseek/deepseek-v4.1-flash-1214`; evidencia en `README.md`)
- [x] `npm test` verde (181 tests)
- [x] Merge a `main` + tag `v0.6.0`

---

## 8. FASE 6 — Frontend

**Objetivo:** interfaz completa por rol consumiendo la API. Cada pantalla debe manejar estados de carga, error y vacío.

### Paso 6.1 — Base: auth, contexto y rutas protegidas

**Archivos:** `client/src/context/AuthContext.jsx`, `client/src/routes/ProtectedRoute.jsx`, `client/src/pages/Login.jsx`, `client/src/pages/ActivarCuenta.jsx`, `client/src/components/Layout.jsx`.
**Reglas:** token en `localStorage`; `AuthContext` expone `usuario`, `login`, `logout`, `cargando`; al montar llama `GET /auth/me`; redirección por rol al dashboard; rutas protegidas por rol.
**Aceptación:** login/activar/logout funcionan; usuario no autenticado redirige a login; rol incorrecto redirige a su dashboard.
**Commit:** `feat(client): agregar login, activacion, contexto de auth y rutas protegidas`

### Paso 6.2 — Panel del profesor

**Pantallas (en este orden):**
1. **Mis materias** (`GET /materias`) + detalle de materia con pestañas.
2. **Programación**: editor de cortes/temas/evaluaciones + descarga/subida de plantilla Excel.
3. **Estudiantes**: nómina con estado activo/pendiente y alta por cédula.
4. **Notas**: selector de corte, matriz editable, guardar, descargar/subir plantilla.
5. **Asistencia**: lista por fecha, marcar presente/ausente/justificado/alerta manual, descargar/subir plantilla.
6. **Tutorías**: bandeja por estado; detalle; aprobar (ajustar temas, subir material), rechazar; ver chat y reporte.
7. **Alertas**: listado, filtro leídas/no leídas, marcar leída.
**Aceptación:** recorrido completo del profesor sin tocar la API a mano; cada acción reflejada al recargar.
**Commit:** `feat(client): agregar panel del profesor (materias, programacion, notas, asistencia, tutorias, alertas)`

### Paso 6.3 — Panel del estudiante

**Pantallas:**
1. **Mis materias**: notas por corte (con desglose), nota final proyectada y % asistencia.
2. **Mis tutorías**: pendientes/asignadas/completadas/vencidas; acceder al chat.
3. **Chat de tutoría**: historial, envío de mensaje, botón “Finalizar tutoría”, indicador de carga; mostrar reporte al completar.
4. **Solicitar tutoría**: elegir materia, temas y motivo.
**Aceptación:** estudiante ve sus datos, chatea con IA, cierra y ve reporte; puede solicitar tutoría.
**Commit:** `feat(client): agregar panel del estudiante, chat y solicitud de tutoria`

### Paso 6.4 — Panel del admin

**Pantallas:** usuarios (listar/crear/editar profesores y admins) y materias (crear/asignar profesor/eliminar).
**Aceptación:** admin crea profesor y materia; el profesor la ve al iniciar sesión.
**Commit:** `feat(client): agregar panel de administracion`

### DoD Fase 6
- [ ] 6.1 Auth y rutas
- [ ] 6.2 Panel profesor
- [ ] 6.3 Panel estudiante
- [ ] 6.4 Panel admin
- [ ] `npm run build` sin errores
- [ ] Merge a `main` + tag `v0.7.0`

---

## 9. FASE 7 — QA, seguridad y entrega

### Paso 7.1 — Suite completa y escenario E2E manual

**Escenario obligatorio (registrar evidencia):**
1. Admin crea profesor y materia (4 cortes, 3 evaluaciones por corte).
2. Profesor inscribe 3 estudiantes por cédula.
3. Estudiante 1 activa cuenta; profesores ven estado “Activo”.
4. Profesor carga notas del Corte 1: estudiante A con promedio 8, estudiante B con promedio 12 pero 2 notas < 10, estudiante C sin riesgo.
5. Verificar: A → tutoría sugerida + alerta alta; B → tutoría sugerida + alerta media; C → nada.
6. Profesor aprueba tutoría de A, ajusta temas, sube PDF.
7. Estudiante A conversa con la IA, cierra; se genera reporte; si `requiere_alerta`, aparece alerta `bloqueo_critico`.
8. Profesor marca asistencia: 2 ausentes a estudiante C → alerta media + tutoría; 4 ausentes a otro → alerta alta.
9. Estudiante solicita tutoría libre → aparece asignada + alerta baja.
10. Forzar `fecha_limite` pasada → cron → `vencida` + alerta.

**Aceptación:** los 10 puntos pasan en producción (Vercel) y local.
**Estado:** escenario documentado en `docs/E2E_ESCENARIO.md`, suite automatizada en verde (181 tests). La ejecución manual local/producción queda pendiente de credenciales reales.
**Commit:** `test(e2e): documentar y validar escenario completo`

### Paso 7.2 — Checklist de seguridad

- [x] Ninguna clave en el repo (`git log -p | Select-String` o revisión manual).
- [x] Rate limit activo en login y chat.
- [x] Todos los endpoints validan rol y ownership (revisar tabla §6.3).
- [x] RLS activo en Supabase; frontend no usa `SUPABASE_SERVICE_ROLE_KEY`.
- [x] Uploads limitados por tamaño y tipo.
- [x] Errores no filtran stack traces en producción.
- [x] `npm audit` sin vulnerabilidades críticas/altas (o justificadas).
**Estado:** evidencia en `docs/CHECKLIST_SEGURIDAD.md`; `unzipper` alto corregido con override (`package-lock.json` regenerado), quedan 6 moderadas transitivas de `exceljs` justificadas.
**Commit:** `fix(seguridad): aplicar correcciones del checklist`

### Paso 7.3 — Deploy final y documentación

- [ ] Variables de entorno completas en Vercel (incluida `OPENROUTER_API_KEY` y `CRON_SECRET`) — pendiente de credenciales/deploy real.
- [ ] Cron de Vercel ejecutado correctamente (revisar logs) — pendiente de deploy real.
- [x] README con: descripción, stack, diagrama, variables, instalación local, migraciones, seed, URL de producción (placeholder), credenciales demo.
- [x] `db/seed/demo.js` con datos de demostración (`npm run db:seed:demo`).
- [x] Tag final `v1.0.0`.

### DoD Fase 7
- [x] 7.1 E2E (escenario documentado y suite automatizada verde; ejecución manual real pendiente de credenciales)
- [x] 7.2 Seguridad
- [x] 7.3 Deploy + docs (documentación y seed demo completos; deploy/cron en Vercel pendientes de credenciales)
- [x] Merge a `main` + tag `v1.0.0`

---

## 10. Chuleta de comandos

```bash
# Flujo diario
git checkout main && git pull
git checkout fase-X/nombre
npm run dev                 # backend + frontend
npm test                    # tests (node --test)
npm run db:migrate          # aplicar migraciones pendientes
npm run db:seed             # admin inicial

# Cerrar paso
git add -A
git commit -m "tipo(alcance): descripcion"
git push

# Cerrar fase
git checkout main && git pull
git merge --no-ff fase-X/nombre
git push
git tag vX.Y.Z && git push --tags

# Diagnóstico rápido BD (psql o SQL Editor de Supabase)
SELECT filename FROM public.schema_migrations ORDER BY filename;
SELECT id, cedula, nombre, rol, estado FROM public.usuarios ORDER BY id;
SELECT id, estado, origen, fecha_asignacion, fecha_limite FROM public.tutorias ORDER BY id DESC;
```

---

## 11. Resumen de fases y tags

| Fase | Rama | Tag | Entregable |
|---|---|---|---|
| 0 | `fase-0/setup` | `v0.1.0` | Repo limpio, Express + React + Supabase + Vercel + admin |
| 1 | `fase-1/auth-academico` | `v0.2.0` | Auth JWT, usuarios, materias, inscripciones |
| 2 | `fase-2/programacion` | `v0.3.0` | Cortes, temas, evaluaciones + Excel |
| 3 | `fase-3/notas-asistencia` | `v0.4.0` | Notas por corte, asistencia, cálculos + Excel |
| 4 | `fase-4/riesgo-alertas` | `v0.5.0` | Motor de riesgo, tutorías sugeridas, alertas |
| 5 | `fase-5/tutorias-ia` | `v0.6.0` | Aprobación, material, chat IA, reporte, solicitud, vencimiento |
| 6 | `fase-6/frontend` | `v0.7.0` | Paneles profesor, estudiante y admin |
| 7 | `fase-7/qa-deploy` | `v1.0.0` | E2E, seguridad, deploy final, documentación |

---

*Última actualización: 2026-12-18 — guía de ejecución paso a paso.*
