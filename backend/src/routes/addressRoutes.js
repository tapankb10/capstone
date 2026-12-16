import { Router } from 'express';
import { z } from 'zod';
import { parse, parseId } from '../validate.js';
import { notFound, conflict } from '../errors.js';
import { serializeAddress } from '../helpers.js';

const text = (max) => z.string().trim().min(1).max(max);
const addressSchema = z.object({
  label: text(40),
  line1: text(150),
  line2: z.string().trim().max(150).default(''),
  city: text(80),
  state: text(80),
  postalCode: z.string().trim().regex(/^[A-Za-z0-9 -]{3,15}$/, 'Invalid postal code'),
  country: text(60),
  phone: z.string().trim().regex(/^\+?[0-9 -]{7,20}$/, 'Invalid phone number'),
});

const COLUMNS = 'id, label, line1, line2, city, state, postal_code, country, phone';

export function addressRoutes({ pool }) {
  const router = Router();

  router.get('/', async (req, res) => {
    const { rows } = await pool.query(`SELECT ${COLUMNS} FROM addresses WHERE user_id = $1 ORDER BY id`, [req.user.id]);
    res.json({ addresses: rows.map(serializeAddress) });
  });

  router.post('/', async (req, res) => {
    const a = parse(addressSchema, req.body);
    const count = await pool.query('SELECT COUNT(*)::int AS n FROM addresses WHERE user_id = $1', [req.user.id]);
    if (Number(count.rows[0].n) >= 10) throw conflict('Address limit reached', 'ADDRESS_LIMIT');
    const { rows } = await pool.query(
      `INSERT INTO addresses (user_id, label, line1, line2, city, state, postal_code, country, phone)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING ${COLUMNS}`,
      [req.user.id, a.label, a.line1, a.line2, a.city, a.state, a.postalCode, a.country, a.phone],
    );
    res.status(201).json({ address: serializeAddress(rows[0]) });
  });

  router.delete('/:id', async (req, res) => {
    const id = parseId(req.params.id);
    const result = await pool.query('DELETE FROM addresses WHERE id = $1 AND user_id = $2', [id, req.user.id]);
    if (!result.rowCount) throw notFound('Address not found');
    res.status(204).end();
  });

  return router;
}
