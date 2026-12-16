import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { parse } from '../validate.js';
import { AppError, unauthorized, notFound } from '../errors.js';
import { issueSession, clearSession, requireAuth } from '../auth.js';

const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(255),
  // bcrypt only uses the first 72 bytes, so cap the length instead of silently truncating
  password: z.string().min(10).max(72),
  fullName: z.string().trim().min(1).max(120),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(255),
  password: z.string().min(1).max(72),
});

function serializeUser(row) {
  return { id: row.id, email: row.email, fullName: row.full_name, giftPoints: row.gift_points };
}

export function authRoutes({ pool, config }) {
  const router = Router();
  // Compared against when the email is unknown so response timing does not reveal valid emails.
  const dummyHash = bcrypt.hashSync('not-a-real-password', config.bcryptCost);

  router.post('/register', async (req, res) => {
    const { email, password, fullName } = parse(registerSchema, req.body);
    const hash = await bcrypt.hash(password, config.bcryptCost);
    let row;
    try {
      const { rows } = await pool.query(
        `INSERT INTO users (email, password_hash, full_name) VALUES ($1, $2, $3)
         RETURNING id, email, full_name, gift_points`,
        [email, hash, fullName],
      );
      row = rows[0];
    } catch (err) {
      if (err.code === '23505' || /unique|duplicate/i.test(err.message)) {
        throw new AppError(409, 'REGISTRATION_FAILED', 'Unable to register with these details');
      }
      throw err;
    }
    issueSession(res, config, row);
    res.status(201).json({ user: serializeUser(row) });
  });

  router.post('/login', async (req, res) => {
    const { email, password } = parse(loginSchema, req.body);
    const { rows } = await pool.query(
      'SELECT id, email, full_name, gift_points, password_hash FROM users WHERE email = $1',
      [email],
    );
    const row = rows[0];
    const ok = await bcrypt.compare(password, row ? row.password_hash : dummyHash);
    if (!row || !ok) throw unauthorized('Invalid email or password');
    issueSession(res, config, row);
    res.json({ user: serializeUser(row) });
  });

  router.post('/logout', (_req, res) => {
    clearSession(res, config);
    res.status(204).end();
  });

  router.get('/me', requireAuth(config), async (req, res) => {
    const { rows } = await pool.query(
      'SELECT id, email, full_name, gift_points FROM users WHERE id = $1',
      [req.user.id],
    );
    if (!rows[0]) throw notFound('User not found');
    res.json({ user: serializeUser(rows[0]) });
  });

  return router;
}
