import db from '../config/db.js';

const COLUMNAS_TUTORIA = `
  id,
  inscripcion_id,
  corte_id,
  evaluacion_id,
  origen,
  estado,
  motivo,
  material_url,
  material_texto_extraido,
  fecha_asignacion,
  fecha_limite,
  fecha_completada,
  created_at,
  updated_at
`;

const SELECT_TUTORIA_BASE = `
  t.id,
  t.inscripcion_id,
  t.corte_id,
  t.evaluacion_id,
  t.origen,
  t.estado,
  t.motivo,
  t.material_url,
  t.fecha_asignacion,
  t.fecha_limite,
  t.fecha_completada,
  t.created_at,
  t.updated_at,
  i.materia_id,
  i.estudiante_id,
  m.profesor_id,
  m.codigo AS materia_codigo,
  m.nombre AS materia_nombre,
  u.cedula AS estudiante_cedula,
  u.nombre AS estudiante_nombre,
  cp.numero_corte,
  cp.nombre_corte
`;

const COLUMNAS_MENSAJE = 'id, tutoria_id, emisor, contenido, created_at';
const COLUMNAS_REPORTE = `
  id,
  tutoria_id,
  resumen_ejecutivo,
  puntos_debiles,
  nivel_comprension,
  requiere_alerta,
  recomendaciones,
  leido_por_profesor,
  created_at
`;

