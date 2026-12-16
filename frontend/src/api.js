export class ApiError extends Error {
  constructor(status, message, code, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function request(method, path, body) {
  const headers = { Accept: 'application/json' };
  if (method !== 'GET') headers['X-Requested-With'] = 'bookstore-web';
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers,
      credentials: 'same-origin',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'Unable to reach the server. Please try again.', 'NETWORK');
  }
  if (res.status === 204) return null;
  let data = null;
  try {
    data = await res.json();
  } catch {
    // non-JSON response
  }
  if (!res.ok) {
    const e = data?.error;
    throw new ApiError(res.status, e?.message || 'Something went wrong', e?.code, e?.details);
  }
  return data;
}

const qs = (params) => {
  const s = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== ''));
  return s.toString() ? `?${s}` : '';
};

export const api = {
  register: (b) => request('POST', '/auth/register', b),
  login: (b) => request('POST', '/auth/login', b),
  logout: () => request('POST', '/auth/logout'),
  me: () => request('GET', '/auth/me'),
  categories: () => request('GET', '/categories'),
  brands: (categoryId) => request('GET', `/brands${qs({ categoryId })}`),
  books: (params = {}) => request('GET', `/books${qs(params)}`),
  book: (id) => request('GET', `/books/${id}`),
  cart: () => request('GET', '/cart'),
  addToCart: (bookId, quantity = 1) => request('POST', '/cart/items', { bookId, quantity }),
  setQuantity: (bookId, quantity) => request('PUT', `/cart/items/${bookId}`, { quantity }),
  removeFromCart: (bookId) => request('DELETE', `/cart/items/${bookId}`),
  addresses: () => request('GET', '/addresses'),
  addAddress: (b) => request('POST', '/addresses', b),
  checkout: (b) => request('POST', '/orders/checkout', b),
  orders: () => request('GET', '/orders'),
  cancelOrder: (id) => request('POST', `/orders/${id}/cancel`),
  buyAgain: (id) => request('POST', `/orders/${id}/buy-again`),
  giftPoints: () => request('GET', '/gift-points'),
};
