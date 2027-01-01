import db from '../../server/config/db.js';
import usuariosModel from '../../server/models/usuarios.model.js';
import inscripcionesModel from '../../server/models/inscripciones.model.js';
import notasModel from '../../server/models/notas.model.js';
import usuariosService from '../../server/services/usuarios.service.js';
import materiasService from '../../server/services/materias.service.js';
import inscripcionesService from '../../server/services/inscripciones.service.js';
import programacionService from '../../server/services/programacion.service.js';
import notasService from '../../server/services/notas.service.js';

const PASSWORD_DEMO = 'Demo1234!';
const PERIODO_DEMO = '2026-1';
const CODIGO_MATERIA_DEMO = 'DEMO101';

const ADMIN_DEMO = { id: 1, rol: 'admin', cedula: 'demo-admin' };

const USUARIOS_DEMO = [
  {
    clave: 'profesor',
    cedula: '2000000001',
    nombre: 'Profesor Demo',
    correo: 'profesor.demo@example.com',
    rol: 'profesor',
  },
  {
    clave: 'estudianteA',
    cedula: '3000000001',
    nombre: 'Ana Demo (riesgo alto)',
    correo: 'ana.demo@example.com',
    rol: 'estudiante',
  },
  {
    clave: 'estudianteB',
    cedula: '3000000002',
    nombre: 'Bruno Demo (riesgo medio)',
    correo: 'bruno.demo@example.com',
    rol: 'estudiante',
  },
  {
    clave: 'estudianteC',
    cedula: '3000000003',
    nombre: 'Carla Demo (sin riesgo)',
    correo: 'carla.demo@example.com',
    rol: 'estudiante',
  },
];

const NOTAS_CORTE_1 = {
  estudianteA: [8, 8, 8],
  estudianteB: [8, 8, 20],
  estudianteC: [16, 15, 17],
};

function construirProgramacionDemo() {
  return {
    cortes: [1, 2, 3, 4].map((numero) => ({
      numero_corte: numero,
      nombre_corte: `Corte ${numero}`,
      ponderacion_corte: 25,
      temas: [
        { titulo: `Tema ${numero}.1`, orden: 1 },
        { titulo: `Tema ${numero}.2`, orden: 2 },
      ],
      evaluaciones: [
        {
          titulo: `Parcial ${numero}`,
          ponderacion: 7.5,
          nota_maxima: 20,
          tema_titulos: [`Tema ${numero}.1`],
        },
        {
          titulo: `Taller ${numero}`,
          ponderacion: 7.5,
          nota_maxima: 20,
          tema_titulos: [`Tema ${numero}.1`],
        },
        {
          titulo: `Examen ${numero}`,
          ponderacion: 10,
          nota_maxima: 20,
          tema_titulos: [`Tema ${numero}.2`],
        },
      ],
    })),
  };
}

async function asegurarUsuario(datos) {
  const existente = await usuariosModel.buscarPorCedula(datos.cedula);
  if (existente) return { usuario: existente, creado: false };
  const usuario = await usuariosService.crear({
    cedula: datos.cedula,
    nombre: datos.nombre,
    correo: datos.correo,
    password: PASSWORD_DEMO,
    rol: datos.rol,
    estado: 'activo',
  });
  return { usuario, creado: true };
}

async function asegurarMateria(profesorId) {
  const { rows } = await db.query(
    `SELECT id, codigo, nombre, periodo, profesor_id
     FROM materias
     WHERE codigo = $1 AND periodo = $2
     LIMIT 1`,
    [CODIGO_MATERIA_DEMO, PERIODO_DEMO],
  );
  if (rows[0]) return { materia: rows[0], creada: false };

  const materia = await materiasService.crear({
    codigo: CODIGO_MATERIA_DEMO,
    nombre: 'Cálculo I (Demo)',
    periodo: PERIODO_DEMO,
    profesor_id: profesorId,
  });
  return { materia, creada: true };
}

