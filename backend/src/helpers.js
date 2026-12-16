// Shared helpers and row serializers. Money is always integer cents.

export const MAX_QTY_PER_LINE = 10;
export const CANCEL_WINDOW_MS = 48 * 60 * 60 * 1000;
export const POINT_VALUE_CENTS = 1; // 1 gift point = 1 cent
export const POINTS_EARNED_PER_UNIT = 1; // earn 1 point per whole currency unit paid

export function addDays(days, from = new Date()) {
  const d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()));
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** DATE columns may arrive as string (pg) or Date (other drivers). */
export function dateOnly(value) {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

export const BOOK_SELECT = `
  SELECT b.id, b.title, b.author, b.isbn, b.description, b.price_cents, b.stock, b.delivery_days,
         b.category_id, c.name AS category_name, b.brand_id, br.name AS brand_name
  FROM books b
  JOIN categories c ON c.id = b.category_id
  JOIN brands br ON br.id = b.brand_id`;

export function serializeBook(row) {
  return {
    id: row.id,
    title: row.title,
    author: row.author,
    isbn: row.isbn,
    description: row.description,
    priceCents: row.price_cents,
    stock: row.stock,
    inStock: row.stock > 0,
    category: { id: row.category_id, name: row.category_name },
    brand: { id: row.brand_id, name: row.brand_name },
    deliveryDays: row.delivery_days,
    estimatedDelivery: addDays(row.delivery_days),
  };
}

export function formatAddress(a) {
  return [a.line1, a.line2, a.city, `${a.state} ${a.postal_code}`, a.country]
    .filter((p) => p && String(p).trim())
    .join(', ') + ` | Phone: ${a.phone}`;
}

export function serializeAddress(row) {
  return {
    id: row.id,
    label: row.label,
    line1: row.line1,
    line2: row.line2,
    city: row.city,
    state: row.state,
    postalCode: row.postal_code,
    country: row.country,
    phone: row.phone,
  };
}
