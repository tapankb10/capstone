-- Online Bookstore schema (PostgreSQL). Money is stored as integer cents.

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  full_name     VARCHAR(120) NOT NULL,
  gift_points   INTEGER NOT NULL DEFAULT 0 CHECK (gift_points >= 0),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS categories (
  id          SERIAL PRIMARY KEY,
  name        VARCHAR(80) NOT NULL UNIQUE,
  description VARCHAR(255) NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS brands (
  id   SERIAL PRIMARY KEY,
  name VARCHAR(80) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS books (
  id            SERIAL PRIMARY KEY,
  title         VARCHAR(200) NOT NULL,
  author        VARCHAR(120) NOT NULL,
  isbn          VARCHAR(20) NOT NULL UNIQUE,
  description   TEXT NOT NULL DEFAULT '',
  price_cents   INTEGER NOT NULL CHECK (price_cents >= 0),
  stock         INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  delivery_days INTEGER NOT NULL DEFAULT 3 CHECK (delivery_days >= 0),
  category_id   INTEGER NOT NULL REFERENCES categories (id),
  brand_id      INTEGER NOT NULL REFERENCES brands (id),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_books_category ON books (category_id);
CREATE INDEX IF NOT EXISTS idx_books_brand ON books (brand_id);

CREATE TABLE IF NOT EXISTS cart_items (
  user_id  INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  book_id  INTEGER NOT NULL REFERENCES books (id),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  PRIMARY KEY (user_id, book_id)
);

CREATE TABLE IF NOT EXISTS addresses (
  id          SERIAL PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  label       VARCHAR(40) NOT NULL,
  line1       VARCHAR(150) NOT NULL,
  line2       VARCHAR(150) NOT NULL DEFAULT '',
  city        VARCHAR(80) NOT NULL,
  state       VARCHAR(80) NOT NULL,
  postal_code VARCHAR(15) NOT NULL,
  country     VARCHAR(60) NOT NULL,
  phone       VARCHAR(20) NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_addresses_user ON addresses (user_id);

CREATE TABLE IF NOT EXISTS orders (
  id                 SERIAL PRIMARY KEY,
  user_id            INTEGER NOT NULL REFERENCES users (id),
  status             VARCHAR(12) NOT NULL CHECK (status IN ('PLACED', 'CANCELLED')),
  shipping_address   TEXT NOT NULL,
  subtotal_cents     INTEGER NOT NULL CHECK (subtotal_cents >= 0),
  points_redeemed    INTEGER NOT NULL DEFAULT 0 CHECK (points_redeemed >= 0),
  discount_cents     INTEGER NOT NULL DEFAULT 0 CHECK (discount_cents >= 0),
  total_cents        INTEGER NOT NULL CHECK (total_cents >= 0),
  points_earned      INTEGER NOT NULL DEFAULT 0 CHECK (points_earned >= 0),
  estimated_delivery DATE NOT NULL,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  cancelled_at       TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders (user_id, created_at);

CREATE TABLE IF NOT EXISTS order_items (
  id               SERIAL PRIMARY KEY,
  order_id         INTEGER NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  book_id          INTEGER NOT NULL REFERENCES books (id),
  title            VARCHAR(200) NOT NULL,
  unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents >= 0),
  quantity         INTEGER NOT NULL CHECK (quantity > 0)
);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items (order_id);

CREATE TABLE IF NOT EXISTS payments (
  id              SERIAL PRIMARY KEY,
  order_id        INTEGER NOT NULL UNIQUE REFERENCES orders (id) ON DELETE CASCADE,
  method          VARCHAR(20) NOT NULL CHECK (method IN ('CARD', 'UPI', 'NET_BANKING', 'GIFT_POINTS')),
  status          VARCHAR(12) NOT NULL CHECK (status IN ('SUCCESS', 'REFUNDED')),
  amount_cents    INTEGER NOT NULL CHECK (amount_cents >= 0),
  transaction_ref VARCHAR(40) NOT NULL UNIQUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS gift_point_transactions (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  order_id   INTEGER REFERENCES orders (id),
  points     INTEGER NOT NULL,
  reason     VARCHAR(30) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_gpt_user ON gift_point_transactions (user_id);
