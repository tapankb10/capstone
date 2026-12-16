import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { createTestApp, createClient, loginDemo, TEST_PASSWORD } from './helpers.js';

describe('authentication', () => {
  let app;
  beforeAll(async () => {
    ({ app } = await createTestApp());
  });

  it('registers a user, sets an httpOnly session cookie and never returns the hash', async () => {
    const client = createClient(app);
    const res = await client
      .post('/api/auth/register')
      .send({ email: 'New.User@Example.com', password: 'a-long-password-1', fullName: 'New User' });
    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe('new.user@example.com');
    expect(JSON.stringify(res.body)).not.toMatch(/hash/i);
    const cookie = res.headers['set-cookie'][0];
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
    expect((await client.get('/api/auth/me')).status).toBe(200);
  });

  it('rejects weak passwords and invalid emails with field details', async () => {
    const res = await createClient(app)
      .post('/api/auth/register')
      .send({ email: 'not-an-email', password: 'short', fullName: 'X' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.map((d) => d.path)).toEqual(expect.arrayContaining(['email', 'password']));
  });

  it('does not reveal whether an email is already registered', async () => {
    const res = await createClient(app)
      .post('/api/auth/register')
      .send({ email: 'demo@bookstore.example', password: 'a-long-password-1', fullName: 'Dup' });
    expect(res.status).toBe(409);
    expect(res.body.error.message).not.toMatch(/exist|already/i);
  });

  it('logs in with valid credentials and logs out', async () => {
    const client = await loginDemo(app);
    expect((await client.get('/api/auth/me')).body.user.fullName).toBe('Demo Reader');
    expect((await client.post('/api/auth/logout')).status).toBe(204);
    expect((await client.get('/api/auth/me')).status).toBe(401);
  });

  it('returns the same generic error for wrong password and unknown email', async () => {
    const a = await createClient(app).post('/api/auth/login').send({ email: 'demo@bookstore.example', password: 'wrong-password' });
    const b = await createClient(app).post('/api/auth/login').send({ email: 'nobody@bookstore.example', password: TEST_PASSWORD });
    expect(a.status).toBe(401);
    expect(b.status).toBe(401);
    expect(a.body).toEqual(b.body);
  });

  it('requires authentication for protected routes', async () => {
    for (const url of ['/api/cart', '/api/orders', '/api/addresses', '/api/gift-points']) {
      expect((await request(app).get(url)).status).toBe(401);
    }
  });

  it('rejects tampered session tokens', async () => {
    const res = await request(app).get('/api/cart').set('Cookie', 'bookstore_session=not.a.jwt');
    expect(res.status).toBe(401);
  });

  it('rejects state-changing requests without the CSRF header', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'a@b.co', password: 'x' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CSRF_REJECTED');
  });

  it('sets security headers and hides the framework', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it('returns a generic JSON error for malformed bodies', async () => {
    const res = await createClient(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{bad');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BAD_REQUEST');
  });
});
