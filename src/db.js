const { Pool } = require('pg');

// Create a connection pool using the DATABASE_URL from environment
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

// Log pool errors so they don't crash the process silently
pool.on('error', (err) => {
  console.error('Unexpected error on idle database client:', err);
  process.exit(1);
});

module.exports = pool;
