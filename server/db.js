const { Pool } = require('pg');
require('dotenv').config();

const rawPassword = process.env.DB_PASSWORD ?? process.env.DB_PROTESIS_PASSWORD;

const poolConfig = process.env.DATABASE_URL
  ? { connectionString: process.env.DATABASE_URL }
  : {
      user: process.env.DB_USER || process.env.DB_PROTESIS_USER,
      password: rawPassword !== undefined ? String(rawPassword) : undefined,
      host: process.env.DB_HOST || process.env.DB_PROTESIS_HOST,
      port: Number(process.env.DB_PORT || process.env.DB_PROTESIS_PORT || 5432),
      database: process.env.DB_NAME || process.env.DB_PROTESIS_NAME,
    };

const pool = new Pool(poolConfig);

// Prevenir que errores de conexión inactiva tumben el proceso
pool.on('error', (err) => {
  console.error('⚠️  Error inesperado en cliente PostgreSQL inactivo:', err.message);
  // El pool se reconectará automáticamente en la siguiente consulta
});

module.exports = pool;

