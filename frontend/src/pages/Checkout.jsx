import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { money, shortDate } from '../format.js';

const METHODS = [
  { value: 'CARD', label: 'Credit / debit card' },
  { value: 'UPI', label: 'UPI' },
  { value: 'NET_BANKING', label: 'Net banking' },
];
const emptyAddress = { label: '', line1: '', line2: '', city: '', state: '', postalCode: '', country: '', phone: '' };

export default function Checkout() {
  const navigate = useNavigate();
  const { setCartCount, refreshUser } = useAuth();
  const [cart, setCart] = useState(null);
  const [addresses, setAddresses] = useState([]);
  const [points, setPoints] = useState(0);
  const [addressId, setAddressId] = useState('');
  const [method, setMethod] = useState('CARD');
  const [redeem, setRedeem] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [newAddress, setNewAddress] = useState(emptyAddress);
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([api.cart(), api.addresses(), api.giftPoints()])
      .then(([c, a, g]) => {
        setCart(c);
        setAddresses(a.addresses);
        setPoints(g.balance);
        if (a.addresses[0]) setAddressId(String(a.addresses[0].id));
        else setShowForm(true);
      })
      .catch((e) => setError(e.message));
  }, []);

  if (!cart) return error ? <p className="notice danger" role="alert">{error}</p> : <p className="muted" role="status">Loading...</p>;
  if (cart.items.length === 0) return <p>Your basket is empty. <Link to="/catalogue">Browse books</Link></p>;

  const maxRedeem = Math.min(points, cart.subtotalCents);
  const redeemPoints = redeem ? maxRedeem : 0;
  const total = cart.subtotalCents - redeemPoints;
  const setField = (f) => (e) => setNewAddress((a) => ({ ...a, [f]: e.target.value }));

  async function saveAddress(e) {
    e.preventDefault();
    setError('');
    setFieldErrors({});
    try {
      const { address } = await api.addAddress(newAddress);
      setAddresses((list) => [...list, address]);
      setAddressId(String(address.id));
      setNewAddress(emptyAddress);
      setShowForm(false);
    } catch (err) {
      setError(err.message);
      if (err.details) setFieldErrors(Object.fromEntries(err.details.map((d) => [d.path, d.message])));
    }
  }

  async function pay() {
    setError('');
    setBusy(true);
    try {
      const res = await api.checkout({ addressId: Number(addressId), paymentMethod: method, redeemPoints });
      setCartCount(0);
      await refreshUser().catch(() => {});
      navigate(`/confirmation/${res.order.id}`, { replace: true, state: { message: res.message, order: res.order } });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  const addressFields = [
    ['label', 'Label (e.g. Home)'], ['line1', 'Address line 1'], ['line2', 'Address line 2 (optional)'], ['city', 'City'],
    ['state', 'State'], ['postalCode', 'Postal code'], ['country', 'Country'], ['phone', 'Phone'],
  ];

  return (
    <>
      <h1>Checkout</h1>
      {error && <p className="notice danger" role="alert">{error}</p>}

      <section aria-labelledby="addr">
        <h2 id="addr">1. Delivery address</h2>
        {addresses.length > 0 && (
          <fieldset>
            <legend className="sr-only">Select a delivery address</legend>
            {addresses.map((a) => (
              <label key={a.id} className="radio">
                <input type="radio" name="address" value={a.id} checked={String(a.id) === addressId} onChange={() => setAddressId(String(a.id))} />
                <span><strong>{a.label}</strong> - {a.line1}{a.line2 ? `, ${a.line2}` : ''}, {a.city}, {a.state} {a.postalCode}, {a.country}</span>
              </label>
            ))}
          </fieldset>
        )}
        {!showForm && <button type="button" className="secondary" onClick={() => setShowForm(true)}>Add a new address</button>}
        {showForm && (
          <form onSubmit={saveAddress} className="address-form">
            {addressFields.map(([f, label]) => (
              <label key={f}>
                {label}
                <input value={newAddress[f]} onChange={setField(f)} required={f !== 'line2'} maxLength={150} />
                {fieldErrors[f] && <span className="error-text">{fieldErrors[f]}</span>}
              </label>
            ))}
            <div className="row">
              <button type="submit">Save address</button>
              {addresses.length > 0 && <button type="button" className="secondary" onClick={() => setShowForm(false)}>Cancel</button>}
            </div>
          </form>
        )}
      </section>

      <section aria-labelledby="pay">
        <h2 id="pay">2. Payment</h2>
        <fieldset>
          <legend className="sr-only">Payment method</legend>
          {METHODS.map((m) => (
            <label key={m.value} className="radio">
              <input type="radio" name="method" value={m.value} checked={method === m.value} onChange={() => setMethod(m.value)} />
              <span>{m.label}</span>
            </label>
          ))}
        </fieldset>
        <p className="muted small">Payments are simulated in this demo. No card or bank details are collected.</p>
        <label className="radio">
          <input type="checkbox" checked={redeem} disabled={maxRedeem === 0} onChange={(e) => setRedeem(e.target.checked)} />
          <span>Redeem gift points ({points} available, 1 point = {money(1)})</span>
        </label>
      </section>

      <section aria-labelledby="sum" className="summary">
        <h2 id="sum">3. Review</h2>
        <ul>
          {cart.items.map((i) => (
            <li key={i.bookId}>{i.quantity} x {i.title} - {money(i.lineTotalCents)} (by {shortDate(i.estimatedDelivery)})</li>
          ))}
        </ul>
        <p>Subtotal: {money(cart.subtotalCents)}</p>
        {redeemPoints > 0 && <p>Gift points discount ({redeemPoints} pts): -{money(redeemPoints)}</p>}
        <p className="price big">Total: {money(total)}</p>
        <button type="button" disabled={busy || !addressId} onClick={pay}>
          {busy ? 'Processing...' : `Pay ${money(total)}`}
        </button>
      </section>
    </>
  );
}
