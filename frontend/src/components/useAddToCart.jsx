import { useCallback, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';

/** Shared "add to basket" behaviour: redirects guests to login, tracks count and feedback. */
export function useAddToCart() {
  const { user, setCartCount } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const add = useCallback(
    async (book, quantity = 1) => {
      setMessage('');
      setError('');
      if (!user) {
        navigate('/login', { state: { from: location.pathname + location.search } });
        return;
      }
      setBusy(true);
      try {
        const cart = await api.addToCart(book.id, quantity);
        setCartCount(cart.itemCount);
        setMessage(`"${book.title}" was added to your basket.`);
      } catch (e) {
        setError(e.message);
      } finally {
        setBusy(false);
      }
    },
    [user, navigate, location, setCartCount],
  );
  return { add, message, error, busy };
}

export function Feedback({ message, error }) {
  return (
    <>
      {message && <p className="notice success" role="status">{message}</p>}
      {error && <p className="notice danger" role="alert">{error}</p>}
    </>
  );
}
