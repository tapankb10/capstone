import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { money, shortDate } from '../format.js';

export default function Confirmation() {
  const { id } = useParams();
  const location = useLocation();
  const [order, setOrder] = useState(location.state?.order ?? null);
  const [error, setError] = useState('');
  const message = location.state?.message ?? `Order #${id}`;

  useEffect(() => {
    if (order) return;
    api
      .orders()
      .then((r) => {
        const found = r.orders.find((o) => String(o.id) === id);
        if (found) setOrder(found);
        else setError('Order not found.');
      })
      .catch((e) => setError(e.message));
  }, [id, order]);

  if (error) return <p className="notice danger" role="alert">{error}</p>;
  if (!order) return <p className="muted" role="status">Loading...</p>;

  return (
    <section className="narrow">
      <h1>Thank you for your purchase!</h1>
      <p className="notice success" role="status">{message}</p>
      <dl className="details">
        <dt>Order number</dt><dd>#{order.id}</dd>
        <dt>Payment</dt><dd>{order.payment?.method.replace('_', ' ')} - {order.payment?.status} ({order.payment?.transactionRef})</dd>
        <dt>Total paid</dt><dd>{money(order.totalCents)}</dd>
        {order.pointsRedeemed > 0 && (<><dt>Points redeemed</dt><dd>{order.pointsRedeemed}</dd></>)}
        <dt>Points earned</dt><dd>{order.pointsEarned}</dd>
        <dt>Tentative delivery</dt><dd>{shortDate(order.estimatedDelivery)}</dd>
        <dt>Delivering to</dt><dd>{order.shippingAddress}</dd>
      </dl>
      <p className="muted">You can cancel this order within 48 hours from <Link to="/orders">My orders</Link>.</p>
      <Link className="button" to="/catalogue">Continue shopping</Link>
    </section>
  );
}
