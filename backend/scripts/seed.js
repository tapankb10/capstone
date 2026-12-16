import 'dotenv/config';
import { loadConfig } from '../src/config.js';
import { createPool } from '../src/db.js';
import { seedDatabase } from '../src/seed.js';

const config = loadConfig();
const pool = createPool(config);
try {
  await seedDatabase(pool, { demoPassword: process.env.DEMO_USER_PASSWORD, bcryptCost: config.bcryptCost });
  console.log('Seed complete');
} finally {
  await pool.end();
}
