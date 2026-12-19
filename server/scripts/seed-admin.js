import bcrypt from 'bcrypt';
import env from '../config/env.js';
import db from '../config/db.js';
import usuariosModel from '../models/usuarios.model.js';

async function main() {
  const cedula = env.ADMIN_CEDULA?.trim();
  const nombre = env.ADMIN_NOMBRE?.trim();
  const correo = env.ADMIN_CORREO?.trim().toLowerCase();
  const password = env.ADMIN_PASSWORD;

  if (!cedula || !nombre || !correo || !password) {
    throw new Error(
      'Faltan variables de entorno: ADMIN_CEDULA, ADMIN_NOMBRE, ADMIN_CORREO y ADMIN_PASSWORD',
    );
  }

  const existente = await usuariosModel.buscarPorCedula(cedula);
  if (existente) {
    console.log(`El administrador con cédula ${cedula} ya existe; no se modifica.`);
    return;
  }

  const password_hash = await bcrypt.hash(password, 12);
  const admin = await usuariosModel.crear({
    cedula,
    nombre,
    correo,
    password_hash,
    rol: 'admin',
    estado: 'activo',
  });

  console.log(`Administrador creado: id=${admin.id} cedula=${admin.cedula} correo=${admin.correo}`);
}

try {
  await main();
} catch (err) {
  console.error('Error en seed de administrador:', err.message);
  process.exitCode = 1;
} finally {
  await db.end();
}
