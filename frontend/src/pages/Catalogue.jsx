import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import BookCard from '../components/BookCard.jsx';
import { Feedback, useAddToCart } from '../components/useAddToCart.jsx';

export default function Catalogue() {
  const [params, setParams] = useSearchParams();
  const categoryId = params.get('categoryId') || '';
  const brandId = params.get('brandId') || '';
  const q = params.get('q') || '';
  const [search, setSearch] = useState(q);
  const [categories, setCategories] = useState([]);
  const [brands, setBrands] = useState([]);
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const { add, message, error: addError, busy } = useAddToCart();

  const update = (changes) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next);
  };

  useEffect(() => {
    api.categories().then((r) => setCategories(r.categories)).catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    api.brands(categoryId).then((r) => setBrands(r.brands)).catch((e) => setError(e.message));
  }, [categoryId]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .books({ categoryId, brandId, q })
      .then((r) => active && (setBooks(r.books), setError('')))
      .catch((e) => active && setError(e.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [categoryId, brandId, q]);

  return (
    <>
      <h1>Catalogue</h1>
      <form
        role="search"
        className="toolbar"
        onSubmit={(e) => {
          e.preventDefault();
          update({ q: search.trim() });
        }}
      >
        <label className="inline">
          Search
          <input value={search} onChange={(e) => setSearch(e.target.value)} maxLength={100} placeholder="Title or author" />
        </label>
        <button type="submit">Search</button>
      </form>

      <div className="layout">
        <aside aria-label="Filters">
          <h2>Category</h2>
          <ul className="filter-list">
            <li>
              <button type="button" className={!categoryId ? 'active' : ''} aria-pressed={!categoryId} onClick={() => update({ categoryId: '', brandId: '' })}>
                All categories
              </button>
            </li>
            {categories.map((c) => (
              <li key={c.id}>
                <button type="button" className={String(c.id) === categoryId ? 'active' : ''} aria-pressed={String(c.id) === categoryId} onClick={() => update({ categoryId: String(c.id), brandId: '' })}>
                  {c.name} ({c.bookCount})
                </button>
              </li>
            ))}
          </ul>
          <h2>Brand</h2>
          <ul className="filter-list">
            <li>
              <button type="button" className={!brandId ? 'active' : ''} aria-pressed={!brandId} onClick={() => update({ brandId: '' })}>
                All brands
              </button>
            </li>
            {brands.map((b) => (
              <li key={b.id}>
                <button type="button" className={String(b.id) === brandId ? 'active' : ''} aria-pressed={String(b.id) === brandId} onClick={() => update({ brandId: String(b.id) })}>
                  {b.name} ({b.bookCount})
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <section aria-live="polite">
          <Feedback message={message} error={addError} />
          {error && <p className="notice danger" role="alert">{error}</p>}
          {loading ? (
            <p className="muted">Loading books...</p>
          ) : books.length === 0 ? (
            <p>No books match your filters.</p>
          ) : (
            <div className="grid">
              {books.map((b) => (
                <BookCard key={b.id} book={b} onAdd={add} adding={busy} />
              ))}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