const tutoriasModel = {
  async listar(
    { profesor_id = null, estudiante_id = null, estado = null, materia_id = null } = {},
    client = db,
  ) {
    const condiciones = [];
    const params = [];

    if (profesor_id !== null && profesor_id !== undefined) {
      params.push(profesor_id);
      condiciones.push(`m.profesor_id = $${params.length}`);
    }
    if (estudiante_id !== null && estudiante_id !== undefined) {
      params.push(estudiante_id);
      condiciones.push(`i.estudiante_id = $${params.length}`);
    }
    if (estado !== null && estado !== undefined) {
      params.push(estado);
      condiciones.push(`t.estado = $${params.length}`);
    }
    if (materia_id !== null && materia_id !== undefined) {
      params.push(materia_id);
      condiciones.push(`i.materia_id = $${params.length}`);
    }

    const where = condiciones.length > 0 ? `WHERE ${condiciones.join(' AND ')}` : '';
    const { rows } = await client.query(
      `SELECT ${SELECT_TUTORIA_BASE}
       FROM tutorias t
       JOIN inscripciones i ON i.id = t.inscripcion_id
       JOIN materias m ON m.id = i.materia_id
       JOIN usuarios u ON u.id = i.estudiante_id
       LEFT JOIN cortes_programacion cp ON cp.id = t.corte_id
       ${where}
       ORDER BY t.created_at DESC, t.id DESC`,
      params,
    );
    return rows;
  },

  async buscarDetallePorId(id, client = db) {
    const { rows } = await client.query(
      `SELECT ${SELECT_TUTORIA_BASE},
              t.material_texto_extraido
       FROM tutorias t
       JOIN inscripciones i ON i.id = t.inscripcion_id
       JOIN materias m ON m.id = i.materia_id
       JOIN usuarios u ON u.id = i.estudiante_id
       LEFT JOIN cortes_programacion cp ON cp.id = t.corte_id
       WHERE t.id = $1
       LIMIT 1`,
      [id],
    );
    return rows[0] ?? null;
  },

  async buscarSugeridaActiva(inscripcionId, corteId, client = db) {
    const { rows } = await client.query(
      `SELECT ${COLUMNAS_TUTORIA}
       FROM tutorias
       WHERE inscripcion_id = $1
         AND corte_id IS NOT DISTINCT FROM $2
         AND origen = 'automatica_sugerida'
         AND estado IN ('sugerida', 'asignada', 'en_progreso')
       ORDER BY id ASC
       LIMIT 1`,
      [inscripcionId, corteId],
    );
    return rows[0] ?? null;
  },

  async listarVencibles(ahora, client = db) {
    const { rows } = await client.query(
      `SELECT t.id,
              t.inscripcion_id,
              t.corte_id,
              t.fecha_limite,
              t.estado,
              i.estudiante_id,
              i.materia_id,
              m.profesor_id,
              m.codigo AS materia_codigo,
              m.nombre AS materia_nombre
       FROM tutorias t
       JOIN inscripciones i ON i.id = t.inscripcion_id
       JOIN materias m ON m.id = i.materia_id
       WHERE t.estado IN ('asignada', 'en_progreso')
         AND t.fecha_limite IS NOT NULL
         AND t.fecha_limite < $1
       ORDER BY t.id ASC`,
      [ahora],
    );
    return rows;
  },

  async marcarVencida(id, client = db) {
    const { rows } = await client.query(
      `UPDATE tutorias
       SET estado = 'vencida', updated_at = now()
       WHERE id = $1
         AND estado IN ('asignada', 'en_progreso')
       RETURNING ${COLUMNAS_TUTORIA}`,
      [id],
    );
    return rows[0] ?? null;
  },

  async contarVencidasEstudianteMateria(estudianteId, materiaId, client = db) {
    const { rows } = await client.query(
      `SELECT COUNT(*)::int AS total
       FROM tutorias t
       JOIN inscripciones i ON i.id = t.inscripcion_id
       WHERE i.estudiante_id = $1
         AND i.materia_id = $2
         AND t.estado = 'vencida'`,
      [estudianteId, materiaId],
    );
    return rows[0]?.total ?? 0;
  },

  async buscarSolicitudActiva(inscripcionId, client = db) {
    const { rows } = await client.query(
      `SELECT ${COLUMNAS_TUTORIA}
       FROM tutorias
       WHERE inscripcion_id = $1
         AND origen = 'solicitud_estudiante'
         AND estado IN ('asignada', 'en_progreso')
       ORDER BY id ASC
       LIMIT 1`,
      [inscripcionId],
    );
    return rows[0] ?? null;
  },

  async crearTutoria(
    {
      inscripcion_id,
      corte_id = null,
      evaluacion_id = null,
      origen = 'automatica_sugerida',
      estado = 'sugerida',
      motivo = null,
      material_url = null,
      material_texto_extraido = null,
      fecha_asignacion = null,
      fecha_limite = null,
      fecha_completada = null,
    },
    client = db,
  ) {
    const { rows } = await client.query(
      `INSERT INTO tutorias (
         inscripcion_id, corte_id, evaluacion_id, origen, estado, motivo,
         material_url, material_texto_extraido,
         fecha_asignacion, fecha_limite, fecha_completada
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING ${COLUMNAS_TUTORIA}`,
      [
        inscripcion_id,
        corte_id,
        evaluacion_id,
        origen,
        estado,
        motivo,
        material_url,
        material_texto_extraido,
        fecha_asignacion,
        fecha_limite,
        fecha_completada,
      ],
    );
    return rows[0];
  },

  async aprobarTutoria(
    id,
    { fecha_asignacion, fecha_limite, material_url = null },
    client = db,
  ) {
    const { rows } = await client.query(
      `UPDATE tutorias
       SET estado = 'asignada',
           fecha_asignacion = $2,
           fecha_limite = $3,
           material_url = COALESCE($4, material_url),
           updated_at = now()
       WHERE id = $1
       RETURNING ${COLUMNAS_TUTORIA}`,
      [id, fecha_asignacion, fecha_limite, material_url],
    );
    return rows[0] ?? null;
  },

  async rechazarTutoria(id, client = db) {
    const { rows } = await client.query(
      `UPDATE tutorias
       SET estado = 'rechazada', updated_at = now()
       WHERE id = $1
       RETURNING ${COLUMNAS_TUTORIA}`,
      [id],
    );
    return rows[0] ?? null;
  },

  async actualizarMaterial(id, { material_url, material_texto_extraido = null }, client = db) {
    const { rows } = await client.query(
      `UPDATE tutorias
       SET material_url = $2,
           material_texto_extraido = $3,
           updated_at = now()
       WHERE id = $1
       RETURNING ${COLUMNAS_TUTORIA}`,
      [id, material_url, material_texto_extraido],
    );
    return rows[0] ?? null;
  },

  async agregarTemas(tutoriaId, temaIds, client = db) {
    for (const temaId of temaIds) {
      await client.query(
        `INSERT INTO tutoria_temas (tutoria_id, tema_id)
         VALUES ($1, $2)
         ON CONFLICT (tutoria_id, tema_id) DO NOTHING`,
        [tutoriaId, temaId],
      );
    }
  },

  async reemplazarTemas(tutoriaId, temaIds, client = db) {
    await client.query('DELETE FROM tutoria_temas WHERE tutoria_id = $1', [tutoriaId]);
    await this.agregarTemas(tutoriaId, temaIds, client);
  },

  async listarTemas(tutoriaId, client = db) {
    const { rows } = await client.query(
      `SELECT tc.id, tc.corte_id, tc.titulo, tc.descripcion, tc.orden
       FROM tutoria_temas tt
       JOIN temas_corte tc ON tc.id = tt.tema_id
       WHERE tt.tutoria_id = $1
       ORDER BY tc.orden ASC, tc.id ASC`,
      [tutoriaId],
    );
    return rows;
  },

  async listarMensajes(tutoriaId, client = db) {
    const { rows } = await client.query(
      `SELECT ${COLUMNAS_MENSAJE}
       FROM mensajes_tutoria
       WHERE tutoria_id = $1
       ORDER BY created_at ASC, id ASC`,
      [tutoriaId],
    );
    return rows;
  },

  async contarMensajes(tutoriaId, client = db) {
    const { rows } = await client.query(
      `SELECT COUNT(*)::int AS total
       FROM mensajes_tutoria
       WHERE tutoria_id = $1`,
      [tutoriaId],
    );
    return rows[0]?.total ?? 0;
  },

  async actualizarEstado(id, estado, client = db) {
    const { rows } = await client.query(
      `UPDATE tutorias
       SET estado = $2, updated_at = now()
       WHERE id = $1
       RETURNING ${COLUMNAS_TUTORIA}`,
      [id, estado],
    );
    return rows[0] ?? null;
  },

  async crearMensaje({ tutoria_id, emisor, contenido }, client = db) {
    const { rows } = await client.query(
      `INSERT INTO mensajes_tutoria (tutoria_id, emisor, contenido)
       VALUES ($1, $2, $3)
       RETURNING ${COLUMNAS_MENSAJE}`,
      [tutoria_id, emisor, contenido],
    );
    return rows[0];
  },

  async buscarReporte(tutoriaId, client = db) {
    const { rows } = await client.query(
      `SELECT ${COLUMNAS_REPORTE}
       FROM reportes_tutoria
       WHERE tutoria_id = $1
       LIMIT 1`,
      [tutoriaId],
    );
    return rows[0] ?? null;
  },

  async crearReporte(
    {
      tutoria_id,
      resumen_ejecutivo,
      puntos_debiles = [],
      nivel_comprension,
      requiere_alerta = false,
      recomendaciones = null,
    },
    client = db,
  ) {
    const { rows } = await client.query(
      `INSERT INTO reportes_tutoria (
         tutoria_id, resumen_ejecutivo, puntos_debiles,
         nivel_comprension, requiere_alerta, recomendaciones
       )
       VALUES ($1, $2, $3::jsonb, $4, $5, $6)
       RETURNING ${COLUMNAS_REPORTE}`,
      [
        tutoria_id,
        resumen_ejecutivo,
        JSON.stringify(puntos_debiles ?? []),
        nivel_comprension,
        requiere_alerta,
        recomendaciones,
      ],
    );
    return rows[0];
  },

  async marcarReporteLeido(tutoriaId, client = db) {
    const { rows } = await client.query(
      `UPDATE reportes_tutoria
       SET leido_por_profesor = true
       WHERE tutoria_id = $1
       RETURNING ${COLUMNAS_REPORTE}`,
      [tutoriaId],
    );
    return rows[0] ?? null;
  },

  async marcarCompletada(id, fecha_completada = new Date(), client = db) {
    const { rows } = await client.query(
      `UPDATE tutorias
       SET estado = 'completada',
           fecha_completada = $2,
           updated_at = now()
       WHERE id = $1
       RETURNING ${COLUMNAS_TUTORIA}`,
      [id, fecha_completada],
    );
    return rows[0] ?? null;
  },
};

export default tutoriasModel;
