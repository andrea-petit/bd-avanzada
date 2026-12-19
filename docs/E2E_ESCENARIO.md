# Escenario E2E obligatorio (Fase 7.1)

Escenario manual de aceptación del backend. Los 10 puntos se ejecutan contra la API real
(local o Vercel) con PostgreSQL/Supabase y, para los pasos de tutoría, con OpenRouter y
Supabase Storage configurados.

## Estado de la evidencia

| Entorno | Estado | Nota |
|---|---|---|
| Automatizado (`npm test`) | ✅ Verificado | 181 tests en 20 suites, IA/Storage/BD mockeados |
| Local manual (API + Supabase + OpenRouter) | ⏳ Pendiente | Requiere `.env` con credenciales reales |
| Producción (Vercel) | ⏳ Pendiente | Requiere deploy, URL y variables de entorno en Vercel |

## Preparación

1. Aplicar migraciones y crear el admin:

   ```bash
   npm run db:migrate
   npm run db:seed
   ```

2. (Opcional) Sembrar datos de demostración con `npm run db:seed:demo`; crea profesor,
   3 estudiantes activos, materia `DEMO101` con 4 cortes/3 evaluaciones por corte y notas
   del Corte 1 equivalentes a los pasos 1–5.
3. Levantar el backend (`npm run dev`) o usar la URL de producción.
4. Variables usadas en los ejemplos:

   ```bash
   export API=http://localhost:3000/api
   export TOKEN_ADMIN=...
   export TOKEN_PROF=...
   export TOKEN_EST=...
   ```

Todas las rutas salvo `POST /api/auth/login`, `POST /api/auth/activar`, `GET /api/health` y
`GET /api/cron/vencimientos` requieren `Authorization: Bearer <JWT>`.

## Pasos

### 1. Admin crea profesor y materia (4 cortes, 3 evaluaciones por corte)

- `POST /api/usuarios` (admin): `{ cedula, nombre, correo, password, rol: "profesor", estado: "activo" }`.
  Respuesta `201`, sin `password_hash`.
- `POST /api/materias` (admin): `{ codigo, nombre, periodo, profesor_id }`.
  Respuesta `201`; umbrales por defecto `escala_maxima=20`, `nota_aprobatoria=10`,
  `porcentaje_min_asistencia=75`, `max_ausencias=4`.
- `PUT /api/materias/:id/programacion` (admin o profesor dueño) con 4 cortes cuya
  `ponderacion_corte` suma 100 y, por corte, 3 evaluaciones cuya `ponderacion` suma 100.
  Respuesta `200` con la programación guardada.

### 2. Profesor inscribe 3 estudiantes por cédula

- `POST /api/materias/:id/inscripciones` (profesor dueño) por cada estudiante:
  `{ cedula, nombre }` (también acepta `{ estudiante_id }`).
  Respuesta `201` con `{ inscripcion, estudiante }`. Los estudiantes quedan `pendiente`.

### 3. Estudiante 1 activa cuenta; profesores ven estado “Activo”

- `POST /api/auth/activar` (público): `{ cedula, correo, password }` → `200`.
- `POST /api/auth/login`: `{ identificador: "<cedula o correo>", password }` → `200` con token.
- `GET /api/materias/:id/estudiantes` (profesor dueño) → el estudiante aparece con
  `estado: "activo"`.

### 4. Profesor carga notas del Corte 1

- `PUT /api/materias/:id/cortes/:corteId/notas` (profesor dueño) con
  `{ items: [{ inscripcion_id, evaluacion_id, calificacion_obtenida }] }`:
  - Estudiante A: promedio 8 (p. ej. 8, 8, 8 sobre 20).
  - Estudiante B: promedio 12 con 2 notas < 10 (p. ej. 8, 8, 20).
  - Estudiante C: sin riesgo (p. ej. 16, 15, 17).
- Respuesta `200` con `riesgo` resumido; internamente se ejecuta el motor de riesgo.

### 5. Verificar sugerencias y alertas

- `GET /api/tutorias?materia_id=:id` (profesor dueño):
  - A → tutoría `sugerida` con severidad alta (R1).
  - B → tutoría `sugerida` con severidad media (R2, dos notas < 10).
  - C → sin tutoría.
- `GET /api/alertas` (profesor dueño): A → alerta `alta`; B → alerta `media`; C → ninguna.
- Repetir `POST /api/materias/:id/evaluar-riesgo` no duplica tutorías ni alertas.

### 6. Profesor aprueba tutoría de A, ajusta temas y sube PDF

- `PATCH /api/tutorias/:id/aprobar` (profesor dueño) con
  `{ tema_ids: [...] }` → `200`, estado `asignada`, `fecha_limite` a 7 días.
