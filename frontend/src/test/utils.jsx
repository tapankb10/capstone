import { vi } from 'vitest';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '../App.jsx';
import { AuthProvider } from '../AuthContext.jsx';

export const user = { id: 1, email: 'demo@bookstore.example', fullName: 'Demo Reader', giftPoints: 250 };

export const book = (over = {}) => ({
  id: 1,
  title: 'Practical Distributed Systems',
  author: 'Wei Zhang',
  isbn: '978-1-00000-011-0',
  description: 'Design patterns for reliable services.',
  priceCents: 3999,
  stock: 10,
  inStock: true,
  category: { id: 3, name: 'Science & Technology' },
  brand: { id: 7, name: 'Granite & Co.' },
  deliveryDays: 2,
  estimatedDelivery: '2030-01-15',
  ...over,
});

const json = (status, body) =>
  Promise.resolve({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) });

/**
 * Installs a fetch mock. `routes` maps "METHOD /path" (path without /api and query) to a body,
 * a [status, body] tuple, or a function(request) returning either.
 */
export function mockApi(routes) {
  const calls = [];
  globalThis.fetch = vi.fn((url, init = {}) => {
    const method = init.method || 'GET';
    const path = String(url).replace(/^\/api/, '').split('?')[0];
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ method, path, body, headers: init.headers });
    const handler = routes[`${method} ${path}`];
    if (handler === undefined) return json(404, { error: { code: 'NOT_FOUND', message: `No mock for ${method} ${path}` } });
    const result = typeof handler === 'function' ? handler({ body, url }) : handler;
    return Array.isArray(result) ? json(result[0], result[1]) : json(200, result);
  });
  return calls;
}

export function renderApp(route = '/') {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  );
}

export const unauthenticated = { 'GET /auth/me': [401, { error: { code: 'UNAUTHORIZED', message: 'Authentication required' } }] };
export const authenticated = { 'GET /auth/me': { user } };
