import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { money, shortDate } from '../format.js';
import BookCard from '../components/BookCard.jsx';

export default function Cart() {
  const { setCartCount } = useAuth();
  const [cart, setCart] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const reload = useCallback(async () => {
    try {
      const c = await api.cart();
      setCart(c);
      setCartCount(c.itemCount);
    } catch (e) {
      setError(e.message);
    }
  }, [setCartCount]);

  useEffect(() => {
    reload();
  }, [reload]);

  async function run(action, success) {
    setError('');
    setMessage('');
    try {
      await action();
      await reload();
      if (success) setMessage(success);
    } catch (e) {
      setError(e.message);
    }
  }

  if (!cart) return error ? <p className="notice danger" role="alert">{error}</p> : <p className="muted" role="status">Loading...</p>;
  const empty = cart.items.length === 0;
  const blocked = cart.items.some((i) => !i.available);

  return (
    <>
      <h1>Your basket</h1>
      {error && <p className="notice danger" role="alert">{error}</p>}
      {message && <p className="notice success" role="status">{message}</p>}
      {empty ? (
        <p>Your basket is empty. <Link to="/catalogue">Browse books</Link></p>
      ) : (
        <>
          <table className="table">
            <caption className="sr-only">Basket items</caption>
            <thead>
              <tr><th>Book</th><th>Price</th><th>Quantity</th><th>Total</th><th><span className="sr-only">Actions</span></th></tr>
            </thead>
            <tbody>
              {cart.items.map((i) => (
                <tr key={i.bookId}>
                  <td>
                    <Link to={`/books/${i.bookId}`}>{i.title}</Link>
                    <div className="muted small">Delivery by {shortDate(i.estimatedDelivery)}</div>
                    {!i.available && <div className="error-text small">Only {i.stock} left in stock</div>}
                  </td>
                  <td>{money(i.unitPriceCents)}</td>
                  <td>
                    <select
                      aria-label={`Quantity for ${i.title}`}
                      value={i.quantity}
                      onChange={(e) => run(() => api.setQuantity(i.bookId, Number(e.target.value)))}
                    >
                      {Array.from({ length: 10 }, (_, n) => n + 1).map((n) => (
                        <option key={n} value={n}>{n}</option>
                      ))}
                    </select>
                  </td>
                  <td>{money(i.lineTotalCents)}</td>
                  <td>
                    <button type="button" className="secondary" onClick={() => run(() => api.removeFromCart(i.bookId), `Removed "${i.title}".`)}>
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="summary">
            <p>Subtotal ({cart.itemCount} items): <strong>{money(cart.subtotalCents)}</strong></p>
            <p className="muted small">Estimated delivery: {shortDate(cart.estimatedDelivery)}</p>
            {blocked ? (
              <p className="error-text">Reduce quantities of unavailable items to continue.</p>
            ) : (
              <Link className="button" to="/checkout">Proceed to checkout</Link>
            )}
          </div>
        </>
      )}

      {cart.recommendations?.books.length > 0 && (
        <section aria-labelledby="rec">
          <h2 id="rec">
            {cart.recommendations.basis === 'order-history' ? 'Recommended based on your order history' : 'You may also like'}
          </h2>
          <div className="grid">
            {cart.recommendations.books.map((b) => (
              <BookCard
                key={b.id}
                book={b}
                onAdd={(book) => run(() => api.addToCart(book.id), `"${book.title}" was added to your basket.`)}
              />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
