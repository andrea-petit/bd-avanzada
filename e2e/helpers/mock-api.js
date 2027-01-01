/**
 * Backend en memoria para los E2E.
 *
 * Intercepta todas las peticiones a /api/** con page.route y responde con el
 * mismo contrato que el backend real ({ ok, data } / { ok: false, error }).
 * Así las pruebas no dependen de PostgreSQL, Supabase ni OpenRouter.
 */

export const PASSWORD_DEMO = 'Demo1234!';

export const CREDENCIALES = {
  admin: { identificador: 'admin@utp.edu.co', password: PASSWORD_DEMO },
  profesor: { identificador: 'prof@utp.edu.co', password: PASSWORD_DEMO },
  estudiante: { identificador: 'est@utp.edu.co', password: PASSWORD_DEMO },
};

export const TOKENS = {
  admin: 'token-e2e-admin',
  profesor: 'token-e2e-profesor',
  estudiante: 'token-e2e-estudiante',
};

const NOMBRES_CORTE = ['Fundamentos', 'Métodos', 'Aplicaciones', 'Integración'];

function redondear(valor) {
  return Math.round(Number(valor) * 100) / 100;
}

function crearProgramacion(materiaId) {
  return {
    cortes: [1, 2, 3, 4].map((numero) => {
      const base = materiaId * 100 + numero * 10;
      return {
        id: base + 1,
        numero_corte: numero,
        nombre_corte: NOMBRES_CORTE[numero - 1],
        ponderacion_corte: 25,
        temas: [
          { id: base + 2, titulo: `Tema ${numero}.1`, descripcion: 'Concepto base', orden: 1 },
          { id: base + 3, titulo: `Tema ${numero}.2`, descripcion: 'Aplicación', orden: 2 },
        ],
        evaluaciones: [
          {
            id: base + 4,
            titulo: `Parcial ${numero}`,
            ponderacion: 25,
            nota_maxima: 20,
            tema_ids: [base + 2, base + 3],
          },
        ],
      };
    }),
  };
}

