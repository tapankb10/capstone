import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { parse, parseId } from '../validate.js';
import { badRequest, conflict, notFound } from '../errors.js';
import { withTransaction, placeholders } from '../db.js';
import {
  CANCEL_WINDOW_MS,
  MAX_QTY_PER_LINE,
  POINT_VALUE_CENTS,
  POINTS_EARNED_PER_UNIT,
  dateOnly,
  formatAddress,
} from '../helpers.js';
import { loadCart } from './cartRoutes.js';

const checkoutSchema = z.object({
  addressId: z.coerce.number().int().positive().max(2147483647),
  // Payment is simulated: no card/bank details are accepted or stored by this API.
  paymentMethod: z.enum(['CARD', 'UPI', 'NET_BANKING']),
  redeemPoints: z.coerce.number().int().min(0).max(1000000).default(0),
});

function serializeOrder(row, items, payment) {
  const createdAt = new Date(row.created_at);
  const cancelDeadline = new Date(createdAt.getTime() + CANCEL_WINDOW_MS);
  return {
    id: row.id,
    status: row.status,
    createdAt: createdAt.toISOString(),
    shippingAddress: row.shipping_address,
    subtotalCents: row.subtotal_cents,
    pointsRedeemed: row.points_redeemed,
    discountCents: row.discount_cents,
    totalCents: row.total_cents,
    pointsEarned: row.points_earned,
    estimatedDelivery: dateOnly(row.estimated_delivery),
    cancelledAt: row.cancelled_at ? new Date(row.cancelled_at).toISOString() : null,
    cancellable: row.status === 'PLACED' && Date.now() <= cancelDeadline.getTime(),
    cancellableUntil: row.status === 'PLACED' ? cancelDeadline.toISOString() : null,
    items: items.map((i) => ({
      bookId: i.book_id,
      title: i.title,
      quantity: i.quantity,
      unitPriceCents: i.unit_price_cents,
      lineTotalCents: i.unit_price_cents * i.quantity,
    })),
    payment: payment
      ? {
          method: payment.method,
          status: payment.status,
          amountCents: payment.amount_cents,
          transactionRef: payment.transaction_ref,
        }
      : null,
  };
}

async function loadOrders(db, userId, orderId = null) {
  const params = [userId];
  let filter = '';
  if (orderId) {
    params.push(orderId);
    filter = 'AND o.id = $2';
  }
  const orders = await db.query(
    `SELECT o.* FROM orders o WHERE o.user_id = $1 ${filter} ORDER BY o.created_at DESC, o.id DESC`,
    params,
  );
  if (!orders.rows.length) return [];
  const ids = orders.rows.map((o) => o.id);
  const items = await db.query(
    `SELECT order_id, book_id, title, unit_price_cents, quantity FROM order_items
     WHERE order_id IN (${placeholders(1, ids.length)}) ORDER BY id`,
    ids,
  );
  const payments = await db.query(
    `SELECT order_id, method, status, amount_cents, transaction_ref FROM payments
     WHERE order_id IN (${placeholders(1, ids.length)})`,
    ids,
  );
  return orders.rows.map((o) =>
    serializeOrder(
      o,
      items.rows.filter((i) => i.order_id === o.id),
      payments.rows.find((p) => p.order_id === o.id),
    ),
  );
}

