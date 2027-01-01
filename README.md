# BD Avanzada — Sistema de Tutorías Académicas

Backend API para la gestión académica de materias, programación por cortes, notas, asistencia, motor de riesgo, tutorías con IA (OpenRouter), reportes y alertas docentes.

## Stack

- **Runtime:** Node.js (ESM) + Express 5
- **Base de datos:** PostgreSQL (Supabase Transaction Pooler) con `pg`
- **Autenticación:** JWT HS256 (`{ sub, rol, cedula }`) + bcrypt (costo 12)
- **Validación:** zod
- **Excel:** `exceljs` (plantillas e importación de programación, notas y asistencia)
- **Archivos:** `multer` (memoria, máx. 5 MB) + Supabase Storage + `pdf-parse`
- **IA:** `openai` SDK apuntando a OpenRouter
- **Tests:** `node --test` + `supertest` (sin BD real; IA y almacenamiento mockeados)
- **Deploy:** Vercel (`api/index.js` + `vercel.json` con cron diario)

## Arquitectura

```text
Cliente (futuro frontend / HTTP)
        │
        ▼
server/app.js (helmet, cors, json, rutas)
        │
        ├── routes → controllers → services → models → PostgreSQL (Supabase)
        │                              │
        │                              ├── excel.service.js (plantillas/importación)
        │                              ├── riesgo.reglas.js (reglas puras R1–R3c)
        │                              ├── storage.service.js (Storage + extracción PDF/TXT)
        │                              └── ai.service.js (OpenRouter + prompts)
        │
        └── /api/cron/vencimientos (Bearer CRON_SECRET, Vercel Cron 06:00 UTC)
```

Estructura principal:

```text
api/index.js                 Entry point serverless de Vercel
server/
  app.js                     Configuración de Express y montaje de rutas
  config/                    env.js (zod) y db.js (pool pg)
  controllers/               Controladores HTTP
  middlewares/               auth, roles, validate, upload, error
  models/                    Acceso SQL parametrizado (sin SELECT *)
  routes/                    Rutas por dominio
  services/                  Lógica de negocio y transacciones
  services/prompts/          Prompts de tutoría y reporte
  tests/                     Tests de integración/unitarios + fixtures
  utils/                     calculos.js, httpError.js
  validators/                Esquemas zod
db/migrations/               Migraciones SQL
server/scripts/              migrate.js, seed-admin.js
vercel.json                  Configuración de Vercel Cron
```

## Variables de entorno

Copiar `.env.example` a `.env` y completar:

| Variable | Requerida | Descripción |
|---|---|---|
| `DATABASE_URL` | Sí | Cadena de conexión PostgreSQL/Supabase (`sslmode=require`) |
| `JWT_SECRET` | Sí | Secreto JWT (mínimo 16 caracteres) |
| `JWT_EXPIRES_IN` | No | Duración del token (default `8h`) |
| `ADMIN_CEDULA` / `ADMIN_NOMBRE` / `ADMIN_CORREO` / `ADMIN_PASSWORD` | Sí para seed | Datos del administrador inicial |
| `OPENROUTER_API_KEY` | Sí para IA real | API key de OpenRouter |
| `OPENROUTER_MODEL` | Sí para IA real | Modelo (propuesta: `deepseek/deepseek-chat`) |
| `OPENROUTER_BASE_URL` | No | Default `https://openrouter.ai/api/v1` |
| `SUPABASE_URL` | Sí para material | URL del proyecto Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Sí para material | Service role key (solo backend) |
| `SUPABASE_BUCKET_MATERIALES` | No | Default `materiales` |
| `CRON_SECRET` | Sí para cron | Secreto Bearer del endpoint `/api/cron/vencimientos` |
| `CORS_ORIGIN` | No | Orígenes permitidos (coma-separados) |
| `PORT` | No | Puerto local (default `3000`) |

Nunca commitear `.env` ni claves reales.

## Instalación local

