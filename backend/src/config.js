function toInt(value, fallback, name) {
  if (value === undefined || value === '') return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0) throw new Error(`${name} must be a non-negative integer`);
  return n;
}

export function loadConfig(env = process.env) {
  const jwtSecret = env.JWT_SECRET;
  if (!jwtSecret || jwtSecret.length < 32) {
    throw new Error('JWT_SECRET must be set to at least 32 characters');
  }
  return {
    port: toInt(env.PORT, 4000, 'PORT'),
    host: env.HOST || '127.0.0.1',
    corsOrigin: env.CORS_ORIGIN || 'http://127.0.0.1:5173',
    databaseUrl: env.DATABASE_URL,
    dbSsl: env.DB_SSL === 'true',
    jwtSecret,
    sessionTtlMinutes: toInt(env.SESSION_TTL_MINUTES, 120, 'SESSION_TTL_MINUTES'),
    cookieSecure: env.COOKIE_SECURE ? env.COOKIE_SECURE === 'true' : env.NODE_ENV === 'production',
    bcryptCost: toInt(env.BCRYPT_COST, 12, 'BCRYPT_COST'),
    authRateLimitMax: toInt(env.AUTH_RATE_LIMIT_MAX, 20, 'AUTH_RATE_LIMIT_MAX'),
    apiRateLimitMax: toInt(env.API_RATE_LIMIT_MAX, 600, 'API_RATE_LIMIT_MAX'),
    staticDir: env.STATIC_DIR || null,
  };
}
