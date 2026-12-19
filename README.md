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
npm run dev                 # servidor en http://localhost:3000
npm test                    # suite de tests (sin BD real)
```

El servidor local usa `server/index.js`; en Vercel se expone `api/index.js`.

## Migraciones y seed

- `npm run db:migrate` ejecuta los archivos de `db/migrations/` pendientes y registra su nombre en `public.schema_migrations`.
- `001_endurecer_esquema.sql` endurece constraints, índices, `updated_at`, RLS y columnas de tutorías/alertas/reportes.
- `npm run db:seed` crea el administrador con `ADMIN_*` si no existe (bcrypt costo 12).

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

### Prueba manual real con OpenRouter (Paso 5.8 — pendiente de credenciales)

> Estado: **pendiente** de contar con `OPENROUTER_API_KEY` y `OPENROUTER_MODEL` reales. La suite automatizada cubre el flujo con IA mockeada.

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

## Deploy (Vercel)

- Configurar todas las variables de entorno del backend en Vercel (incluidas `OPENROUTER_API_KEY`, `CRON_SECRET`, `SUPABASE_*`).
- `vercel.json` programa el cron diario `GET /api/cron/vencimientos` a las `0 6 * * *` (06:00 UTC).
- Verificar en logs de Vercel la ejecución del cron y el estado de tutorías vencidas.
