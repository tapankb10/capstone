import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './AuthContext.jsx';
import Home from './pages/Home.jsx';
import Login from './pages/Login.jsx';
import Catalogue from './pages/Catalogue.jsx';
import BookDetail from './pages/BookDetail.jsx';
import Cart from './pages/Cart.jsx';
import Checkout from './pages/Checkout.jsx';
import Confirmation from './pages/Confirmation.jsx';
import Orders from './pages/Orders.jsx';

function RequireAuth({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <p className="muted" role="status">Loading...</p>;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
}

function Header() {
  const { user, cartCount, logout } = useAuth();
  const navigate = useNavigate();
  return (
    <header className="site-header">
      <Link to="/" className="brand">Online Book Bazaar</Link>
      <nav aria-label="Main">
        <NavLink to="/catalogue">Catalogue</NavLink>
        {user && <NavLink to="/orders">My orders</NavLink>}
        <NavLink to="/cart">Basket ({cartCount})</NavLink>
        {user ? (
          <>
            <span className="user-chip" data-testid="user-chip">
              {user.fullName} · {user.giftPoints} pts
            </span>
            <button
              type="button"
              className="link-button"
              onClick={async () => {
                await logout();
                navigate('/');
              }}
            >
              Log out
            </button>
          </>
        ) : (
          <NavLink to="/login">Log in</NavLink>
        )}
      </nav>
    </header>
  );
}

export default function App() {
  return (
    <>
      <Header />
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/catalogue" element={<Catalogue />} />
          <Route path="/books/:id" element={<BookDetail />} />
          <Route path="/cart" element={<RequireAuth><Cart /></RequireAuth>} />
          <Route path="/checkout" element={<RequireAuth><Checkout /></RequireAuth>} />
          <Route path="/confirmation/:id" element={<RequireAuth><Confirmation /></RequireAuth>} />
          <Route path="/orders" element={<RequireAuth><Orders /></RequireAuth>} />
          <Route path="*" element={<p>Page not found. <Link to="/">Go home</Link></p>} />
        </Routes>
      </main>
      <footer className="site-footer">Online Book Bazaar - Capstone demo book store. Payments are simulated.</footer>
    </>
  );
}
