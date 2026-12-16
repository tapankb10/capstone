import { Router } from 'express';
import { z } from 'zod';
import { parse, parseId } from '../validate.js';
import { conflict, notFound } from '../errors.js';
import { MAX_QTY_PER_LINE, addDays, serializeBook, BOOK_SELECT } from '../helpers.js';
import { placeholders } from '../db.js';

const qty = z.coerce.number().int().min(1).max(MAX_QTY_PER_LINE);
const addSchema = z.object({ bookId: z.coerce.number().int().positive().max(2147483647), quantity: qty.default(1) });
const setSchema = z.object({ quantity: qty });

/** Loads the user's cart with live prices and stock, plus totals. */
export async function loadCart(db, userId) {
  const { rows } = await db.query(
    `SELECT ci.book_id, ci.quantity, b.title, b.author, b.price_cents, b.stock, b.delivery_days,
            c.name AS category_name, br.name AS brand_name
     FROM cart_items ci
     JOIN books b ON b.id = ci.book_id
     JOIN categories c ON c.id = b.category_id
     JOIN brands br ON br.id = b.brand_id
     WHERE ci.user_id = $1 ORDER BY b.title`,
    [userId],
  );
  const items = rows.map((r) => ({
    bookId: r.book_id,
    title: r.title,
    author: r.author,
    category: r.category_name,
    brand: r.brand_name,
    quantity: r.quantity,
    unitPriceCents: r.price_cents,
    lineTotalCents: r.price_cents * r.quantity,
    stock: r.stock,
    available: r.stock >= r.quantity,
    estimatedDelivery: addDays(r.delivery_days),
  }));
  const subtotalCents = items.reduce((sum, i) => sum + i.lineTotalCents, 0);
  const maxDays = rows.reduce((m, r) => Math.max(m, r.delivery_days), 0);
  return {
    items,
    itemCount: items.reduce((s, i) => s + i.quantity, 0),
    subtotalCents,
    estimatedDelivery: items.length ? addDays(maxDays) : null,
  };
}

/** Recommends in-stock books from categories the user bought before (falls back to cart categories). */
async function recommend(pool, userId, cart) {
  const history = await pool.query(
    `SELECT DISTINCT b.category_id, b.id AS book_id
     FROM order_items oi JOIN orders o ON o.id = oi.order_id JOIN books b ON b.id = oi.book_id
     WHERE o.user_id = $1`,
    [userId],
  );
  const purchasedIds = new Set(history.rows.map((r) => r.book_id));
  let categoryIds = [...new Set(history.rows.map((r) => r.category_id))];
  const cartIds = cart.items.map((i) => i.bookId);
  let basis = 'order-history';
  if (!categoryIds.length && cartIds.length) {
    const c = await pool.query(
      `SELECT DISTINCT category_id FROM books WHERE id IN (${placeholders(1, cartIds.length)})`,
      cartIds,
    );
    categoryIds = c.rows.map((r) => r.category_id);
    basis = 'cart';
  }
  if (!categoryIds.length) return { basis: 'none', books: [] };

  const { rows } = await pool.query(
    `${BOOK_SELECT} WHERE b.stock > 0 AND b.category_id IN (${placeholders(1, categoryIds.length)}) ORDER BY b.title LIMIT 50`,
    categoryIds,
  );
  const excluded = new Set(cartIds);
  const candidates = rows.filter((r) => !excluded.has(r.id));
  // Prefer books the user has not bought yet.
  candidates.sort((a, b) => Number(purchasedIds.has(a.id)) - Number(purchasedIds.has(b.id)));
  return { basis, books: candidates.slice(0, 4).map(serializeBook) };
}

export function cartRoutes({ pool }) {
  const router = Router();

  router.get('/', async (req, res) => {
    const cart = await loadCart(pool, req.user.id);
    res.json({ ...cart, recommendations: await recommend(pool, req.user.id, cart) });
  });

  router.post('/items', async (req, res) => {
    const { bookId, quantity } = parse(addSchema, req.body);
    const book = await pool.query('SELECT id, stock FROM books WHERE id = $1', [bookId]);
    if (!book.rows[0]) throw notFound('Book not found');
    const existing = await pool.query('SELECT quantity FROM cart_items WHERE user_id = $1 AND book_id = $2', [
      req.user.id,
      bookId,
    ]);
    const newQty = (existing.rows[0]?.quantity ?? 0) + quantity;
    if (newQty > MAX_QTY_PER_LINE) throw conflict(`Maximum ${MAX_QTY_PER_LINE} copies per book`, 'QUANTITY_LIMIT');
    if (newQty > book.rows[0].stock) throw conflict('Not enough stock available', 'INSUFFICIENT_STOCK');
    await pool.query(
      `INSERT INTO cart_items (user_id, book_id, quantity) VALUES ($1, $2, $3)
       ON CONFLICT (user_id, book_id) DO UPDATE SET quantity = EXCLUDED.quantity`,
      [req.user.id, bookId, newQty],
    );
    res.status(201).json(await loadCart(pool, req.user.id));
  });

  router.put('/items/:bookId', async (req, res) => {
    const bookId = parseId(req.params.bookId);
    const { quantity } = parse(setSchema, req.body);
    const book = await pool.query('SELECT stock FROM books WHERE id = $1', [bookId]);
    if (!book.rows[0]) throw notFound('Book not found');
    if (quantity > book.rows[0].stock) throw conflict('Not enough stock available', 'INSUFFICIENT_STOCK');
    const result = await pool.query('UPDATE cart_items SET quantity = $1 WHERE user_id = $2 AND book_id = $3', [
      quantity,
      req.user.id,
      bookId,
    ]);
    if (!result.rowCount) throw notFound('Item is not in the cart');
    res.json(await loadCart(pool, req.user.id));
  });

  router.delete('/items/:bookId', async (req, res) => {
    const bookId = parseId(req.params.bookId);
    await pool.query('DELETE FROM cart_items WHERE user_id = $1 AND book_id = $2', [req.user.id, bookId]);
    res.json(await loadCart(pool, req.user.id));
  });

  return router;
}
