import pg from 'pg';
import env from './env.js';

const { Pool } = pg;

const requiereSsl = /sslmode=(require|verify-ca|verify-full)/i.test(env.DATABASE_URL);

const pool = new Pool({
  connectionString: env.DATABASE_URL,
  max: 3,
  ...(requiereSsl ? { ssl: { rejectUnauthorized: false } } : {}),
});

pool.on('error', (err) => {
  if (env.NODE_ENV !== 'test') {
    console.error('Error inesperado en el pool de PostgreSQL:', err.message);
  }
});

export default pool;
