import { describe, it, expect, beforeEach } from 'vitest';
import { createTestApp, createClient, loginDemo, sampleAddress } from './helpers.js';

async function bookByIsbn(app, isbn) {
  const { books } = (await createClient(app).get('/api/books')).body;
  return books.find((b) => b.isbn === isbn);
}

describe('cart, addresses and checkout', () => {
  let app;
  let pool;
  let client;

  beforeEach(async () => {
    ({ app, pool } = await createTestApp());
    client = await loginDemo(app);
  });

  it('adds, updates and removes cart items with totals', async () => {
    const book = await bookByIsbn(app, '978-1-00000-016-5');
    let res = await client.post('/api/cart/items').send({ bookId: book.id, quantity: 2 });
    expect(res.status).toBe(201);
    expect(res.body.subtotalCents).toBe(book.priceCents * 2);
    expect(res.body.items[0].estimatedDelivery).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    res = await client.post('/api/cart/items').send({ bookId: book.id, quantity: 1 });
    expect(res.body.items[0].quantity).toBe(3);

    res = await client.put(`/api/cart/items/${book.id}`).send({ quantity: 1 });
    expect(res.body.itemCount).toBe(1);

    res = await client.delete(`/api/cart/items/${book.id}`);
    expect(res.body.items).toHaveLength(0);
  });

  it('enforces quantity limits, stock and validation on the cart', async () => {
    const book = await bookByIsbn(app, '978-1-00000-016-5');
    expect((await client.post('/api/cart/items').send({ bookId: book.id, quantity: 11 })).status).toBe(400);
    expect((await client.post('/api/cart/items').send({ bookId: book.id, quantity: 0 })).status).toBe(400);
    expect((await client.post('/api/cart/items').send({ bookId: 999999 })).status).toBe(404);
    await pool.query('UPDATE books SET stock = 1 WHERE id = $1', [book.id]);
    const res = await client.post('/api/cart/items').send({ bookId: book.id, quantity: 2 });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INSUFFICIENT_STOCK');
  });

  it('recommends items based on order history, excluding items already in the basket', async () => {
    const tech = await bookByIsbn(app, '978-1-00000-013-4'); // demo user bought Science & Technology titles
    await client.post('/api/cart/items').send({ bookId: tech.id });
    const { recommendations } = (await client.get('/api/cart')).body;
    expect(recommendations.basis).toBe('order-history');
    expect(recommendations.books.length).toBeGreaterThan(0);
    expect(recommendations.books.some((b) => b.id === tech.id)).toBe(false);
  });

  it('manages addresses per user', async () => {
    const created = await client.post('/api/addresses').send(sampleAddress);
    expect(created.status).toBe(201);
    expect((await client.get('/api/addresses')).body.addresses.length).toBe(2);
    expect((await client.post('/api/addresses').send({ ...sampleAddress, postalCode: '<script>' })).status).toBe(400);

    const other = createClient(app);
    await other.post('/api/auth/register').send({ email: 'other@example.com', password: 'another-pass-123', fullName: 'Other' });
    expect((await other.delete(`/api/addresses/${created.body.address.id}`)).status).toBe(404);
    expect((await client.delete(`/api/addresses/${created.body.address.id}`)).status).toBe(204);
  });

  it('checks out: decrements stock, clears the cart, records payment and awards points', async () => {
    const book = await bookByIsbn(app, '978-1-00000-016-5'); // 899 cents
    await client.post('/api/cart/items').send({ bookId: book.id, quantity: 2 });
    const [address] = (await client.get('/api/addresses')).body.addresses;

    const res = await client.post('/api/orders/checkout').send({ addressId: address.id, paymentMethod: 'CARD' });
    expect(res.status).toBe(201);
    expect(res.body.message).toMatch(/Purchase complete/);
    const { order } = res.body;
    expect(order.status).toBe('PLACED');
    expect(order.totalCents).toBe(1798);
    expect(order.pointsEarned).toBe(17);
    expect(order.payment).toMatchObject({ method: 'CARD', status: 'SUCCESS', amountCents: 1798 });
    expect(order.payment.transactionRef).toMatch(/^PAY-/);
    expect(order.cancellable).toBe(true);

    expect((await client.get('/api/cart')).body.items).toHaveLength(0);
    expect((await bookByIsbn(app, '978-1-00000-016-5')).stock).toBe(book.stock - 2);
    expect((await client.get('/api/gift-points')).body.balance).toBe(250 + 17);
    const history = (await client.get('/api/orders')).body.orders;
    expect(history).toHaveLength(3);
    expect(history[0].id).toBe(order.id);
  });

  it('redeems gift points against the total', async () => {
    const book = await bookByIsbn(app, '978-1-00000-016-5');
    await client.post('/api/cart/items').send({ bookId: book.id });
    const [address] = (await client.get('/api/addresses')).body.addresses;
    const res = await client
      .post('/api/orders/checkout')
      .send({ addressId: address.id, paymentMethod: 'UPI', redeemPoints: 200 });
    expect(res.status).toBe(201);
    expect(res.body.order).toMatchObject({ subtotalCents: 899, pointsRedeemed: 200, discountCents: 200, totalCents: 699 });
    // 250 - 200 redeemed + 6 earned
    expect((await client.get('/api/gift-points')).body.balance).toBe(56);
  });

  it('rejects redeeming more points than owned or more than the order value', async () => {
    const book = await bookByIsbn(app, '978-1-00000-016-5');
    await client.post('/api/cart/items').send({ bookId: book.id });
    const [address] = (await client.get('/api/addresses')).body.addresses;
    const tooMany = await client.post('/api/orders/checkout').send({ addressId: address.id, paymentMethod: 'CARD', redeemPoints: 251 });
    expect(tooMany.status).toBe(409);
    const tooHigh = await client.post('/api/orders/checkout').send({ addressId: address.id, paymentMethod: 'CARD', redeemPoints: 900 });
    expect(tooHigh.status).toBe(400);
    expect((await client.get('/api/cart')).body.items).toHaveLength(1);
  });

  it('rolls back everything when stock runs out during checkout', async () => {
    const book = await bookByIsbn(app, '978-1-00000-016-5');
    await client.post('/api/cart/items').send({ bookId: book.id, quantity: 2 });
    await pool.query('UPDATE books SET stock = 1 WHERE id = $1', [book.id]);
    const [address] = (await client.get('/api/addresses')).body.addresses;
    const res = await client.post('/api/orders/checkout').send({ addressId: address.id, paymentMethod: 'CARD', redeemPoints: 50 });
    expect(res.status).toBe(409);
    expect((await client.get('/api/gift-points')).body.balance).toBe(250);
    expect((await client.get('/api/orders')).body.orders).toHaveLength(2);
  });

  it('validates address ownership, payment method and empty basket', async () => {
    const [address] = (await client.get('/api/addresses')).body.addresses;
    expect((await client.post('/api/orders/checkout').send({ addressId: address.id, paymentMethod: 'CARD' })).body.error.code).toBe('EMPTY_CART');
    const book = await bookByIsbn(app, '978-1-00000-016-5');
    await client.post('/api/cart/items').send({ bookId: book.id });
    expect((await client.post('/api/orders/checkout').send({ addressId: 999999, paymentMethod: 'CARD' })).body.error.code).toBe('INVALID_ADDRESS');
    expect((await client.post('/api/orders/checkout').send({ addressId: address.id, paymentMethod: 'BITCOIN' })).status).toBe(400);
  });
});
