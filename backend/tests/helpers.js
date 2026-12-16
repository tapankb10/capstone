import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { newDb } from 'pg-mem';
import request from 'supertest';
import { loadConfig } from '../src/config.js';
import { createApp } from '../src/app.js';
import { seedDatabase } from '../src/seed.js';

const schemaPath = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'db', 'schema.sql');

export const TEST_PASSWORD = 'Correct-Horse-9';

export async function createTestApp() {
  const config = loadConfig({
    JWT_SECRET: 'x'.repeat(48),
    BCRYPT_COST: '4',
    AUTH_RATE_LIMIT_MAX: '1000',
    API_RATE_LIMIT_MAX: '100000',
  });
  const mem = newDb();
  const { Pool } = mem.adapters.createPg();
  const pool = new Pool();
  // pg-mem ignores ROLLBACK, so emulate transactions with snapshot/restore (tests run one request at a time).
  const connect = pool.connect.bind(pool);
  pool.connect = async () => {
    const client = await connect();
    const query = client.query.bind(client);
    let snapshot = null;
    client.query = async (sql, ...rest) => {
      if (sql === 'BEGIN') snapshot = mem.backup();
      else if (sql === 'ROLLBACK' && snapshot) snapshot.restore();
      return query(sql, ...rest);
    };
    return client;
  };
  await pool.query(fs.readFileSync(schemaPath, 'utf8'));
  await seedDatabase(pool, { demoPassword: TEST_PASSWORD, bcryptCost: 4 });
  const app = createApp({ pool, config });
  return { app, pool, config };
}

/** supertest agent that keeps cookies and sends the CSRF header on every request. */
export function createClient(app) {
  const agent = request.agent(app);
  for (const method of ['post', 'put', 'delete']) {
    const original = agent[method].bind(agent);
    agent[method] = (url) => original(url).set('X-Requested-With', 'bookstore-web');
  }
  return agent;
}

export async function loginDemo(app) {
  const client = createClient(app);
  const res = await client.post('/api/auth/login').send({ email: 'demo@bookstore.example', password: TEST_PASSWORD });
  if (res.status !== 200) throw new Error(`demo login failed: ${res.status}`);
  return client;
}

export const sampleAddress = {
  label: 'Office',
  line1: '1 Test Street',
  city: 'Testville',
  state: 'TS',
  postalCode: '12345',
  country: 'Testland',
  phone: '+1 555 0100',
};
