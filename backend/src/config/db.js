const { Pool } = require('pg');

const connectionString = process.env.DATABASE_URL;

function buildPoolConfig() {
  if (!connectionString) return undefined;

  const config = {
    connectionString,
    max: Number(process.env.PG_POOL_MAX) || 10,
    idleTimeoutMillis: Number(process.env.PG_IDLE_TIMEOUT_MS) || 30000,
    connectionTimeoutMillis: Number(process.env.PG_CONN_TIMEOUT_MS) || 10000,
    statement_timeout: Number(process.env.PG_STATEMENT_TIMEOUT_MS) || 15000,
  };

  if (process.env.PGSSLMODE === 'require') {
    config.ssl = {
      rejectUnauthorized: process.env.PGSSL_REJECT_UNAUTHORIZED !== 'false',
    };
  } else {
    config.ssl = false;
  }

  return config;
}

const pool = new Pool(buildPoolConfig());

pool.on('error', (err) => {
  console.error(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      severity: 'ERROR',
      level: 'error',
      message: 'Unexpected PostgreSQL pool error',
      error: err.message,
    })
  );
});

/**
 * Executes a parameterized query against PostgreSQL.
 * @param {string} text
 * @param {Array<unknown>} [params]
 */
function query(text, params) {
  return pool.query(text, params);
}

/**
 * Verifies database connectivity using SELECT 1 for /health check.
 * @returns {Promise<boolean>}
 */
async function checkDbHealth() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is not configured');
  }
  await pool.query('SELECT 1');
  return true;
}

async function closePool() {
  await pool.end();
}

module.exports = {
  pool,
  query,
  checkDbHealth,
  closePool,
};
