import { Link } from 'react-router-dom';
import { money, shortDate } from '../format.js';

export default function BookCard({ book, onAdd, adding }) {
  return (
    <article className="card book-card">
      <div className="cover" aria-hidden="true">{book.title.slice(0, 1)}</div>
      <h3><Link to={`/books/${book.id}`}>{book.title}</Link></h3>
      <p className="muted">{book.author}</p>
      <p className="muted small">{book.brand.name} · {book.category.name}</p>
      <p className="price">{money(book.priceCents)}</p>
      {book.inStock ? (
        <p className="small delivery">Delivery by {shortDate(book.estimatedDelivery)}</p>
      ) : (
        <p className="small error-text">Out of stock</p>
      )}
      {onAdd && (
        <button type="button" disabled={!book.inStock || adding} onClick={() => onAdd(book)}>
          Add to basket
        </button>
      )}
    </article>
  );
}
