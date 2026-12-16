import jwt from 'jsonwebtoken';
import { unauthorized, AppError } from './errors.js';

export const SESSION_COOKIE = 'bookstore_session';

function readCookie(header, name) {
  if (!header) return null;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0 && part.slice(0, idx).trim() === name) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function issueSession(res, config, user) {
  const ttlSeconds = config.sessionTtlMinutes * 60;
  const token = jwt.sign({}, config.jwtSecret, {
    algorithm: 'HS256',
    subject: String(user.id),
    expiresIn: ttlSeconds,
  });
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: config.cookieSecure,
    maxAge: ttlSeconds * 1000,
    path: '/',
  });
}

export function clearSession(res, config) {
  res.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    sameSite: 'strict',
    secure: config.cookieSecure,
    path: '/',
  });
}

export function requireAuth(config) {
  return (req, _res, next) => {
    const token = readCookie(req.headers.cookie, SESSION_COOKIE);
    if (!token) return next(unauthorized());
    try {
      const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
      const id = Number(payload.sub);
      if (!Number.isInteger(id)) return next(unauthorized());
      req.user = { id };
      return next();
    } catch {
      return next(unauthorized('Session expired or invalid'));
    }
  };
}

/**
 * CSRF defence in depth (cookies are also SameSite=Strict): state-changing requests must carry a
 * custom header, which browsers only allow cross-origin after a CORS preflight we do not grant.
 */
export function requireCustomHeader(req, _res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.get('x-requested-with') !== 'bookstore-web') {
    return next(new AppError(403, 'CSRF_REJECTED', 'Missing required request header'));
  }
  return next();
}