function crearDb() {
  const ahora = Date.now();
  const iso = (dias, horas = 0) =>
    new Date(ahora + dias * 86_400_000 + horas * 3_600_000).toISOString();

  const admin = {
    id: 1,
    cedula: '1000000001',
    nombre: 'Carlos Ruiz',
    correo: 'admin@utp.edu.co',
    rol: 'admin',
    estado: 'activo',
  };
  const profesor = {
    id: 2,
    cedula: '1000000002',
    nombre: 'Laura Gómez',
    correo: 'prof@utp.edu.co',
    rol: 'profesor',
    estado: 'activo',
  };
  const estudiante = {
    id: 3,
    cedula: '2000000001',
    nombre: 'Ana Torres',
    correo: 'est@utp.edu.co',
    rol: 'estudiante',
    estado: 'activo',
  };
  const profesorPendiente = {
    id: 4,
    cedula: '1000000004',
    nombre: 'Jorge Salazar',
    correo: 'jorge@utp.edu.co',
    rol: 'profesor',
    estado: 'pendiente',
  };

  const materia10 = {
    id: 10,
    codigo: 'MAT101',
    nombre: 'Cálculo Diferencial',
    periodo: '2026-1',
    profesor_id: 2,
    escala_maxima: 20,
    nota_aprobatoria: 10,
    porcentaje_min_asistencia: 75,
    max_ausencias: 4,
  };
  const materia11 = {
    id: 11,
    codigo: 'MAT102',
    nombre: 'Álgebra Lineal',
    periodo: '2026-1',
    profesor_id: 2,
    escala_maxima: 20,
    nota_aprobatoria: 10,
    porcentaje_min_asistencia: 75,
    max_ausencias: 4,
  };

  const reporte = {
    id: 1,
    resumen_ejecutivo: 'Repasamos la regla de la cadena y los límites laterales.',
    puntos_debiles: [
      {
        tema: 'Regla de la cadena',
        detalle: 'Confunde la derivada interna con la externa.',
      },
    ],
    nivel_comprension: 'medio',
    recomendaciones: 'Practica cinco ejercicios y explica cada paso en voz alta.',
    requiere_alerta: false,
    leido_por_profesor: false,
    created_at: iso(-1),
  };

  const tutoriaBase = {
    origen: 'automatica_sugerida',
    motivo: null,
    mensajes: [],
    material_url: null,
    reporte: null,
  };

  const tutorias = [
    {
      ...tutoriaBase,
      id: 1,
      estado: 'sugerida',
      estudiante_nombre: 'Ana Torres',
      materia_id: 10,
      materia_nombre: 'Cálculo Diferencial',
      materia_codigo: 'MAT101',
      numero_corte: 1,
      nombre_corte: 'Fundamentos',
      motivo: 'Me cuesta entender los límites.',
      origen: 'automatica_sugerida',
      created_at: iso(-1, -2),
      fecha_limite: iso(6),
      temas: [
        { id: 1012, titulo: 'Tema 1.1' },
        { id: 1013, titulo: 'Tema 1.2' },
      ],
    },
    {
      ...tutoriaBase,
      id: 2,
      estado: 'asignada',
      estudiante_nombre: 'Ana Torres',
      materia_id: 10,
      materia_nombre: 'Cálculo Diferencial',
      materia_codigo: 'MAT101',
      numero_corte: 1,
      nombre_corte: 'Fundamentos',
      origen: 'manual_docente',
      created_at: iso(-1, -1),
      fecha_limite: iso(5),
      temas: [{ id: 1012, titulo: 'Tema 1.1' }],
    },
    {
      ...tutoriaBase,
      id: 3,
      estado: 'en_progreso',
      estudiante_nombre: 'Ana Torres',
      materia_id: 10,
      materia_nombre: 'Cálculo Diferencial',
      materia_codigo: 'MAT101',
      numero_corte: 1,
      nombre_corte: 'Fundamentos',
      origen: 'solicitud_estudiante',
      created_at: iso(-2),
      fecha_limite: iso(4),
      temas: [
        { id: 1012, titulo: 'Tema 1.1' },
        { id: 1013, titulo: 'Tema 1.2' },
      ],
      mensajes: [
        {
          id: 1,
          emisor: 'estudiante',
          contenido: 'No entiendo la derivada de una función compuesta.',
          created_at: iso(-1, 0),
        },
        {
          id: 2,
          emisor: 'ia',
          contenido: 'Empecemos por la regla de la cadena. ¿Qué parte te confunde?',
          created_at: iso(-1, 0.01),
        },
      ],
    },
    {
      ...tutoriaBase,
      id: 4,
      estado: 'completada',
      estudiante_nombre: 'Ana Torres',
      materia_id: 11,
      materia_nombre: 'Álgebra Lineal',
      materia_codigo: 'MAT102',
      numero_corte: 1,
      nombre_corte: 'Fundamentos',
      origen: 'automatica_sugerida',
      created_at: iso(-5),
      fecha_limite: iso(-1),
      temas: [{ id: 1112, titulo: 'Tema 1.1' }],
      mensajes: [
        {
          id: 3,
          emisor: 'estudiante',
          contenido: '¿Cómo resuelvo un sistema por eliminación?',
          created_at: iso(-4),
        },
        {
          id: 4,
          emisor: 'ia',
          contenido: 'Primero escalona la matriz aumentada. ¿Quieres que lo veamos con un ejemplo?',
          created_at: iso(-4, 0.01),
        },
      ],
      reporte: { ...reporte, leido_por_profesor: true },
    },
    {
      ...tutoriaBase,
      id: 5,
      estado: 'vencida',
      estudiante_nombre: 'Ana Torres',
      materia_id: 10,
      materia_nombre: 'Cálculo Diferencial',
      materia_codigo: 'MAT101',
      numero_corte: 2,
      nombre_corte: 'Métodos',
      origen: 'automatica_sugerida',
      created_at: iso(-10),
      fecha_limite: iso(-2),
      temas: [{ id: 1022, titulo: 'Tema 2.1' }],
      mensajes: [
        {
          id: 5,
          emisor: 'estudiante',
          contenido: 'Tengo dudas con la regla del producto.',
          created_at: iso(-9),
        },
      ],
    },
    {
      ...tutoriaBase,
      id: 6,
      estado: 'rechazada',
      estudiante_nombre: 'Ana Torres',
      materia_id: 11,
      materia_nombre: 'Álgebra Lineal',
      materia_codigo: 'MAT102',
      numero_corte: 2,
      nombre_corte: 'Métodos',
      origen: 'automatica_sugerida',
      created_at: iso(-7),
      fecha_limite: iso(-1),
      temas: [{ id: 1122, titulo: 'Tema 2.1' }],
    },
  ];

  const alertas = [
    {
      id: 1,
      severidad: 'alta',
      tipo: 'bajo_rendimiento',
      mensaje: 'Ana Torres tiene bajo rendimiento en Cálculo Diferencial.',
      created_at: iso(-1),
      leida: false,
      leida_en: null,
      tutoria_id: 1,
    },
    {
      id: 2,
      severidad: 'media',
      tipo: 'inasistencia',
      mensaje: 'Ana Torres acumula ausencias en Cálculo Diferencial.',
      created_at: iso(-2),
      leida: false,
      leida_en: null,
      tutoria_id: null,
    },
    {
      id: 3,
      severidad: 'baja',
      tipo: 'tutoria_vencida',
      mensaje: 'La tutoría de Cálculo Diferencial venció sin completarse.',
      created_at: iso(-3),
      leida: true,
      leida_en: iso(-2),
      tutoria_id: 5,
    },
  ];

  return {
    usuarios: [admin, profesor, profesorPendiente, estudiante],
    materias: [materia10, materia11],
    programaciones: {
      10: crearProgramacion(10),
      11: crearProgramacion(11),
    },
    nominas: {
      10: [
        {
          inscripcion_id: 501,
          estudiante_id: 3,
          cedula: '2000000001',
          nombre: 'Ana Torres',
          correo: 'est@utp.edu.co',
          estado: 'activo',
          promedio: 8.5,
          porcentaje_asistencia: 60,
        },
        {
          inscripcion_id: 502,
          estudiante_id: 6,
          cedula: '2000000002',
          nombre: 'Luis Pérez',
          correo: 'nuevo@utp.edu.co',
          estado: 'pendiente',
          promedio: null,
          porcentaje_asistencia: null,
        },
      ],
      11: [
        {
          inscripcion_id: 503,
          estudiante_id: 3,
          cedula: '2000000001',
          nombre: 'Ana Torres',
          correo: 'est@utp.edu.co',
          estado: 'activo',
          promedio: 16,
          porcentaje_asistencia: 100,
        },
      ],
    },
    calificaciones: {
      '10:1011:501:1014': 8.5,
      '11:1111:503:1114': 16,
    },
    asistencias: {},
    tutorias,
    alertas,
    nomina: {
      '2000000002': { correo: 'nuevo@utp.edu.co', nombre: 'Luis Pérez', estado: 'pendiente' },
      '2000000003': { correo: 'activo@utp.edu.co', nombre: 'María Activa', estado: 'activo' },
    },
    siguienteId: {
      usuario: 300,
      materia: 300,
      tutoria: 100,
      alerta: 100,
      inscripcion: 600,
      mensaje: 1000,
    },
    opciones: {
      riesgoNotas: { tutoriasCreadas: 1, alertasCreadas: 1 },
      riesgoAsistencia: { tutoriasCreadas: 0, alertasCreadas: 0 },
      riesgoEvaluacion: { tutoriasCreadas: 1, alertasCreadas: 2 },
      errorSolicitud: null,
      fallos: {},
    },
  };
}

