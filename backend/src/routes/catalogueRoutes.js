import { Router } from 'express';
import { z } from 'zod';
import { parse, parseId } from '../validate.js';
import { notFound } from '../errors.js';
import { BOOK_SELECT, serializeBook } from '../helpers.js';

const listSchema = z.object({
  categoryId: z.coerce.number().int().positive().optional(),
  brandId: z.coerce.number().int().positive().optional(),
  q: z.string().trim().max(100).optional(),
});

export function catalogueRoutes({ pool }) {
  const router = Router();

  router.get('/categories', async (_req, res) => {
    const { rows } = await pool.query(
      `SELECT c.id, c.name, c.description, COUNT(b.id)::int AS book_count
       FROM categories c LEFT JOIN books b ON b.category_id = c.id
       GROUP BY c.id, c.name, c.description ORDER BY c.name`,
    );
    res.json({
      categories: rows.map((r) => ({
        id: r.id,
        name: r.name,
        description: r.description,
        bookCount: Number(r.book_count),
      })),
    });
  });

  router.get('/brands', async (req, res) => {
    const { categoryId } = parse(z.object({ categoryId: z.coerce.number().int().positive().optional() }), req.query);
    const params = [];
    let where = '';
    if (categoryId) {
      params.push(categoryId);
      where = 'WHERE b.category_id = $1';
    }
    const { rows } = await pool.query(
      `SELECT br.id, br.name, COUNT(b.id)::int AS book_count
       FROM brands br JOIN books b ON b.brand_id = br.id ${where}
       GROUP BY br.id, br.name ORDER BY br.name`,
      params,
    );
    res.json({ brands: rows.map((r) => ({ id: r.id, name: r.name, bookCount: Number(r.book_count) })) });
  });

  router.get('/books', async (req, res) => {
    const { categoryId, brandId, q } = parse(listSchema, req.query);
    const where = [];
    const params = [];
    if (categoryId) {
      params.push(categoryId);
      where.push(`b.category_id = $${params.length}`);
    }
    if (brandId) {
      params.push(brandId);
      where.push(`b.brand_id = $${params.length}`);
    }
    if (q) {
      // Escape LIKE wildcards in user input; the value itself is always parameterized.
      const term = `%${q.toLowerCase().replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
      params.push(term);
      where.push(`(LOWER(b.title) LIKE $${params.length} OR LOWER(b.author) LIKE $${params.length})`);
    }
    const sql = `${BOOK_SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY b.title LIMIT 100`;
    const { rows } = await pool.query(sql, params);
    res.json({ books: rows.map(serializeBook) });
  });

  router.get('/books/:id', async (req, res) => {
    const id = parseId(req.params.id);
    const { rows } = await pool.query(`${BOOK_SELECT} WHERE b.id = $1`, [id]);
    if (!rows[0]) throw notFound('Book not found');
    const book = serializeBook(rows[0]);

    // Related products: same category or same brand, same-category + same-brand first.
    const related = await pool.query(
      `${BOOK_SELECT} WHERE b.id <> $1 AND (b.category_id = $2 OR b.brand_id = $3) LIMIT 50`,
      [id, rows[0].category_id, rows[0].brand_id],
    );
    const score = (r) => (r.category_id === rows[0].category_id ? 2 : 0) + (r.brand_id === rows[0].brand_id ? 1 : 0);
    const relatedBooks = related.rows
      .sort((a, b) => score(b) - score(a) || a.title.localeCompare(b.title))
      .slice(0, 4)
      .map(serializeBook);
    res.json({ book, related: relatedBooks });
  });

  return router;
}
