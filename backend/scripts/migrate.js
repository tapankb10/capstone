import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../src/config.js';
import { createPool } from '../src/db.js';

const schemaPath = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'db', 'schema.sql');
const config = loadConfig();
const pool = createPool(config);
try {
  await pool.query(fs.readFileSync(schemaPath, 'utf8'));
  console.log('Schema applied');
} finally {
  await pool.end();
}