function usuarioDeToken(db, token) {
  const rol = Object.keys(TOKENS).find((clave) => TOKENS[clave] === token);
  if (!rol) return null;
  return db.usuarios.find((usuario) => usuario.rol === rol && usuario.estado === 'activo') ?? null;
}

function evaluacionesDeCorte(db, materiaId, corte, inscripcionId) {
  return corte.evaluaciones.map((evaluacion) => ({
    evaluacion_id: evaluacion.id,
    titulo: evaluacion.titulo,
    ponderacion: evaluacion.ponderacion,
    nota_maxima: evaluacion.nota_maxima,
    calificacion_obtenida:
      db.calificaciones[`${materiaId}:${corte.id}:${inscripcionId}:${evaluacion.id}`] ?? null,
  }));
}

function resumenCorte(evaluaciones) {
  const calificadas = evaluaciones.filter((item) => item.calificacion_obtenida != null);
  if (calificadas.length === 0) {
    return { nota: null, completa: false, calificadas: 0 };
  }
  const peso = calificadas.reduce((total, item) => total + Number(item.ponderacion ?? 0), 0);
  const nota =
    peso > 0
      ? calificadas.reduce(
          (total, item) => total + Number(item.calificacion_obtenida) * Number(item.ponderacion),
          0,
        ) / peso
      : 0;
  return {
    nota: redondear(nota),
    completa: calificadas.length === evaluaciones.length && evaluaciones.length > 0,
    calificadas: calificadas.length,
  };
}

function matrizNotas(db, materiaId, corteId) {
  const materia = db.materias.find((item) => item.id === materiaId);
  const programacion = db.programaciones[materiaId];
  const corte = programacion?.cortes.find((item) => item.id === corteId);
  if (!materia || !corte) return null;
  const nomina = db.nominas[materiaId] ?? [];
  return {
    materia,
    corte: {
      id: corte.id,
      numero_corte: corte.numero_corte,
      nombre_corte: corte.nombre_corte,
      ponderacion_corte: corte.ponderacion_corte,
    },
    evaluaciones: corte.evaluaciones.map((evaluacion) => ({
      id: evaluacion.id,
      titulo: evaluacion.titulo,
      ponderacion: evaluacion.ponderacion,
      nota_maxima: evaluacion.nota_maxima,
    })),
    estudiantes: nomina.map((estudiante) => {
      const evaluaciones = evaluacionesDeCorte(db, materiaId, corte, estudiante.inscripcion_id);
      const resumen = resumenCorte(evaluaciones);
      return {
        inscripcion_id: estudiante.inscripcion_id,
        estudiante_id: estudiante.estudiante_id,
        cedula: estudiante.cedula,
        nombre: estudiante.nombre,
        estado: estudiante.estado,
        evaluaciones,
        nota_corte: resumen.nota,
        completa: resumen.completa,
        evaluaciones_calificadas: resumen.calificadas,
      };
    }),
  };
}

function notasEstudiante(db, materiaId) {
  const materia = db.materias.find((item) => item.id === materiaId);
  if (!materia) return null;
  const programacion = db.programaciones[materiaId];
  const nomina = db.nominas[materiaId] ?? [];
  const inscripcion = nomina.find((item) => item.cedula === '2000000001');
  if (!inscripcion) return null;
  const cortes = programacion.cortes.map((corte) => {
    const evaluaciones = evaluacionesDeCorte(db, materiaId, corte, inscripcion.inscripcion_id);
    const resumen = resumenCorte(evaluaciones);
    return {
      id: corte.id,
      numero_corte: corte.numero_corte,
      nombre_corte: corte.nombre_corte,
      ponderacion_corte: corte.ponderacion_corte,
      completa: resumen.completa,
      nota_corte: resumen.nota,
      evaluaciones: evaluaciones.map((item) => ({
        id: item.evaluacion_id,
        titulo: item.titulo,
        ponderacion: item.ponderacion,
        nota_maxima: item.nota_maxima,
        calificacion_obtenida: item.calificacion_obtenida,
      })),
    };
  });
  const conNota = cortes.filter((corte) => corte.nota_corte != null);
  const peso = conNota.reduce((total, corte) => total + Number(corte.ponderacion_corte), 0);
  const notaFinal =
    peso > 0
      ? redondear(
          conNota.reduce(
            (total, corte) => total + Number(corte.nota_corte) * Number(corte.ponderacion_corte),
            0,
          ) / peso,
        )
      : null;
  return { materia, cortes, nota_final: notaFinal };
}

