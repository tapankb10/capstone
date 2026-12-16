import pg from 'pg';

// Return DATE columns as plain 'YYYY-MM-DD' strings (no timezone shifting).
pg.types.setTypeParser(1082, (value) => value);

export function createPool(config) {
  if (!config.databaseUrl) throw new Error('DATABASE_URL is required');
  return new pg.Pool({
    connectionString: config.databaseUrl,
    ssl: config.dbSsl ? { rejectUnauthorized: true } : false,
    max: 10,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 30000,
    statement_timeout: 10000,
  });
}

/** Runs fn(client) inside a transaction; rolls back on any error. */
export async function withTransaction(pool, fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // ignore rollback failure; original error is more useful
    }
    throw err;
  } finally {
    client.release();
  }
}

/** Builds "$start,$start+1,..." placeholders for an IN (...) clause. */
export function placeholders(start, count) {
  return Array.from({ length: count }, (_, i) => `$${start + i}`).join(',');
}
