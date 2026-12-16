import { describe, it, expect, beforeEach } from 'vitest';
import { createTestApp, createClient, loginDemo } from './helpers.js';

async function placeOrder(app, client, { redeemPoints = 0 } = {}) {
  const { books } = (await createClient(app).get('/api/books')).body;
  const book = books.find((b) => b.isbn === '978-1-00000-016-5');
  await client.post('/api/cart/items').send({ bookId: book.id, quantity: 2 });
  const [address] = (await client.get('/api/addresses')).body.addresses;
  const res = await client.post('/api/orders/checkout').send({ addressId: address.id, paymentMethod: 'CARD', redeemPoints });
  return { order: res.body.order, book };
}

describe('order history, cancellation and buy again', () => {
  let app;
  let pool;
  let client;

  beforeEach(async () => {
    ({ app, pool } = await createTestApp());
    client = await loginDemo(app);
  });

  it('shows order history with items, newest first', async () => {
    const { orders } = (await client.get('/api/orders')).body;
    expect(orders).toHaveLength(2);
    expect(new Date(orders[0].createdAt).getTime()).toBeGreaterThan(new Date(orders[1].createdAt).getTime());
    expect(orders[0].items.length).toBeGreaterThan(0);
    // Seeded orders are 6 and 20 days old, so neither is inside the 48 hour cancellation window.
    expect(orders.every((o) => o.cancellable === false)).toBe(true);
  });

  it('cancels within 48 hours: refunds, restores stock and reverses earned points', async () => {
    const { order, book } = await placeOrder(app, client, { redeemPoints: 100 });
    expect((await client.get('/api/gift-points')).body.balance).toBe(250 - 100 + order.pointsEarned);

    const res = await client.post(`/api/orders/${order.id}/cancel`);
    expect(res.status).toBe(200);
    expect(res.body.order.status).toBe('CANCELLED');
    expect(res.body.order.payment.status).toBe('REFUNDED');
    expect(res.body.order.cancellable).toBe(false);

    const { rows } = await pool.query('SELECT stock FROM books WHERE id = $1', [book.id]);
    expect(rows[0].stock).toBe(book.stock);
    expect((await client.get('/api/gift-points')).body.balance).toBe(250);
  });

  it('refuses to cancel twice', async () => {
    const { order } = await placeOrder(app, client);
    await client.post(`/api/orders/${order.id}/cancel`);
    const again = await client.post(`/api/orders/${order.id}/cancel`);
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('ALREADY_CANCELLED');
  });

  it('refuses to cancel after the 48 hour window', async () => {
    const { order } = await placeOrder(app, client);
    await pool.query(`UPDATE orders SET created_at = now() - interval '49 hours' WHERE id = $1`, [order.id]);
    const res = await client.post(`/api/orders/${order.id}/cancel`);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CANCEL_WINDOW_EXPIRED');
    expect((await client.get(`/api/orders/${order.id}`)).body.order.status).toBe('PLACED');
  });

  it('allows cancelling just inside the window', async () => {
    const { order } = await placeOrder(app, client);
    await pool.query(`UPDATE orders SET created_at = now() - interval '47 hours' WHERE id = $1`, [order.id]);
    expect((await client.post(`/api/orders/${order.id}/cancel`)).status).toBe(200);
  });

  it("does not expose or allow cancelling another user's order", async () => {
    const { order } = await placeOrder(app, client);
    const other = createClient(app);
    await other.post('/api/auth/register').send({ email: 'other@example.com', password: 'another-pass-123', fullName: 'Other' });
    expect((await other.get(`/api/orders/${order.id}`)).status).toBe(404);
    expect((await other.post(`/api/orders/${order.id}/cancel`)).status).toBe(404);
    expect((await other.post(`/api/orders/${order.id}/buy-again`)).status).toBe(404);
    expect((await other.get('/api/orders')).body.orders).toHaveLength(0);
  });

  it('buy-again adds past items to the basket', async () => {
    const { orders } = (await client.get('/api/orders')).body;
    const past = orders[1];
    const res = await client.post(`/api/orders/${past.id}/buy-again`);
    expect(res.status).toBe(200);
    expect(res.body.added).toHaveLength(past.items.length);
    expect(res.body.cart.items.map((i) => i.bookId).sort()).toEqual(past.items.map((i) => i.bookId).sort());
  });

  it('buy-again skips out-of-stock items instead of failing', async () => {
    const { orders } = (await client.get('/api/orders')).body;
    const past = orders[1];
    await pool.query('UPDATE books SET stock = 0 WHERE id = $1', [past.items[0].bookId]);
    const res = await client.post(`/api/orders/${past.id}/buy-again`);
    expect(res.status).toBe(200);
    expect(res.body.skipped.map((s) => s.bookId)).toContain(past.items[0].bookId);
  });

  it('returns 404 for unknown orders', async () => {
    expect((await client.get('/api/orders/999999')).status).toBe(404);
    expect((await client.post('/api/orders/999999/cancel')).status).toBe(404);
  });
});
