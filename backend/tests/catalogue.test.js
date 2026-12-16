import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { createTestApp } from './helpers.js';

describe('catalogue', () => {
  let app;
  beforeAll(async () => {
    ({ app } = await createTestApp());
  });

  it('lists categories with book counts (public)', async () => {
    const res = await request(app).get('/api/categories');
    expect(res.status).toBe(200);
    expect(res.body.categories).toHaveLength(6);
    expect(res.body.categories.every((c) => c.bookCount > 0)).toBe(true);
  });

  it('filters books by category and brand', async () => {
    const cats = (await request(app).get('/api/categories')).body.categories;
    const tech = cats.find((c) => c.name === 'Science & Technology');
    const books = (await request(app).get(`/api/books?categoryId=${tech.id}`)).body.books;
    expect(books.length).toBe(tech.bookCount);
    expect(books.every((b) => b.category.id === tech.id)).toBe(true);

    const brands = (await request(app).get(`/api/brands?categoryId=${tech.id}`)).body.brands;
    const filtered = (await request(app).get(`/api/books?categoryId=${tech.id}&brandId=${brands[0].id}`)).body.books;
    expect(filtered.length).toBe(brands[0].bookCount);
    expect(filtered.every((b) => b.brand.id === brands[0].id)).toBe(true);
  });

  it('searches by title or author, treating wildcards literally', async () => {
    const hit = await request(app).get('/api/books').query({ q: 'lighthouse' });
    expect(hit.body.books.some((b) => b.title === 'The Last Lighthouse')).toBe(true);
    const wildcard = await request(app).get('/api/books').query({ q: '%' });
    expect(wildcard.body.books).toHaveLength(0);
  });

  it('tags every book with a tentative delivery date', async () => {
    const { books } = (await request(app).get('/api/books')).body;
    for (const b of books) {
      expect(b.estimatedDelivery).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(new Date(b.estimatedDelivery).getTime()).toBeGreaterThanOrEqual(Date.now() - 86_400_000);
    }
  });

  it('returns book details with related products excluding itself', async () => {
    const { books } = (await request(app).get('/api/books')).body;
    const res = await request(app).get(`/api/books/${books[0].id}`);
    expect(res.status).toBe(200);
    expect(res.body.book.id).toBe(books[0].id);
    expect(res.body.related.length).toBeGreaterThan(0);
    expect(res.body.related.length).toBeLessThanOrEqual(4);
    expect(res.body.related.some((r) => r.id === books[0].id)).toBe(false);
  });

  it('validates ids and handles unknown books', async () => {
    expect((await request(app).get('/api/books/abc')).status).toBe(400);
    expect((await request(app).get('/api/books/999999')).status).toBe(404);
    expect((await request(app).get('/api/books?categoryId=-1')).status).toBe(400);
  });

  it('is not vulnerable to SQL injection through search', async () => {
    const res = await request(app).get('/api/books').query({ q: "'; DROP TABLE books; --" });
    expect(res.status).toBe(200);
    expect((await request(app).get('/api/books')).body.books.length).toBeGreaterThan(0);
  });
});
