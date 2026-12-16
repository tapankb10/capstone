import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext.jsx';

export default function Login() {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ email: '', password: '', fullName: '' });
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const isRegister = mode === 'register';

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setError('');
    setFieldErrors({});
    setBusy(true);
    try {
      if (isRegister) await register(form);
      else await login({ email: form.email, password: form.password });
      navigate(location.state?.from || '/orders', { replace: true });
    } catch (err) {
      setError(err.message);
      if (err.details) setFieldErrors(Object.fromEntries(err.details.map((d) => [d.path, d.message])));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="narrow">
      <h1>{isRegister ? 'Create your account' : 'Log in'}</h1>
      <form onSubmit={submit} noValidate>
        {isRegister && (
          <label>
            Full name
            <input value={form.fullName} onChange={set('fullName')} autoComplete="name" required maxLength={120} />
            {fieldErrors.fullName && <span className="error-text">{fieldErrors.fullName}</span>}
          </label>
        )}
        <label>
          Email
          <input type="email" value={form.email} onChange={set('email')} autoComplete="email" required maxLength={255} />
          {fieldErrors.email && <span className="error-text">{fieldErrors.email}</span>}
        </label>
        <label>
          Password
          <input
            type="password"
            value={form.password}
            onChange={set('password')}
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            required
            maxLength={72}
          />
          {isRegister && <span className="muted small">At least 10 characters.</span>}
          {fieldErrors.password && <span className="error-text">{fieldErrors.password}</span>}
        </label>
        {error && <p className="notice danger" role="alert">{error}</p>}
        <button type="submit" disabled={busy}>{isRegister ? 'Register' : 'Log in'}</button>
      </form>
      <p>
        {isRegister ? 'Already have an account?' : 'New here?'}{' '}
        <button type="button" className="link-button" onClick={() => { setMode(isRegister ? 'login' : 'register'); setError(''); setFieldErrors({}); }}>
          {isRegister ? 'Log in' : 'Create an account'}
        </button>
      </p>
    </section>
  );
}