```bash
npm install
cp .env.example .env        # completar variables
npm run db:migrate          # aplicar migraciones pendientes
npm run db:seed             # crear administrador inicial
npm run db:seed:demo        # (opcional) datos de demostración
npm run dev                 # servidor en http://localhost:3000
npm test                    # suite de tests (sin BD real)
```

El servidor local usa `server/index.js`; en Vercel se expone `api/index.js`.

## Migraciones y seed

- `npm run db:migrate` ejecuta los archivos de `db/migrations/` pendientes y registra su nombre en `public.schema_migrations`.
- `001_endurecer_esquema.sql` endurece constraints, índices, `updated_at`, RLS y columnas de tutorías/alertas/reportes.
- `002_usuarios_estado_inactivo.sql` agrega el estado `inactivo` para la inactivación lógica de usuarios.
- `003_evaluaciones_ponderacion_final.sql` convierte las ponderaciones de evaluaciones a % de la nota final (cada corte suma su ponderación).
- `004_limpiar_prefijo_cedula_estudiantes.sql` normaliza las cédulas de estudiantes importadas desde Excel/PDF.
- `npm run db:seed` crea el administrador con `ADMIN_*` si no existe (bcrypt costo 12).

> En Vercel (equipo Hobby) solo los despliegues cuyo commit autor pertenece al owner del equipo se permiten; si un colaborador hace push, el owner debe publicar un commit encima o desplegar con su propia cuenta.

### Datos de demostración (opcional)

`npm run db:seed:demo` (`db/seed/demo.js`) crea de forma idempotente:

- Profesor demo y 3 estudiantes activos inscritos en la materia `DEMO101` (`Cálculo I (Demo)`,
  periodo `2026-1`), con 4 cortes y 3 evaluaciones por corte.
- Notas del Corte 1 para reproducir el escenario de riesgo: estudiante A promedio 8 (riesgo
  alto), estudiante B promedio 12 con dos notas < 10 (riesgo medio) y estudiante C sin riesgo.
- Al guardar las notas se ejecuta el motor de riesgo y se generan las tutorías sugeridas y
  alertas correspondientes.

Credenciales demo (todas con contraseña `Demo1234!`; cambiar en producción):

| Rol | Cédula | Correo |
|---|---|---|
| Profesor | `2000000001` | `profesor.demo@example.com` |
| Estudiante A | `3000000001` | `ana.demo@example.com` |
| Estudiante B | `3000000002` | `bruno.demo@example.com` |
| Estudiante C | `3000000003` | `carla.demo@example.com` |

El administrador se crea con `npm run db:seed` usando las variables `ADMIN_*` de `.env`.

## API (resumen)

Todas las rutas (salvo health, login/activar y cron) requieren `Authorization: Bearer <JWT>`.

- **Auth:** `POST /api/auth/activar`, `POST /api/auth/login`, `GET /api/auth/me`
- **Usuarios:** CRUD `/api/usuarios` (admin)
- **Materias e inscripciones:** `/api/materias`, `/api/materias/:id/inscripciones`
- **Programación:** cortes, temas, evaluaciones y plantillas Excel `/api/materias/:id/...`
- **Notas:** `/api/materias/:id/notas` + plantilla/importación Excel + vista estudiante
- **Asistencia:** `/api/materias/:id/asistencias` + plantilla/importación Excel
- **Riesgo:** `POST /api/materias/:id/evaluar-riesgo`
- **Alertas:** `GET /api/alertas?leida=`, `PATCH /api/alertas/:id/leida`
- **Tutorías:** `GET/POST /api/tutorias`, `GET /api/tutorias/:id`, `PATCH /api/tutorias/:id/aprobar|rechazar`, `POST /api/tutorias/:id/material`, `POST /api/tutorias/:id/mensajes`, `POST /api/tutorias/:id/cerrar`, `GET /api/tutorias/:id/reporte`, `PATCH /api/tutorias/:id/reporte/leido`, `POST /api/tutorias/solicitud`
- **Cron:** `GET /api/cron/vencimientos` con `Authorization: Bearer ${CRON_SECRET}`

## Tutorías con IA (OpenRouter)

