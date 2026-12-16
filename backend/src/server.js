import 'dotenv/config';
import { loadConfig } from './config.js';
import { createPool } from './db.js';
import { createApp } from './app.js';
import { logger } from './logger.js';

const config = loadConfig();
const pool = createPool(config);
const app = createApp({ pool, config });

const server = app.listen(config.port, config.host, () => {
  logger.info('Bookstore API listening', { host: config.host, port: config.port });
});

function shutdown(signal) {
  logger.info('Shutting down', { signal });
  server.close(() => pool.end().finally(() => process.exit(0)));
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