async function main() {
  const usuarios = {};
  for (const datos of USUARIOS_DEMO) {
    const { usuario, creado } = await asegurarUsuario(datos);
    usuarios[datos.clave] = usuario;
    console.log(
      `${creado ? 'Usuario creado' : 'Usuario existente'}: ${datos.clave} -> id=${usuario.id} cedula=${usuario.cedula}`,
    );
  }

  const { materia, creada: materiaCreada } = await asegurarMateria(usuarios.profesor.id);
  console.log(
    `${materiaCreada ? 'Materia creada' : 'Materia existente'}: id=${materia.id} codigo=${materia.codigo}`,
  );

  let programacion = await programacionService.obtenerProgramacion(materia.id, ADMIN_DEMO);
  if (programacion.cortes.length === 0) {
    await programacionService.guardarProgramacion(
      materia.id,
      construirProgramacionDemo(),
      ADMIN_DEMO,
    );
    programacion = await programacionService.obtenerProgramacion(materia.id, ADMIN_DEMO);
    console.log('Programación creada: 4 cortes con 3 evaluaciones cada uno');
  } else {
    console.log('Programación existente: no se modifica');
  }

  const inscripciones = {};
  for (const clave of ['estudianteA', 'estudianteB', 'estudianteC']) {
    const estudiante = usuarios[clave];
    const existente = await inscripcionesModel.buscarPorMateriaYEstudiante(
      materia.id,
      estudiante.id,
    );
    if (existente) {
      inscripciones[clave] = existente;
      console.log(`Inscripción existente: ${clave} -> inscripcion_id=${existente.id}`);
      continue;
    }
    const { inscripcion } = await inscripcionesService.crear(
      materia.id,
      { estudiante_id: estudiante.id },
      ADMIN_DEMO,
    );
    inscripciones[clave] = inscripcion;
    console.log(`Inscripción creada: ${clave} -> inscripcion_id=${inscripcion.id}`);
  }

  const corte1 = programacion.cortes.find((corte) => Number(corte.numero_corte) === 1);
  if (!corte1) {
    throw new Error('No se encontró el Corte 1 de la materia demo');
  }
  const evaluacionesCorte1 = [...corte1.evaluaciones].sort((a, b) => a.id - b.id);

  const calificacionesExistentes = await notasModel.listarCalificacionesPorCorte(
    materia.id,
    corte1.id,
  );
  if (calificacionesExistentes.length === 0) {
    if (evaluacionesCorte1.length < 3) {
      console.warn('El Corte 1 no tiene 3 evaluaciones; se omiten las notas demo');
    } else {
      const items = [];
      for (const [clave, notas] of Object.entries(NOTAS_CORTE_1)) {
        const inscripcion = inscripciones[clave];
        notas.forEach((nota, indice) => {
          const evaluacion = evaluacionesCorte1[indice];
          items.push({
            inscripcion_id: inscripcion.id,
            evaluacion_id: evaluacion.id,
            calificacion_obtenida: Math.min(nota, Number(evaluacion.nota_maxima)),
          });
        });
      }
      const resultado = await notasService.guardarNotas(materia.id, corte1.id, items, ADMIN_DEMO);
      console.log(
        `Notas del Corte 1 creadas: ${resultado.actualizadas}; riesgo -> ${JSON.stringify(resultado.riesgo)}`,
      );
    }
  } else {
    console.log('Notas del Corte 1 existentes: no se modifican');
  }

  console.log('\nDatos de demostración listos:');
  console.log(`  Materia: ${materia.codigo} (id=${materia.id})`);
  console.log(`  Contraseña para todos los usuarios demo: ${PASSWORD_DEMO}`);
  for (const datos of USUARIOS_DEMO) {
    console.log(`  ${datos.rol.padEnd(10)} cedula=${datos.cedula} correo=${datos.correo}`);
  }
}

try {
  await main();
} catch (err) {
  console.error('Error en seed demo:', err.message);
  process.exitCode = 1;
} finally {
  await db.end();
}