- Modelo propuesto/configurable: `OPENROUTER_MODEL=deepseek/deepseek-chat` (vía OpenRouter, `OPENROUTER_BASE_URL=https://openrouter.ai/api/v1`).
- `server/services/ai.service.js` es el único módulo que conoce OpenRouter.
- Prompts en `server/services/prompts/tutoria.prompt.js` y `reporte.prompt.js` (3 fases, una pregunta a la vez, material truncado a 12 000 caracteres, reporte JSON validado con zod y reintento único).
- Si faltan `OPENROUTER_API_KEY` o `OPENROUTER_MODEL`, la API responde `503 IA_NO_CONFIGURADA`.
- Decisión de chat: el mensaje del estudiante se guarda antes de llamar a la IA; si la IA falla se responde `502` y el siguiente envío reutiliza el historial.

### Prueba manual real con OpenRouter (Paso 5.8 — verificada)

> Estado: **verificada** en local el 2026-12-21 con el modelo `deepseek/deepseek-v4.1-flash-1214`
> vía OpenRouter. Evidencia: tutoría demo `id=2` (estudiante A, materia `DEMO101`) aprobada con
> material `material-limites.txt` (1619 caracteres extraídos y guardados), 5 mensajes del
> estudiante y 5 respuestas de la IA en español siguiendo las 3 fases; cierre con reporte JSON
> válido en `reportes_tutoria` (`nivel_comprension=medio`, `puntos_debiles` con 3 elementos,
> `requiere_alerta=false`), estado `completada` y `leido_por_profesor=true`. Al no requerir
> alerta no se generó `bloqueo_critico`; se mantiene la alerta previa `bajo_rendimiento` alta.
> La verificación en producción queda pendiente del deploy (Fase 7.3). La suite automatizada
> cubre el flujo con IA mockeada.

Checklist manual:

1. Configurar `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` y credenciales de Supabase/Storage en `.env` local y en Vercel.
2. Ejecutar migraciones y seed; crear profesor, materia, programación y un estudiante inscrito con tutoría `asignada` y material PDF de apoyo.
3. Conversar 4–6 mensajes como estudiante; verificar que la IA responde en español, sigue las 3 fases y usa el material sin revelar el contexto privado literal.
4. Cerrar la tutoría; verificar `reportes_tutoria` (JSON válido con `resumen_ejecutivo`, `puntos_debiles`, `nivel_comprension`, `requiere_alerta`, `recomendaciones`), estado `completada` y alerta `bloqueo_critico` si `requiere_alerta=true`.
5. Registrar el modelo usado y la evidencia de la prueba.

## Tests

```bash
npm test
```

La suite usa `node --test`, `supertest` y mocks de modelos/IA/Storage; no se conecta a PostgreSQL real.
Estado actual: **181 tests en 20 suites en verde**.

Documentación de QA:

- [Playbook de verificación (Verify-Agent + Playwright)](PLAYBOOK_VERIFICACION.md)
- [Escenario E2E obligatorio (10 pasos)](docs/E2E_ESCENARIO.md)
- [Checklist de seguridad](docs/CHECKLIST_SEGURIDAD.md)

Verificación E2E (Playwright, sin base de datos real; usa un mock en memoria):

```bash
npm run verify:install   # una vez por máquina
npm run verify:e2e       # suite E2E (proyecto chromium)
npm run verify:e2e:live  # humo contra backend + frontend reales
npm run verify           # tests backend + tests cliente + build + E2E
```

## Deploy (Vercel)

- URL de producción: `https://<proyecto>.vercel.app` *(pendiente de completar al realizar el deploy final)*.
- Estado del deploy y del cron: pendiente de verificación con credenciales reales; registrar
  la URL y la evidencia en `docs/E2E_ESCENARIO.md`.

- Configurar todas las variables de entorno del backend en Vercel (incluidas `OPENROUTER_API_KEY`, `CRON_SECRET`, `SUPABASE_*`).
- `vercel.json` programa el cron diario `GET /api/cron/vencimientos` a las `0 6 * * *` (06:00 UTC).
- Verificar en logs de Vercel la ejecución del cron y el estado de tutorías vencidas.
