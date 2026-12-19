# Checklist de seguridad (Fase 7.2)

Revisión del backend al cierre de la Fase 5 / inicio de Fase 7.

- [x] **Ninguna clave en el repo**
  - `.env` y `.env.*` están en `.gitignore` (solo se permite `.env.example`).
  - `.env.example` contiene únicamente valores vacíos o defaults no sensibles.
  - `git grep` sobre el historial no encontró claves reales (`sk-...`, `service_role`,
    `JWT_SECRET`/`OPENROUTER_API_KEY`/`SUPABASE_SERVICE_ROLE_KEY`/`CRON_SECRET` con valor).
  - `JWT_SECRET` exige mínimo 16 caracteres en `server/config/env.js`; el JWT se firma con
    HS256 y se verifica restringiendo `algorithms: ['HS256']`.
  - Contraseñas con bcrypt costo 12; `password_hash` nunca se expone en respuestas.

- [x] **Rate limit activo en login y chat**
  - Login/activación: 10 intentos / 15 min por IP (`authLimiter` en
    `server/routes/auth.routes.js`), respuesta `429 DEMASIADAS_SOLICITUDES`.
  - Chat: 20 mensajes / min por `req.user.id` con fallback `ipKeyGenerator` (`chatLimiter`
    en `server/routes/tutorias.routes.js`).
  - Ambos se desactivan solo con `NODE_ENV=test` para la suite automatizada.

- [x] **Todos los endpoints validan rol y ownership (matriz §6.3)**
  - Usuarios: rutas completas bajo `auth + requireRol('admin')`.
  - Materias: `obtenerMateriaVisible` (admin, profesor dueño, estudiante inscrito) y
    `obtenerMateriaGestionable` (admin o profesor dueño); profesor solo edita nombre y
    umbrales (`CAMPOS_EDITABLES_PROFESOR`).
  - Programación, inscripciones/nómina, notas, asistencias y riesgo: `obtenerMateriaGestionable`;
    notas de estudiante solo las propias (`obtenerNotasEstudiante`).
  - Alertas: solo profesor dueño o admin; `marcarLeida` valida `profesor_id`.
  - Tutorías: listado/detalle filtrados por rol y dueño; aprobar/rechazar/material solo
    profesor dueño o admin; chat/cerrar solo estudiante dueño (cerrar también profesor dueño);
    reporte visible para dueños/admin; `marcarReporteLeido` solo profesor dueño/admin;
    solicitud solo estudiante inscrito y activo.
  - Cron: `Authorization: Bearer ${CRON_SECRET}` comparado con `timingSafeEqual`; `401` si
    falta o no coincide.

- [x] **RLS activo en Supabase; frontend no usa `SUPABASE_SERVICE_ROLE_KEY`**
  - `db/migrations/001_endurecer_esquema.sql` habilita RLS en las 14 tablas públicas
    (`usuarios`, `materias`, `inscripciones`, programación, notas, asistencias, tutorías,
    mensajes, reportes y alertas).
  - El backend accede con conexión directa (postgres/service_role) que ignora RLS; la
    `SUPABASE_SERVICE_ROLE_KEY` solo se lee en `server/services/storage.service.js` (servidor).
  - No hay frontend en este repositorio; ninguna variable sensible se expone en respuestas.

- [x] **Uploads limitados por tamaño y tipo**
  - `server/middlewares/upload.js`: `multer.memoryStorage()`, límite de 5 MB y filtro por
    extensión permitida.
  - Excel de programación/notas/asistencia: solo `.xlsx`; material de tutoría: `.pdf`,
    `.txt`, `.docx`.
  - `MulterError` y tipo inválido responden `400 ARCHIVO_INVALIDO` sin exponer detalles
    internos; el material se guarda en Supabase Storage con nombre saneado y ruta por
    materia/tutoría.

- [x] **Errores no filtran stack traces en producción**
  - `server/middlewares/error.js` responde siempre `{ ok: false, error: { code, message, details? } }`
    con mensajes controlados; los `5xx` se registran en consola solo fuera de `test` y nunca
    se envía `err.stack` ni el mensaje crudo de errores desconocidos.
  - `helmet` activo, `x-powered-by` deshabilitado, JSON limitado a `1mb` y CORS restringido
    por `CORS_ORIGIN`.

- [x] **`npm audit` sin vulnerabilidades críticas/altas (o justificadas)**
  - Se añadió `overrides.unzipper = "^0.12.5"` en `package.json` y se regeneró
    `package-lock.json`, resolviendo la vulnerabilidad alta de Zip Slip de `unzipper`
    (`GHSA-2756-j7rr-9464`) usada transitivamente por `exceljs`.
  - Resultado actual de `npm audit --omit=dev`: **0 críticas, 0 altas, 6 moderadas**.
  - Las 6 moderadas son transitivas de `exceljs@4.4.0` (`glob`/`rimraf`/`archiver`/`uuid`).
    No hay versión parcheada compatible de `exceljs` (la corrección sugerida implica bajar a
    `exceljs@3.4.0`, cambio mayor). Mitigación: `exceljs` solo procesa archivos `.xlsx`
    subidos por profesores/admin autenticados, con límite de 5 MB y en el servidor; se
    revisará cuando exista una versión estable corregida.
