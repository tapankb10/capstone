import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { money, shortDate } from '../format.js';
import BookCard from '../components/BookCard.jsx';
import { Feedback, useAddToCart } from '../components/useAddToCart.jsx';

export default function BookDetail() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const { add, message, error: addError, busy } = useAddToCart();

  useEffect(() => {
    let active = true;
    setData(null);
    setError('');
    api
      .book(id)
      .then((r) => active && setData(r))
      .catch((e) => active && setError(e.status === 404 || e.status === 400 ? 'Book not found.' : e.message));
    return () => {
      active = false;
    };
  }, [id]);

  if (error) return <p className="notice danger" role="alert">{error} <Link to="/catalogue">Back to catalogue</Link></p>;
  if (!data) return <p className="muted" role="status">Loading...</p>;
  const { book, related } = data;

  return (
    <>
      <p><Link to={`/catalogue?categoryId=${book.category.id}`}>&larr; {book.category.name}</Link></p>
      <article className="detail">
        <div className="cover large" aria-hidden="true">{book.title.slice(0, 1)}</div>
        <div>
          <h1>{book.title}</h1>
          <p className="muted">by {book.author}</p>
          <p className="muted small">{book.brand.name} · {book.category.name} · ISBN {book.isbn}</p>
          <p>{book.description}</p>
          <p className="price big">{money(book.priceCents)}</p>
          {book.inStock ? (
            <p className="delivery">Tentative delivery: <strong>{shortDate(book.estimatedDelivery)}</strong> ({book.stock} in stock)</p>
          ) : (
            <p className="error-text">Currently out of stock</p>
          )}
          <Feedback message={message} error={addError} />
          <button type="button" disabled={!book.inStock || busy} onClick={() => add(book)}>
            Add to basket
          </button>
        </div>
      </article>

      {related.length > 0 && (
        <section aria-labelledby="related">
          <h2 id="related">Related books</h2>
          <div className="grid">
            {related.map((b) => (
              <BookCard key={b.id} book={b} onAdd={add} adding={busy} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
