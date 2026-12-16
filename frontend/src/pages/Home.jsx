import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import BookCard from '../components/BookCard.jsx';
import { Feedback, useAddToCart } from '../components/useAddToCart.jsx';

export default function Home() {
  const [categories, setCategories] = useState([]);
  const [books, setBooks] = useState([]);
  const [error, setError] = useState('');
  const { add, message, error: addError, busy } = useAddToCart();

  useEffect(() => {
    Promise.all([api.categories(), api.books()])
      .then(([c, b]) => {
        setCategories(c.categories);
        setBooks(b.books.filter((x) => x.inStock).slice(0, 8));
      })
      .catch((e) => setError(e.message));
  }, []);

  return (
    <>
      <section className="hero">
        <h1>Find your next favourite book</h1>
        <p>Browse by category, pick a brand, and get a delivery date before you buy.</p>
        <Link className="button" to="/catalogue">Browse the catalogue</Link>
      </section>

      {error && <p className="notice danger" role="alert">{error}</p>}
      <Feedback message={message} error={addError} />

      <section aria-labelledby="cats">
        <h2 id="cats">Shop by category</h2>
        <ul className="chips">
          {categories.map((c) => (
            <li key={c.id}>
              <Link to={`/catalogue?categoryId=${c.id}`}>{c.name} ({c.bookCount})</Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="avail">
        <h2 id="avail">Available now</h2>
        <div className="grid">
          {books.map((b) => (
            <BookCard key={b.id} book={b} onAdd={add} adding={busy} />
          ))}
        </div>
      </section>
    </>
  );
}
