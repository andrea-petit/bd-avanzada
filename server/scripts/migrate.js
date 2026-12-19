import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import db from '../config/db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(__dirname, '../../db/migrations');

function limpiarEnvoltorioTransaccion(sql) {
  // Las migraciones pueden traer su propio BEGIN/COMMIT; el runner ya abre
  // la transacción para ejecutar el SQL y registrar schema_migrations.
  return sql
    .replace(/^\s*BEGIN\s*;\s*/i, '')
    .replace(/\s*COMMIT\s*;\s*$/i, '');
}

async function main() {
  await db.query(`
    CREATE TABLE IF NOT EXISTS public.schema_migrations (
      filename text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);

  const archivos = (await fs.readdir(migrationsDir))
    .filter((nombre) => nombre.endsWith('.sql'))
    .sort();

  const { rows } = await db.query('SELECT filename FROM public.schema_migrations');
  const aplicadas = new Set(rows.map((row) => row.filename));

  let ejecutadas = 0;
  for (const archivo of archivos) {
    if (aplicadas.has(archivo)) {
      console.log(`= ${archivo} ya aplicada`);
      continue;
    }

    const contenido = await fs.readFile(path.join(migrationsDir, archivo), 'utf8');
    const sql = limpiarEnvoltorioTransaccion(contenido);
    const client = await db.connect();

    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('INSERT INTO public.schema_migrations (filename) VALUES ($1)', [
        archivo,
      ]);
      await client.query('COMMIT');
      ejecutadas += 1;
      console.log(`+ ${archivo} aplicada`);
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  console.log(`Migraciones aplicadas en esta ejecución: ${ejecutadas}`);
}

try {
  await main();
} catch (err) {
  console.error('Error aplicando migraciones:', err.message);
  process.exitCode = 1;
} finally {
  await db.end();
}
