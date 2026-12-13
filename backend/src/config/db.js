const { Pool } = require('pg');

const connectionString = process.env.DATABASE_URL;

const pool = new Pool(
  connectionString
    ? {
        connectionString,
        // Enable SSL in production when connecting to Managed Cloud DB if PGSSLMODE=require
        ssl:
          process.env.PGSSLMODE === 'require'
            ? { rejectUnauthorized: false }
            : false,
      }
    : undefined
);

pool.on('error', (err) => {
  console.error(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level: 'error',
      message: 'Unexpected PostgreSQL pool error',
      error: err.message,
    })
  );
});

/**
 * Verifies database connectivity using SELECT 1 for /health check.
 * @returns {Promise<boolean>}
 */
async function checkDbHealth() {
  if (!connectionString) {
    throw new Error('DATABASE_URL is not configured');
  }
  await pool.query('SELECT 1');
  return true;
}

module.exports = {
  pool,
  checkDbHealth,
};