function temasDeTutoria(programacion, temaIds) {
  const temas = (programacion?.cortes ?? []).flatMap((corte) => corte.temas ?? []);
  return temas
    .filter((tema) => temaIds.includes(tema.id))
    .map((tema) => ({ id: tema.id, titulo: tema.titulo }));
}

function datosMateria(materia) {
  return {
    materia_id: materia.id,
    materia_nombre: materia.nombre,
    materia_codigo: materia.codigo,
  };
}

/**
 * Instala el mock de /api/** en la página. Devuelve la base de datos en memoria
 * para que cada prueba pueda inspeccionarla o modificarla antes de navegar.
 */
export async function instalarApiMock(page, db = crearDb(), opciones = {}) {
  const retraso = opciones.retraso ?? 0;

  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/api/, '');
    const metodo = request.method();
    const query = url.searchParams;

    let body = null;
    const raw = request.postData();
    if (raw) {
      try {
        body = JSON.parse(raw);
      } catch {
        body = null;
      }
    }

    const responder = (status, payload) =>
      route.fulfill({
        status,
        contentType: 'application/json',
        body: JSON.stringify(payload),
      });
    const ok = (data, status = 200) => responder(status, { ok: true, data });
    const fail = (status, code, message = code, details) =>
      responder(status, {
        ok: false,
        error: { code, message, ...(details ? { details } : {}) },
      });

    if (retraso > 0) await new Promise((resolve) => setTimeout(resolve, retraso));

    const fallo = db.opciones.fallos?.[`${metodo} ${path}`];
    if (fallo) {
      return fail(fallo.status ?? 500, fallo.code ?? 'ERROR_INTERNO', fallo.message);
    }

    const token = (request.headers().authorization ?? '').replace(/^Bearer\s+/i, '');
    const usuarioActual = usuarioDeToken(db, token);

    // --- Autenticación ---
    if (path === '/auth/login' && metodo === 'POST') {
      const identificador = String(body?.identificador ?? '').trim().toLowerCase();
      const usuario = db.usuarios.find(
        (item) =>
          item.cedula === identificador || String(item.correo ?? '').toLowerCase() === identificador,
      );
      if (!usuario || body?.password !== PASSWORD_DEMO) {
        return fail(401, 'CREDENCIALES_INVALIDAS');
      }
      if (usuario.estado !== 'activo') return fail(403, 'CUENTA_INACTIVA');
      return ok({ token: TOKENS[usuario.rol] ?? `token-${usuario.id}`, usuario });
    }

    if (path === '/auth/me' && metodo === 'GET') {
      if (!usuarioActual) return fail(401, 'NO_AUTENTICADO');
      return ok(usuarioActual);
    }

    if (path === '/auth/activar' && metodo === 'POST') {
      const cedula = String(body?.cedula ?? '').trim();
      const correo = String(body?.correo ?? '').trim().toLowerCase();
      const registro = db.nomina[cedula];
      if (!registro) return fail(404, 'NO_EN_NOMINA');
      if (registro.estado === 'activo') return fail(409, 'CUENTA_ACTIVA');
      if (String(registro.correo).toLowerCase() !== correo) {
        return fail(400, 'CORREO_NO_COINCIDE');
      }
      registro.estado = 'activo';
      const existente = db.usuarios.find((item) => item.cedula === cedula);
      if (existente) {
        existente.estado = 'activo';
        existente.correo = correo;
      } else {
        db.usuarios.push({
          id: db.siguienteId.usuario++,
          cedula,
          nombre: registro.nombre ?? 'Nuevo Usuario',
          correo,
          rol: 'estudiante',
          estado: 'activo',
        });
      }
      return ok({ mensaje: 'Cuenta activada.' });
    }

    // --- Usuarios ---
    if (path === '/usuarios' && metodo === 'GET') {
      let lista = [...db.usuarios];
      const rol = query.get('rol');
      const estado = query.get('estado');
      if (rol) lista = lista.filter((item) => item.rol === rol);
      if (estado) lista = lista.filter((item) => item.estado === estado);
      return ok(lista);
    }

    if (path === '/usuarios' && metodo === 'POST') {
      const cedula = String(body?.cedula ?? '').trim();
      const correo = String(body?.correo ?? '').trim().toLowerCase();
      if (db.usuarios.some((item) => item.cedula === cedula)) {
        return fail(409, 'CEDULA_DUPLICADA');
      }
      if (db.usuarios.some((item) => String(item.correo ?? '').toLowerCase() === correo)) {
        return fail(409, 'CORREO_EN_USO');
      }
      const creado = {
        id: db.siguienteId.usuario++,
        cedula,
        nombre: String(body?.nombre ?? '').trim(),
        correo,
        rol: body?.rol ?? 'profesor',
        estado: body?.estado ?? 'activo',
      };
      db.usuarios.push(creado);
      return ok(creado, 201);
    }

    const matchUsuario = /^\/usuarios\/(\d+)$/.exec(path);
    if (matchUsuario && metodo === 'PATCH') {
      const id = Number(matchUsuario[1]);
      const usuario = db.usuarios.find((item) => item.id === id);
      if (!usuario) return fail(404, 'USUARIO_NO_ENCONTRADO');
      const cedula = body?.cedula != null ? String(body.cedula).trim() : usuario.cedula;
      const correo =
        body?.correo != null ? String(body.correo).trim().toLowerCase() : usuario.correo;
      if (db.usuarios.some((item) => item.id !== id && item.cedula === cedula)) {
        return fail(409, 'CEDULA_DUPLICADA');
      }
      if (
        db.usuarios.some(
          (item) => item.id !== id && String(item.correo ?? '').toLowerCase() === correo,
        )
      ) {
        return fail(409, 'CORREO_EN_USO');
      }
      Object.assign(usuario, body, { cedula, correo });
      return ok(usuario);
    }

    if (matchUsuario && metodo === 'DELETE') {
      const id = Number(matchUsuario[1]);
      const usuario = db.usuarios.find((item) => item.id === id);
      if (!usuario) return fail(404, 'USUARIO_NO_ENCONTRADO');
      usuario.estado = 'inactivo';
      return ok(usuario);
    }

    // --- Materias ---
    if (path === '/materias' && metodo === 'GET') {
      return ok(db.materias);
    }

    if (path === '/materias' && metodo === 'POST') {
      const codigo = String(body?.codigo ?? '').trim();
      if (db.materias.some((item) => item.codigo === codigo)) {
        return fail(409, 'CODIGO_DUPLICADO');
      }
      const creada = {
        id: db.siguienteId.materia++,
        codigo,
        nombre: String(body?.nombre ?? '').trim(),
        periodo: String(body?.periodo ?? '').trim(),
        profesor_id: Number(body?.profesor_id),
        escala_maxima: Number(body?.escala_maxima ?? 20),
        nota_aprobatoria: Number(body?.nota_aprobatoria ?? 10),
        porcentaje_min_asistencia: Number(body?.porcentaje_min_asistencia ?? 75),
        max_ausencias: Number(body?.max_ausencias ?? 4),
      };
      db.materias.push(creada);
      db.nominas[creada.id] = [];
      db.programaciones[creada.id] = { cortes: [] };
      return ok(creada, 201);
    }

    const matchMateria = /^\/materias\/(\d+)$/.exec(path);
    if (matchMateria) {
      const id = Number(matchMateria[1]);
      const materia = db.materias.find((item) => item.id === id);
      if (!materia) return fail(404, 'MATERIA_NO_ENCONTRADA');
      if (metodo === 'GET') return ok(materia);
      if (metodo === 'PATCH') {
        Object.assign(materia, body);
        return ok(materia);
      }
      if (metodo === 'DELETE') {
        db.materias = db.materias.filter((item) => item.id !== id);
        delete db.nominas[id];
        delete db.programaciones[id];
        return ok({ eliminada: true });
      }
    }

    const matchEstudiantes = /^\/materias\/(\d+)\/estudiantes$/.exec(path);
    if (matchEstudiantes && metodo === 'GET') {
      const id = Number(matchEstudiantes[1]);
      if (!db.materias.some((item) => item.id === id)) {
        return fail(404, 'MATERIA_NO_ENCONTRADA');
      }
      return ok(db.nominas[id] ?? []);
    }

    const matchImportarInscripciones = /^\/materias\/(\d+)\/importar\/inscripciones$/.exec(path);
    if (matchImportarInscripciones && metodo === 'POST') {
      const id = Number(matchImportarInscripciones[1]);
      const materia = db.materias.find((item) => item.id === id);
      if (!materia) return fail(404, 'MATERIA_NO_ENCONTRADA');
      const nomina = db.nominas[id] ?? (db.nominas[id] = []);
      if (!nomina.some((item) => item.cedula === 'V-30999888')) {
        nomina.push({
          inscripcion_id: db.siguienteId.inscripcion++,
          estudiante_id: db.siguienteId.usuario++,
          cedula: 'V-30999888',
          nombre: 'Estudiante PDF',
          correo: null,
          estado: 'pendiente',
          promedio: null,
          porcentaje_asistencia: null,
        });
      }
      return ok({
        creados: 1,
        inscritos: 2,
        omitidos: 1,
        errores: [],
        advertencias: [],
        metadata: { materia: materia.nombre },
      });
    }

    const matchInscripcion = /^\/materias\/(\d+)\/inscripciones$/.exec(path);
    if (matchInscripcion && metodo === 'POST') {
      const id = Number(matchInscripcion[1]);
      const materia = db.materias.find((item) => item.id === id);
      if (!materia) return fail(404, 'MATERIA_NO_ENCONTRADA');
      const cedula = String(body?.cedula ?? '').trim();
      const nomina = db.nominas[id] ?? (db.nominas[id] = []);
      if (nomina.some((item) => item.cedula === cedula)) {
        return fail(409, 'ESTUDIANTE_YA_INSCRITO');
      }
      const existente = db.usuarios.find((item) => item.cedula === cedula);
      const inscrito = {
        inscripcion_id: db.siguienteId.inscripcion++,
        estudiante_id: existente?.id ?? db.siguienteId.usuario++,
        cedula,
        nombre: String(body?.nombre ?? '').trim(),
        correo: existente?.correo ?? null,
        estado: existente?.estado === 'activo' ? 'activo' : 'pendiente',
        promedio: null,
        porcentaje_asistencia: null,
      };
      nomina.push(inscrito);
      return ok(inscrito, 201);
    }

    const matchRiesgo = /^\/materias\/(\d+)\/evaluar-riesgo$/.exec(path);
    if (matchRiesgo && metodo === 'POST') {
      return ok(db.opciones.riesgoEvaluacion);
    }

    const matchProgramacion = /^\/materias\/(\d+)\/programacion$/.exec(path);
    if (matchProgramacion) {
      const id = Number(matchProgramacion[1]);
      if (!db.materias.some((item) => item.id === id)) {
        return fail(404, 'MATERIA_NO_ENCONTRADA');
      }
      if (metodo === 'GET') {
        return ok(db.programaciones[id] ?? { cortes: [] });
      }
      if (metodo === 'PUT') {
        db.programaciones[id] = { cortes: body?.cortes ?? [] };
        return ok(db.programaciones[id]);
      }
    }

    const matchPlantilla = /^\/materias\/(\d+)\/(plantillas\/programacion|plantilla-asistencia)$/.exec(
      path,
    );
    if (matchPlantilla && metodo === 'GET') {
      return route.fulfill({
        status: 200,
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        headers: { 'content-disposition': 'attachment; filename="plantilla.xlsx"' },
        body: 'xlsx',
      });
    }

    const matchImportarProg = /^\/materias\/(\d+)\/importar\/programacion$/.exec(path);
    if (matchImportarProg && metodo === 'POST') {
      return ok(db.programaciones[Number(matchImportarProg[1])] ?? { cortes: [] });
    }

    const matchNotas = /^\/materias\/(\d+)\/cortes\/(\d+)\/notas$/.exec(path);
    if (matchNotas) {
      const materiaId = Number(matchNotas[1]);
      const corteId = Number(matchNotas[2]);
      if (metodo === 'GET') {
        const matriz = matrizNotas(db, materiaId, corteId);
        if (!matriz) return fail(404, 'CORTE_NO_ENCONTRADO');
        return ok(matriz);
      }
      if (metodo === 'PUT') {
        const items = Array.isArray(body?.items) ? body.items : [];
        let eliminadas = 0;
        for (const item of items) {
          const clave = `${materiaId}:${corteId}:${item.inscripcion_id}:${item.evaluacion_id}`;
          if (item.calificacion_obtenida == null) {
            delete db.calificaciones[clave];
            eliminadas += 1;
          } else {
            db.calificaciones[clave] = Number(item.calificacion_obtenida);
          }
        }
        return ok({
          actualizadas: items.length,
          eliminadas,
          notas: items,
          riesgo: db.opciones.riesgoNotas,
        });
      }
    }

    const matchPdfNotas = /^\/materias\/(\d+)\/cortes\/(\d+)\/notas\.pdf$/.exec(path);
    if (matchPdfNotas && metodo === 'GET') {
      return route.fulfill({
        status: 200,
        contentType: 'application/pdf',
        headers: { 'content-disposition': 'attachment; filename="notas-MAT101-corte-1.pdf"' },
        body: '%PDF-1.4\n%notas de prueba\n%%EOF\n',
      });
    }

    const matchPlantillaNotas = /^\/materias\/(\d+)\/cortes\/(\d+)\/plantilla-notas$/.exec(path);
    if (matchPlantillaNotas && metodo === 'GET') {
      return route.fulfill({
        status: 200,
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        headers: { 'content-disposition': 'attachment; filename="notas.xlsx"' },
        body: 'xlsx',
      });
    }

    const matchImportarNotasActa = /^\/materias\/(\d+)\/importar\/notas-acta$/.exec(path);
    if (matchImportarNotasActa && metodo === 'POST') {
      const materiaId = Number(matchImportarNotasActa[1]);
      const materia = db.materias.find((item) => item.id === materiaId);
      if (!materia) return fail(404, 'MATERIA_NO_ENCONTRADA');
      const programacion = db.programaciones[materiaId];
      const nomina = db.nominas[materiaId] ?? [];
      const estudiante = nomina[0];
      if (estudiante && programacion) {
        for (const corte of programacion.cortes) {
          const evaluacion = corte.evaluaciones?.[0];
          if (evaluacion) {
            db.calificaciones[`${materiaId}:${corte.id}:${estudiante.inscripcion_id}:${evaluacion.id}`] = 17;
          }
        }
      }
      return ok({
        notasImportadas: 4,
        estudiantesNuevos: 0,
        inscripcionesCreadas: 0,
        porCorte: (programacion?.cortes ?? []).map((corte) => ({
          numero_corte: corte.numero_corte,
          actividades: (corte.evaluaciones ?? []).map((evaluacion) => ({
            titulo: evaluacion.titulo,
            ponderacion: evaluacion.ponderacion,
          })),
          notasImportadas: 1,
        })),
        riesgo: db.opciones.riesgoNotas,
        errores: [],
        advertencias: [],
      });
    }

    const matchImportarNotas = /^\/materias\/(\d+)\/cortes\/(\d+)\/importar\/notas$/.exec(path);
    if (matchImportarNotas && metodo === 'POST') {
      return ok({
        estudiantesProcesados: 2,
        preCargados: 2,
        notasActualizadas: 2,
        riesgo: db.opciones.riesgoNotas,
      });
    }

    const matchAsistencias = /^\/materias\/(\d+)\/asistencias$/.exec(path);
    if (matchAsistencias) {
      const materiaId = Number(matchAsistencias[1]);
      if (metodo === 'GET') {
        const fecha = query.get('fecha') ?? '';
        return ok(db.asistencias[`${materiaId}|${fecha}`] ?? []);
      }
      if (metodo === 'PUT') {
        const items = Array.isArray(body?.items) ? body.items : [];
        const porFecha = new Map();
        for (const item of items) {
          if (!porFecha.has(item.fecha)) porFecha.set(item.fecha, []);
          porFecha.get(item.fecha).push(item);
        }
        for (const [fecha, lista] of porFecha.entries()) {
          db.asistencias[`${materiaId}|${fecha}`] = lista;
        }
        return ok({
          actualizadas: items.length,
          riesgo: db.opciones.riesgoAsistencia,
        });
      }
    }

    const matchImportarAsistencia = /^\/materias\/(\d+)\/importar\/asistencia$/.exec(path);
    if (matchImportarAsistencia && metodo === 'POST') {
      return ok({
        filasProcesadas: 2,
        preCargados: 2,
        asistenciasActualizadas: 2,
        riesgo: db.opciones.riesgoAsistencia,
      });
    }

    // --- Notas del estudiante ---
    const matchEstudianteNotas = /^\/estudiante\/materias\/(\d+)\/notas$/.exec(path);
    if (matchEstudianteNotas && metodo === 'GET') {
      const datos = notasEstudiante(db, Number(matchEstudianteNotas[1]));
      if (!datos) return fail(404, 'MATERIA_NO_ENCONTRADA');
      return ok(datos);
    }

    // --- Tutorías ---
    if (path === '/tutorias' && metodo === 'GET') {
      let lista = [...db.tutorias];
      const estado = query.get('estado');
      const materiaId = query.get('materia_id');
      if (estado) lista = lista.filter((item) => item.estado === estado);
      if (materiaId) lista = lista.filter((item) => String(item.materia_id) === materiaId);
      // El estudiante solo ve tutorías que ya le fueron asignadas o cerradas.
      if (usuarioActual?.rol === 'estudiante') {
        lista = lista.filter((item) => item.estado !== 'sugerida');
      }
      return ok(lista);
    }

    if (path === '/tutorias/solicitud' && metodo === 'POST') {
      if (db.opciones.errorSolicitud) {
        const error = db.opciones.errorSolicitud;
        return fail(error.status ?? 409, error.code ?? 'SOLICITUD_ACTIVA', error.message);
      }
      const materia = db.materias.find((item) => item.id === Number(body?.materia_id));
      if (!materia) return fail(404, 'MATERIA_NO_ENCONTRADA');
      const temaIds = Array.isArray(body?.tema_ids) ? body.tema_ids.map(Number) : [];
      const programacion = db.programaciones[materia.id];
      const temas = temasDeTutoria(programacion, temaIds);
      const corte = (programacion?.cortes ?? []).find((item) =>
        (item.temas ?? []).some((tema) => temaIds.includes(tema.id)),
      );
      const nueva = {
        id: db.siguienteId.tutoria++,
        estado: 'asignada',
        estudiante_nombre: 'Ana Torres',
        ...datosMateria(materia),
        numero_corte: corte?.numero_corte ?? null,
        nombre_corte: corte?.nombre_corte ?? null,
        motivo: body?.motivo ?? null,
        origen: 'solicitud_estudiante',
        created_at: new Date().toISOString(),
        fecha_limite: new Date(Date.now() + 7 * 86_400_000).toISOString(),
        temas,
        mensajes: [],
        material_url: null,
        reporte: null,
      };
      db.tutorias.push(nueva);
      return ok(nueva, 201);
    }

    if (path === '/tutorias' && metodo === 'POST') {
      const inscripcionId = Number(body?.inscripcion_id);
      let materia = null;
      let inscripcion = null;
      for (const [materiaId, nomina] of Object.entries(db.nominas)) {
        const encontrada = nomina.find((item) => item.inscripcion_id === inscripcionId);
        if (encontrada) {
          inscripcion = encontrada;
          materia = db.materias.find((item) => item.id === Number(materiaId));
          break;
        }
      }
      if (!inscripcion || !materia) return fail(404, 'ESTUDIANTE_NO_ENCONTRADO');
      const programacion = db.programaciones[materia.id];
      const corte = (programacion?.cortes ?? []).find(
        (item) => item.id === Number(body?.corte_id),
      );
      const temaIds = Array.isArray(body?.tema_ids) ? body.tema_ids.map(Number) : [];
      const nueva = {
        id: db.siguienteId.tutoria++,
        estado: 'asignada',
        estudiante_nombre: inscripcion.nombre,
        ...datosMateria(materia),
        numero_corte: corte?.numero_corte ?? null,
        nombre_corte: corte?.nombre_corte ?? null,
        motivo: body?.motivo ?? null,
        origen: 'manual_docente',
        created_at: new Date().toISOString(),
        fecha_limite: new Date(Date.now() + 7 * 86_400_000).toISOString(),
        temas: temasDeTutoria(programacion, temaIds),
        mensajes: [],
        material_url: null,
        reporte: null,
      };
      db.tutorias.push(nueva);
      return ok(nueva, 201);
    }

    const matchTutoria = /^\/tutorias\/(\d+)(?:\/(aprobar|rechazar|mensajes|cerrar|reporte|material))?$/.exec(
      path,
    );
    const matchReporteLeido = /^\/tutorias\/(\d+)\/reporte\/leido$/.exec(path);
    if (matchReporteLeido && metodo === 'PATCH') {
      const tutoria = db.tutorias.find((item) => item.id === Number(matchReporteLeido[1]));
      if (!tutoria) return fail(404, 'TUTORIA_NO_ENCONTRADA');
      if (tutoria.reporte) tutoria.reporte.leido_por_profesor = true;
      return ok(tutoria.reporte ?? { leido_por_profesor: true });
    }

    if (matchTutoria) {
      const id = Number(matchTutoria[1]);
      const accion = matchTutoria[2];
      const tutoria = db.tutorias.find((item) => item.id === id);
      if (!tutoria) return fail(404, 'TUTORIA_NO_ENCONTRADA');

      if (!accion && metodo === 'GET') return ok(tutoria);

      if (accion === 'aprobar' && metodo === 'PATCH') {
        tutoria.estado = 'asignada';
        tutoria.fecha_limite = new Date(Date.now() + 7 * 86_400_000).toISOString();
        if (Array.isArray(body?.tema_ids)) {
          tutoria.temas = temasDeTutoria(db.programaciones[tutoria.materia_id], body.tema_ids.map(Number));
        }
        return ok(tutoria);
      }

      if (accion === 'rechazar' && metodo === 'PATCH') {
        tutoria.estado = 'rechazada';
        return ok(tutoria);
      }

      if (accion === 'mensajes' && metodo === 'POST') {
        const contenido = String(body?.contenido ?? '').trim();
        const ahora = new Date().toISOString();
        const mensajeEstudiante = {
          id: db.siguienteId.mensaje++,
          emisor: 'estudiante',
          contenido,
          created_at: ahora,
        };
        const mensajeIa = {
          id: db.siguienteId.mensaje++,
          emisor: 'ia',
          contenido: `He revisado tu mensaje sobre "${contenido.slice(0, 40)}". Vamos paso a paso: ¿qué parte te resulta más difícil?`,
          created_at: ahora,
        };
        tutoria.mensajes = [...(tutoria.mensajes ?? []), mensajeEstudiante, mensajeIa];
        tutoria.estado = 'en_progreso';
        return ok({ estado: 'en_progreso', mensaje_estudiante: mensajeEstudiante, mensaje_ia: mensajeIa });
      }

      if (accion === 'cerrar' && metodo === 'POST') {
        tutoria.estado = 'completada';
        if (!tutoria.reporte) {
          tutoria.reporte = {
            id: db.siguienteId.tutoria++,
            resumen_ejecutivo: 'La estudiante comprendió la regla de la cadena con ejemplos guiados.',
            puntos_debiles: [
              { tema: 'Derivada interna', detalle: 'Falta practicar la identificación de la función interna.' },
            ],
            nivel_comprension: 'medio',
            recomendaciones: 'Resolver ejercicios con funciones compuestas y justificar cada paso.',
            requiere_alerta: false,
            leido_por_profesor: false,
            created_at: new Date().toISOString(),
          };
        }
        return ok({ tutoria, reporte: tutoria.reporte });
      }

      if (accion === 'reporte' && metodo === 'GET') {
        if (!tutoria.reporte) return fail(404, 'REPORTE_NO_ENCONTRADO');
        return ok(tutoria.reporte);
      }

      if (accion === 'material' && metodo === 'POST') {
        tutoria.material_url = 'https://example.test/material-apoyo.pdf';
        return ok({ material_url: tutoria.material_url });
      }
    }

    // --- Alertas ---
    if (path === '/alertas' && metodo === 'GET') {
      let lista = [...db.alertas];
      const leida = query.get('leida');
      if (leida === 'false') lista = lista.filter((item) => !item.leida);
      if (leida === 'true') lista = lista.filter((item) => item.leida);
      return ok(lista);
    }

    if (path === '/alertas/leer-todas' && metodo === 'PATCH') {
      const pendientes = db.alertas.filter((item) => !item.leida);
      const ahora = new Date().toISOString();
      for (const alerta of pendientes) {
        alerta.leida = true;
        alerta.leida_en = ahora;
      }
      return ok({ actualizadas: pendientes.length });
    }

    const matchAlerta = /^\/alertas\/(\d+)\/leida$/.exec(path);
    if (matchAlerta && metodo === 'PATCH') {
      const alerta = db.alertas.find((item) => item.id === Number(matchAlerta[1]));
      if (!alerta) return fail(404, 'ALERTA_NO_ENCONTRADA');
      alerta.leida = true;
      alerta.leida_en = new Date().toISOString();
      return ok(alerta);
    }

    return fail(404, 'RUTA_NO_MOCK', `Sin mock para ${metodo} ${path}`);
  });

  return db;
}

export async function iniciarSesion(page, rol, token = TOKENS[rol]) {
  // Navegar primero al origen evita usar addInitScript: así el token no se
  // vuelve a inyectar después de un logout y podemos probar la sesión expirada.
  await page.goto('/login');
  await page.evaluate((valor) => {
    window.localStorage.setItem('tutoria.token', valor);
  }, token);
}

/**
 * Instala el mock, precarga una sesión válida y devuelve la base de datos.
 */
export async function prepararSesion(page, rol, opciones = {}) {
  const db = opciones.db ?? crearDb();
  await instalarApiMock(page, db, opciones);
  await iniciarSesion(page, rol, opciones.token);
  return db;
}

export async function prepararPagina(page, opciones = {}) {
  const db = opciones.db ?? crearDb();
  await instalarApiMock(page, db, opciones);
  return db;
}

export { crearDb };