- `POST /api/tutorias/:id/material` (profesor dueño, multipart `archivo` `.pdf/.txt/.docx`,
  máx. 5 MB) → `200` con `material_url` y `material_texto_extraido` (PDF/TXT truncado a
  12 000 caracteres).

### 7. Estudiante A conversa con la IA, cierra y se genera reporte

- `POST /api/tutorias/:id/mensajes` (estudiante dueño, rate limit 20/min) con
  `{ contenido }` durante 4–6 mensajes. El primer mensaje guarda al estudiante, pasa la
  tutoría a `en_progreso` y llama a OpenRouter; los siguientes mantienen el historial.
  Límite: 40 mensajes (`422 LIMITE_MENSAJES`).
- `POST /api/tutorias/:id/cerrar` (estudiante o profesor dueño) → `200` con
  `{ tutoria: { estado: "completada", fecha_completada }, reporte }`.
- `GET /api/tutorias/:id/reporte` (dueños/admin) → JSON con `resumen_ejecutivo`,
  `puntos_debiles`, `nivel_comprension`, `requiere_alerta`, `recomendaciones`.
- Si `requiere_alerta=true`, `GET /api/alertas` muestra una alerta `bloqueo_critico` de
  severidad `alta` para el profesor (con dedup si ya existía una no leída).
- `PATCH /api/tutorias/:id/reporte/leido` (profesor dueño/admin) → `200`,
  `leido_por_profesor: true` (idempotente).

### 8. Profesor marca asistencia

- `PUT /api/materias/:id/asistencias` (profesor dueño) con
  `{ items: [{ inscripcion_id, fecha: "YYYY-MM-DD", estado: "ausente", corte_id }] }`:
  - Estudiante C con 2 ausentes → alerta `inasistencia` media + tutoría sugerida (R3).
  - Otro estudiante con 4 ausentes (umbral `max_ausencias`) → alerta `alta` (R3c/R3).
- `GET /api/alertas?leida=false` y `GET /api/tutorias?materia_id=:id` para verificar.

### 9. Estudiante solicita tutoría libre

- `POST /api/tutorias/solicitud` (estudiante autenticado y activo, inscrito) con
  `{ materia_id, tema_ids, motivo? }` → `201`, tutoría `origen: "solicitud_estudiante"`,
  `estado: "asignada"`, `fecha_limite` a 7 días, temas asociados.
- Se crea alerta `solicitud_tutoria` de severidad `baja` para el profesor dueño.
- Una segunda solicitud activa en la misma materia → `409 SOLICITUD_ACTIVA`.
- Temas de otra materia → `400 VALIDACION`; no inscrito/cuenta inactiva → `403`.

### 10. Forzar `fecha_limite` pasada → cron → vencida + alerta

- En SQL Editor/Supabase:
  `UPDATE tutorias SET fecha_limite = now() - interval '1 day' WHERE id = <id>;`
- `GET /api/cron/vencimientos` con `Authorization: Bearer ${CRON_SECRET}` → `200` con
  `{ vencidas, alertasCreadas, alertasActualizadas }`.
- La tutoría pasa a `vencida` y se crea/actualiza alerta `tutoria_vencida` (media; `alta`
  si el estudiante acumula ≥ 2 vencidas en la misma materia). Las `sugerida` no vencen.
- Verificación perezosa: `GET /api/tutorias` también marca vencidas antes de responder.
- Sin secreto o con secreto incorrecto → `401 NO_AUTORIZADO`.

## Cobertura automatizada asociada

| Paso | Tests |
|---|---|
| 1–3 | `server/tests/auth.test.js`, `usuarios.test.js`, `materias.test.js`, `inscripciones.test.js`, `programacion.test.js` |
| 4–5 | `server/tests/notas.test.js`, `riesgo.reglas.test.js`, `riesgo.test.js`, `alertas.test.js` |
| 6 | `server/tests/tutorias.test.js`, `material.test.js` |
| 7 | `server/tests/chat.test.js`, `cierre.test.js`, `ai.test.js` |
| 8 | `server/tests/asistencias.test.js`, `riesgo.test.js` |
| 9 | `server/tests/solicitud.test.js` |
| 10 | `server/tests/vencimiento.test.js` |

## Evidencia manual (completar al ejecutar con credenciales reales)

| Paso | Local | Producción | Observaciones |
|---|---|---|---|
| 1 | [ ] | [ ] | |
| 2 | [ ] | [ ] | |
| 3 | [ ] | [ ] | |
| 4 | [ ] | [ ] | |
| 5 | [ ] | [ ] | |
| 6 | [ ] | [ ] | Modelo OpenRouter: |
| 7 | [ ] | [ ] | `requiere_alerta`: |
| 8 | [ ] | [ ] | |
| 9 | [ ] | [ ] | |
| 10 | [ ] | [ ] | Log del cron Vercel: |