export function orderRoutes({ pool }) {
  const router = Router();

  router.get('/', async (req, res) => {
    res.json({ orders: await loadOrders(pool, req.user.id) });
  });

  router.get('/:id', async (req, res) => {
    const id = parseId(req.params.id);
    const [order] = await loadOrders(pool, req.user.id, id);
    if (!order) throw notFound('Order not found');
    res.json({ order });
  });

  router.post('/checkout', async (req, res) => {
    const { addressId, paymentMethod, redeemPoints } = parse(checkoutSchema, req.body);
    const userId = req.user.id;

    const orderId = await withTransaction(pool, async (db) => {
      const addr = await db.query(
        `SELECT line1, line2, city, state, postal_code, country, phone FROM addresses WHERE id = $1 AND user_id = $2`,
        [addressId, userId],
      );
      if (!addr.rows[0]) throw badRequest('Select a valid delivery address', 'INVALID_ADDRESS');

      const cart = await loadCart(db, userId);
      if (!cart.items.length) throw badRequest('Your basket is empty', 'EMPTY_CART');

      const subtotal = cart.subtotalCents;
      const maxPoints = Math.floor(subtotal / POINT_VALUE_CENTS);
      if (redeemPoints > maxPoints) throw badRequest('Cannot redeem more points than the order value', 'POINTS_TOO_HIGH');
      const discount = redeemPoints * POINT_VALUE_CENTS;
      const total = subtotal - discount;
      const earned = Math.floor(total / 100) * POINTS_EARNED_PER_UNIT;

      // Atomic conditional updates: they fail instead of overselling stock or overspending points.
      if (redeemPoints > 0) {
        const spent = await db.query(
          'UPDATE users SET gift_points = gift_points - $1::int WHERE id = $2 AND gift_points >= $1::int',
          [redeemPoints, userId],
        );
        if (!spent.rowCount) throw conflict('Not enough gift points', 'INSUFFICIENT_POINTS');
      }
      const lines = [...cart.items].sort((a, b) => a.bookId - b.bookId);
      for (const line of lines) {
        const dec = await db.query('UPDATE books SET stock = stock - $1::int WHERE id = $2 AND stock >= $1::int', [
          line.quantity,
          line.bookId,
        ]);
        if (!dec.rowCount) throw conflict(`"${line.title}" no longer has enough stock`, 'INSUFFICIENT_STOCK');
      }

      const order = await db.query(
        `INSERT INTO orders (user_id, status, shipping_address, subtotal_cents, points_redeemed, discount_cents,
                             total_cents, points_earned, estimated_delivery)
         VALUES ($1, 'PLACED', $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
        [userId, formatAddress(addr.rows[0]), subtotal, redeemPoints, discount, total, earned, cart.estimatedDelivery],
      );
      const newId = order.rows[0].id;
      for (const line of lines) {
        await db.query(
          'INSERT INTO order_items (order_id, book_id, title, unit_price_cents, quantity) VALUES ($1, $2, $3, $4, $5)',
          [newId, line.bookId, line.title, line.unitPriceCents, line.quantity],
        );
      }
      await db.query(
        `INSERT INTO payments (order_id, method, status, amount_cents, transaction_ref)
         VALUES ($1, $2, 'SUCCESS', $3, $4)`,
        [newId, total === 0 ? 'GIFT_POINTS' : paymentMethod, total, `PAY-${randomBytes(9).toString('hex').toUpperCase()}`],
      );
      if (redeemPoints > 0) {
        await db.query(
          'INSERT INTO gift_point_transactions (user_id, order_id, points, reason) VALUES ($1, $2, $3, $4)',
          [userId, newId, -redeemPoints, 'REDEEMED'],
        );
      }
      if (earned > 0) {
        await db.query('UPDATE users SET gift_points = gift_points + $1::int WHERE id = $2', [earned, userId]);
        await db.query(
          'INSERT INTO gift_point_transactions (user_id, order_id, points, reason) VALUES ($1, $2, $3, $4)',
          [userId, newId, earned, 'EARNED'],
        );
      }
      await db.query('DELETE FROM cart_items WHERE user_id = $1', [userId]);
      return newId;
    });

    const [order] = await loadOrders(pool, userId, orderId);
    res.status(201).json({ order, message: `Purchase complete! Your order #${order.id} has been confirmed.` });
  });

  router.post('/:id/cancel', async (req, res) => {
    const id = parseId(req.params.id);
    const userId = req.user.id;
    await withTransaction(pool, async (db) => {
      const found = await db.query('SELECT * FROM orders WHERE id = $1 AND user_id = $2', [id, userId]);
      const order = found.rows[0];
      if (!order) throw notFound('Order not found');
      if (order.status !== 'PLACED') throw conflict('Order is already cancelled', 'ALREADY_CANCELLED');
      if (Date.now() - new Date(order.created_at).getTime() > CANCEL_WINDOW_MS) {
        throw conflict('Orders can only be cancelled within 48 hours of purchase', 'CANCEL_WINDOW_EXPIRED');
      }
      // Only one concurrent request can flip PLACED -> CANCELLED.
      const flipped = await db.query(
        `UPDATE orders SET status = 'CANCELLED', cancelled_at = now() WHERE id = $1 AND status = 'PLACED'`,
        [id],
      );
      if (!flipped.rowCount) throw conflict('Order is already cancelled', 'ALREADY_CANCELLED');

      const items = await db.query('SELECT book_id, quantity FROM order_items WHERE order_id = $1 ORDER BY book_id', [id]);
      for (const item of items.rows) {
        await db.query('UPDATE books SET stock = stock + $1::int WHERE id = $2', [item.quantity, item.book_id]);
      }
      await db.query(`UPDATE payments SET status = 'REFUNDED' WHERE order_id = $1`, [id]);

      if (order.points_redeemed > 0) {
        await db.query('UPDATE users SET gift_points = gift_points + $1::int WHERE id = $2', [order.points_redeemed, userId]);
        await db.query(
          'INSERT INTO gift_point_transactions (user_id, order_id, points, reason) VALUES ($1, $2, $3, $4)',
          [userId, id, order.points_redeemed, 'REFUNDED'],
        );
      }
      if (order.points_earned > 0) {
        const bal = await db.query('SELECT gift_points FROM users WHERE id = $1', [userId]);
        const reverse = Math.min(order.points_earned, bal.rows[0].gift_points);
        if (reverse > 0) {
          await db.query('UPDATE users SET gift_points = gift_points - $1::int WHERE id = $2', [reverse, userId]);
          await db.query(
            'INSERT INTO gift_point_transactions (user_id, order_id, points, reason) VALUES ($1, $2, $3, $4)',
            [userId, id, -reverse, 'EARNED_REVERSED'],
          );
        }
      }
    });
    const [order] = await loadOrders(pool, userId, id);
    res.json({ order, message: `Order #${id} has been cancelled and your payment refunded.` });
  });

  // "Buy it again": copies the order's items into the basket, respecting stock and per-line limits.
  router.post('/:id/buy-again', async (req, res) => {
    const id = parseId(req.params.id);
    const userId = req.user.id;
    const [order] = await loadOrders(pool, userId, id);
    if (!order) throw notFound('Order not found');
    const added = [];
    const skipped = [];
    for (const item of order.items) {
      const book = await pool.query('SELECT stock FROM books WHERE id = $1', [item.bookId]);
      const existing = await pool.query('SELECT quantity FROM cart_items WHERE user_id = $1 AND book_id = $2', [
        userId,
        item.bookId,
      ]);
      const have = existing.rows[0]?.quantity ?? 0;
      const limit = Math.min(MAX_QTY_PER_LINE, book.rows[0]?.stock ?? 0);
      const target = Math.min(have + item.quantity, limit);
      if (target <= have) {
        skipped.push({ bookId: item.bookId, title: item.title });
        continue;
      }
      await pool.query(
        `INSERT INTO cart_items (user_id, book_id, quantity) VALUES ($1, $2, $3)
         ON CONFLICT (user_id, book_id) DO UPDATE SET quantity = EXCLUDED.quantity`,
        [userId, item.bookId, target],
      );
      added.push({ bookId: item.bookId, title: item.title });
    }
    res.json({ cart: await loadCart(pool, userId), added, skipped });
  });

  return router;
}

export function giftPointRoutes({ pool }) {
  const router = Router();
  router.get('/', async (req, res) => {
    const user = await pool.query('SELECT gift_points FROM users WHERE id = $1', [req.user.id]);
    const tx = await pool.query(
      `SELECT id, order_id, points, reason, created_at FROM gift_point_transactions
       WHERE user_id = $1 ORDER BY id DESC LIMIT 50`,
      [req.user.id],
    );
    res.json({
      balance: user.rows[0]?.gift_points ?? 0,
      pointValueCents: POINT_VALUE_CENTS,
      earnRule: `${POINTS_EARNED_PER_UNIT} points for every whole currency unit paid`,
      transactions: tx.rows.map((t) => ({
        id: t.id,
        orderId: t.order_id,
        points: t.points,
        reason: t.reason,
        createdAt: new Date(t.created_at).toISOString(),
      })),
    });
  });
  return router;
}
