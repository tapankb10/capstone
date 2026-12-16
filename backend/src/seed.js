import bcrypt from 'bcryptjs';
import { categories, brands, books } from '../db/seedData.js';

export const DEMO_EMAIL = 'demo@bookstore.example';

/** Inserts catalogue data (idempotent) and, when a password is given, a demo user with order history. */
export async function seedDatabase(pool, { demoPassword, bcryptCost = 12 } = {}) {
  const existing = await pool.query('SELECT COUNT(*)::int AS n FROM books');
  if (Number(existing.rows[0].n) === 0) {
    for (const [name, description] of categories) {
      await pool.query('INSERT INTO categories (name, description) VALUES ($1, $2)', [name, description]);
    }
    for (const name of brands) {
      await pool.query('INSERT INTO brands (name) VALUES ($1)', [name]);
    }
    const cats = (await pool.query('SELECT id FROM categories ORDER BY id')).rows;
    const brs = (await pool.query('SELECT id FROM brands ORDER BY id')).rows;
    for (const [title, author, isbn, ci, bi, price, stock, days, description] of books) {
      await pool.query(
        `INSERT INTO books (title, author, isbn, description, price_cents, stock, delivery_days, category_id, brand_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [title, author, isbn, description, price, stock, days, cats[ci].id, brs[bi].id],
      );
    }
  }

  if (!demoPassword) return;
  const found = await pool.query('SELECT id FROM users WHERE email = $1', [DEMO_EMAIL]);
  if (found.rows[0]) return;

  const hash = await bcrypt.hash(demoPassword, bcryptCost);
  const user = await pool.query(
    `INSERT INTO users (email, password_hash, full_name, gift_points) VALUES ($1, $2, 'Demo Reader', 250) RETURNING id`,
    [DEMO_EMAIL, hash],
  );
  const userId = user.rows[0].id;
  const addr = await pool.query(
    `INSERT INTO addresses (user_id, label, line1, city, state, postal_code, country, phone)
     VALUES ($1, 'Home', '12 Reading Lane', 'Springfield', 'Example State', '560001', 'Exampleland', '+10000000000')
     RETURNING id`,
    [userId],
  );
  void addr;

  // Two past orders so the "Buy it again" feature has data.
  const pick = async (isbn) =>
    (await pool.query('SELECT id, title, price_cents FROM books WHERE isbn = $1', [isbn])).rows[0];
  const past = [
    { days: 20, isbns: [['978-1-00000-011-0', 1], ['978-1-00000-012-7', 1]] },
    { days: 6, isbns: [['978-1-00000-001-1', 2]] },
  ];
  for (const p of past) {
    const lines = [];
    for (const [isbn, quantity] of p.isbns) lines.push({ ...(await pick(isbn)), quantity });
    const subtotal = lines.reduce((s, l) => s + l.price_cents * l.quantity, 0);
    const created = new Date(Date.now() - p.days * 86_400_000);
    const earned = Math.floor(subtotal / 100);
    const order = await pool.query(
      `INSERT INTO orders (user_id, status, shipping_address, subtotal_cents, total_cents, points_earned,
                           estimated_delivery, created_at)
       VALUES ($1, 'PLACED', '12 Reading Lane, Springfield, Example State 560001, Exampleland | Phone: +10000000000',
               $2, $2, $3, $4, $5) RETURNING id`,
      [userId, subtotal, earned, created.toISOString().slice(0, 10), created.toISOString()],
    );
    const orderId = order.rows[0].id;
    for (const l of lines) {
      await pool.query(
        'INSERT INTO order_items (order_id, book_id, title, unit_price_cents, quantity) VALUES ($1, $2, $3, $4, $5)',
        [orderId, l.id, l.title, l.price_cents, l.quantity],
      );
    }
    await pool.query(
      `INSERT INTO payments (order_id, method, status, amount_cents, transaction_ref) VALUES ($1, 'CARD', 'SUCCESS', $2, $3)`,
      [orderId, subtotal, `PAY-SEED${orderId}`],
    );
  }
}
