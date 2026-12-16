import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [cartCount, setCartCount] = useState(0);

  useEffect(() => {
    let active = true;
    api
      .me()
      .then((r) => active && setUser(r.user))
      .catch(() => {})
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!user) {
      setCartCount(0);
      return;
    }
    api
      .cart()
      .then((c) => setCartCount(c.itemCount))
      .catch(() => {});
  }, [user]);

  const login = useCallback(async (body) => setUser((await api.login(body)).user), []);
  const register = useCallback(async (body) => setUser((await api.register(body)).user), []);
  const logout = useCallback(async () => {
    await api.logout().catch(() => {});
    setUser(null);
  }, []);
  const refreshUser = useCallback(async () => setUser((await api.me()).user), []);

  const value = useMemo(
    () => ({ user, loading, cartCount, setCartCount, login, register, logout, refreshUser }),
    [user, loading, cartCount, login, register, logout, refreshUser],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
