import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { rateLimit } from 'express-rate-limit';
import path from 'node:path';
import fs from 'node:fs';
import { AppError } from './errors.js';
import { logger } from './logger.js';
import { requireAuth, requireCustomHeader } from './auth.js';
import { authRoutes } from './routes/authRoutes.js';
import { catalogueRoutes } from './routes/catalogueRoutes.js';
import { cartRoutes } from './routes/cartRoutes.js';
import { addressRoutes } from './routes/addressRoutes.js';
import { orderRoutes, giftPointRoutes } from './routes/orderRoutes.js';

export function createApp({ pool, config }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        // Only upgrade to HTTPS when actually served over HTTPS (plain-HTTP local runs would break).
        directives: { 'upgrade-insecure-requests': config.cookieSecure ? [] : null },
      },
    }),
  );
  app.use(cors({ origin: config.corsOrigin, credentials: true, methods: ['GET', 'POST', 'PUT', 'DELETE'] }));
  app.use(express.json({ limit: '20kb' }));
  app.use(rateLimit({ windowMs: 60_000, limit: config.apiRateLimitMax, standardHeaders: true, legacyHeaders: false }));
  app.use(requireCustomHeader);

  const authLimiter = rateLimit({
    windowMs: 15 * 60_000,
    limit: config.authRateLimitMax,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: { code: 'RATE_LIMITED', message: 'Too many attempts, try again later' } },
  });
  const deps = { pool, config };
  const auth = requireAuth(config);

  app.get('/api/health', async (_req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({ status: 'ok' });
    } catch (err) {
      logger.error('Health check failed', { error: err.message });
      res.status(503).json({ status: 'unavailable' });
    }
  });

  app.use('/api/auth/login', authLimiter);
  app.use('/api/auth/register', authLimiter);
  app.use('/api/auth', authRoutes(deps));
  app.use('/api', catalogueRoutes(deps));
  app.use('/api/cart', auth, cartRoutes(deps));
  app.use('/api/addresses', auth, addressRoutes(deps));
  app.use('/api/orders', auth, orderRoutes(deps));
  app.use('/api/gift-points', auth, giftPointRoutes(deps));

  app.use('/api', (_req, _res, next) => next(new AppError(404, 'NOT_FOUND', 'Endpoint not found')));

  if (config.staticDir) {
    const dir = path.resolve(config.staticDir);
    if (fs.existsSync(dir)) {
      app.use(express.static(dir));
      app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(dir, 'index.html')));
    }
  }

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, _next) => {
    if (err instanceof AppError) {
      return res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } });
    }
    if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') {
      return res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'Invalid request body' } });
    }
    logger.error('Unhandled error', { method: req.method, path: req.path, error: err.message, stack: err.stack });
    return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' } });
  });

  return app;
}
