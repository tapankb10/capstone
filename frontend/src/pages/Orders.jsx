import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { dateTime, money, shortDate } from '../format.js';

export default function Orders() {
  const navigate = useNavigate();
  const { setCartCount, refreshUser } = useAuth();
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(() => api.orders().then((r) => setOrders(r.orders)).catch((e) => setError(e.message)), []);
  useEffect(() => {
    load();
  }, [load]);

  async function cancel(order) {
    if (!window.confirm(`Cancel order #${order.id}? Your payment will be refunded.`)) return;
    setError('');
    setMessage('');
    try {
      const res = await api.cancelOrder(order.id);
      setMessage(res.message);
      await Promise.all([load(), refreshUser().catch(() => {})]);
    } catch (e) {
      setError(e.message);
      load();
    }
  }

  async function buyAgain(order) {
    setError('');
    setMessage('');
    try {
      const res = await api.buyAgain(order.id);
      setCartCount(res.cart.itemCount);
      if (res.skipped.length > 0) {
        setMessage(`Added ${res.added.length} item(s). Unavailable: ${res.skipped.map((s) => s.title).join(', ')}.`);
      } else {
        navigate('/cart');
      }
    } catch (e) {
      setError(e.message);
    }
  }

  if (!orders) return error ? <p className="notice danger" role="alert">{error}</p> : <p className="muted" role="status">Loading...</p>;

  return (
    <>
      <h1>My orders</h1>
      {error && <p className="notice danger" role="alert">{error}</p>}
      {message && <p className="notice success" role="status">{message}</p>}
      {orders.length === 0 ? (
        <p>You have not placed any orders yet. <Link to="/catalogue">Browse books</Link></p>
      ) : (
        orders.map((o) => (
          <article key={o.id} className="card order" aria-label={`Order ${o.id}`}>
            <header className="row between">
              <h2>Order #{o.id}</h2>
              <span className={`badge ${o.status === 'CANCELLED' ? 'danger' : 'ok'}`}>{o.status}</span>
            </header>
            <p className="muted small">Placed {dateTime(o.createdAt)} · Total {money(o.totalCents)}
              {o.status === 'PLACED' && ` · Delivery by ${shortDate(o.estimatedDelivery)}`}</p>
            <ul>
              {o.items.map((i) => (
                <li key={i.bookId}>{i.quantity} x <Link to={`/books/${i.bookId}`}>{i.title}</Link> - {money(i.lineTotalCents)}</li>
              ))}
            </ul>
            <div className="row">
              <button type="button" onClick={() => buyAgain(o)}>Buy it again</button>
              {o.cancellable && (
                <button type="button" className="secondary" onClick={() => cancel(o)}>Cancel order</button>
              )}
              {o.cancellable && <span className="muted small">Cancel until {dateTime(o.cancellableUntil)}</span>}
              {o.status === 'PLACED' && !o.cancellable && <span className="muted small">Cancellation window (48 hrs) has passed</span>}
            </div>
          </article>
        ))
      )}
    </>
  );
}
