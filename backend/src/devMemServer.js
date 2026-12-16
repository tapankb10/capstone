// Development-only: runs the API against an in-memory PostgreSQL emulator (pg-mem) so the app can be
// tried without installing PostgreSQL. Data is lost on restart. Use `npm start` with real PostgreSQL otherwise.
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { newDb } from 'pg-mem';
import { loadConfig } from './config.js';
import { createApp } from './app.js';
import { seedDatabase } from './seed.js';
import { logger } from './logger.js';

const schemaPath = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'db', 'schema.sql');
const config = loadConfig({
  ...process.env,
  JWT_SECRET: process.env.JWT_SECRET || randomBytes(48).toString('base64url'),
});

const mem = newDb();
const { Pool } = mem.adapters.createPg();
const pool = new Pool();
await pool.query(fs.readFileSync(schemaPath, 'utf8'));
await seedDatabase(pool, { demoPassword: process.env.DEMO_USER_PASSWORD, bcryptCost: config.bcryptCost });

createApp({ pool, config }).listen(config.port, config.host, () => {
  logger.info('Bookstore API (in-memory DB) listening', { host: config.host, port: config.port });
});
