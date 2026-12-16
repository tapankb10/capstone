import { describe, it, expect } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { authenticated, book, mockApi, renderApp, unauthenticated, user } from './utils.jsx';

const categories = { categories: [{ id: 3, name: 'Science & Technology', description: '', bookCount: 2 }, { id: 1, name: 'Fiction', description: '', bookCount: 1 }] };
const brands = { brands: [{ id: 7, name: 'Granite & Co.', bookCount: 1 }] };

describe('login', () => {
  it('logs in and shows the user in the header', async () => {
    const calls = mockApi({
      ...unauthenticated,
      'POST /auth/login': { user },
      'GET /orders': { orders: [] },
      'GET /cart': { items: [], itemCount: 0, subtotalCents: 0, estimatedDelivery: null, recommendations: { basis: 'none', books: [] } },
    });
    renderApp('/login');
    await userEvent.type(await screen.findByLabelText('Email'), 'demo@bookstore.example');
    await userEvent.type(screen.getByLabelText('Password'), 'a-long-password');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByRole('heading', { name: 'My orders' })).toBeInTheDocument();
    expect(screen.getByTestId('user-chip')).toHaveTextContent('Demo Reader · 250 pts');
    const login = calls.find((c) => c.path === '/auth/login');
    expect(login.body).toEqual({ email: 'demo@bookstore.example', password: 'a-long-password' });
    expect(login.headers['X-Requested-With']).toBe('bookstore-web');
  });

  it('shows the server error message on invalid credentials', async () => {
    mockApi({ ...unauthenticated, 'POST /auth/login': [401, { error: { code: 'UNAUTHORIZED', message: 'Invalid email or password' } }] });
    renderApp('/login');
    await userEvent.type(await screen.findByLabelText('Email'), 'a@b.co');
    await userEvent.type(screen.getByLabelText('Password'), 'wrong');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
  });

  it('redirects guests away from protected pages', async () => {
    mockApi(unauthenticated);
    renderApp('/orders');
    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
  });
});

describe('catalogue and book details', () => {
  const catalogueRoutes = {
    'GET /categories': categories,
    'GET /brands': brands,
    'GET /books': ({ url }) => ({
      books: url.includes('categoryId=1') ? [book({ id: 9, title: 'The Last Lighthouse', category: { id: 1, name: 'Fiction' } })] : [book(), book({ id: 2, title: 'Data Structures Unwrapped' })],
    }),
  };

  it('filters books by category and shows tentative delivery dates', async () => {
    mockApi({ ...unauthenticated, ...catalogueRoutes });
    renderApp('/catalogue');
    expect(await screen.findByText('Practical Distributed Systems')).toBeInTheDocument();
    expect(screen.getAllByText(/Delivery by/).length).toBe(2);

    await userEvent.click(screen.getByRole('button', { name: /Fiction \(1\)/ }));
    expect(await screen.findByText('The Last Lighthouse')).toBeInTheDocument();
    expect(screen.queryByText('Practical Distributed Systems')).not.toBeInTheDocument();
  });

  it('sends guests to login when adding to the basket', async () => {
    mockApi({ ...unauthenticated, ...catalogueRoutes });
    renderApp('/catalogue');
    await screen.findByText('Practical Distributed Systems');
    await userEvent.click(screen.getAllByRole('button', { name: 'Add to basket' })[0]);
    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
  });

  it('adds to the basket for a logged-in user and updates the count', async () => {
    const calls = mockApi({
      ...authenticated,
      ...catalogueRoutes,
      'GET /cart': { items: [], itemCount: 0, subtotalCents: 0 },
      'POST /cart/items': [201, { items: [], itemCount: 1, subtotalCents: 3999 }],
    });
    renderApp('/catalogue');
    await screen.findByText('Practical Distributed Systems');
    await userEvent.click(screen.getAllByRole('button', { name: 'Add to basket' })[0]);
    expect(await screen.findByRole('status')).toHaveTextContent('was added to your basket');
    expect(screen.getByRole('link', { name: 'Basket (1)' })).toBeInTheDocument();
    expect(calls.find((c) => c.path === '/cart/items').body).toEqual({ bookId: 1, quantity: 1 });
  });

  it('shows related products on the book page', async () => {
    mockApi({
      ...unauthenticated,
      'GET /books/1': { book: book(), related: [book({ id: 2, title: 'Cloud Native Handbook' })] },
    });
    renderApp('/books/1');
    expect(await screen.findByRole('heading', { name: 'Practical Distributed Systems' })).toBeInTheDocument();
    expect(screen.getByText(/Tentative delivery/)).toBeInTheDocument();
    const related = screen.getByRole('region', { name: 'Related books' });
    expect(within(related).getByText('Cloud Native Handbook')).toBeInTheDocument();
  });

  it('disables add-to-basket for out-of-stock books', async () => {
    mockApi({ ...unauthenticated, 'GET /books/1': { book: book({ stock: 0, inStock: false }), related: [] } });
    renderApp('/books/1');
    expect(await screen.findByText('Currently out of stock')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add to basket' })).toBeDisabled();
  });
});

describe('cart, checkout and confirmation', () => {
  const cart = {
    items: [{ bookId: 1, title: 'Practical Distributed Systems', quantity: 1, unitPriceCents: 3999, lineTotalCents: 3999, stock: 10, available: true, estimatedDelivery: '2030-01-15' }],
    itemCount: 1,
    subtotalCents: 3999,
    estimatedDelivery: '2030-01-15',
    recommendations: { basis: 'order-history', books: [book({ id: 2, title: 'Cloud Native Handbook' })] },
  };

  it('shows the basket with recommendations based on order history', async () => {
    mockApi({ ...authenticated, 'GET /cart': cart });
    renderApp('/cart');
    expect(await screen.findByText('Subtotal (1 items):', { exact: false })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Recommended based on your order history' })).toBeInTheDocument();
    expect(screen.getByText('Cloud Native Handbook')).toBeInTheDocument();
  });

  it('completes checkout with address, payment method and gift points, then confirms', async () => {
    const order = {
      id: 42, status: 'PLACED', totalCents: 3749, pointsRedeemed: 250, pointsEarned: 37, estimatedDelivery: '2030-01-15',
      shippingAddress: '12 Reading Lane, Springfield', payment: { method: 'UPI', status: 'SUCCESS', transactionRef: 'PAY-ABC' },
    };
    const calls = mockApi({
      ...authenticated,
      'GET /cart': cart,
      'GET /addresses': { addresses: [{ id: 5, label: 'Home', line1: '12 Reading Lane', line2: '', city: 'Springfield', state: 'ES', postalCode: '560001', country: 'Exampleland', phone: '+10000000000' }] },
      'GET /gift-points': { balance: 250, transactions: [] },
      'POST /orders/checkout': [201, { order, message: 'Purchase complete! Your order #42 has been confirmed.' }],
    });
    renderApp('/checkout');
    await screen.findByRole('heading', { name: 'Checkout' });
    await userEvent.click(await screen.findByLabelText(/UPI/));
    await userEvent.click(screen.getByLabelText(/Redeem gift points/));
    expect(screen.getByText('Total: $37.49')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Pay $37.49' }));

    expect(await screen.findByRole('heading', { name: 'Thank you for your purchase!' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Purchase complete! Your order #42 has been confirmed.');
    expect(calls.find((c) => c.path === '/orders/checkout').body).toEqual({ addressId: 5, paymentMethod: 'UPI', redeemPoints: 250 });
  });

  it('shows checkout errors from the server and lets the user retry', async () => {
    mockApi({
      ...authenticated,
      'GET /cart': cart,
      'GET /addresses': { addresses: [{ id: 5, label: 'Home', line1: 'x', line2: '', city: 'c', state: 's', postalCode: '1234', country: 'c', phone: '1' }] },
      'GET /gift-points': { balance: 0, transactions: [] },
      'POST /orders/checkout': [409, { error: { code: 'INSUFFICIENT_STOCK', message: '"Practical Distributed Systems" no longer has enough stock' } }],
    });
    renderApp('/checkout');
    await userEvent.click(await screen.findByRole('button', { name: 'Pay $39.99' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('no longer has enough stock');
    expect(screen.getByRole('button', { name: 'Pay $39.99' })).toBeEnabled();
  });
});

describe('order history', () => {
  const placed = (over) => ({
    id: 7, status: 'PLACED', createdAt: '2030-01-01T10:00:00.000Z', totalCents: 3999, estimatedDelivery: '2030-01-05',
    cancellable: true, cancellableUntil: '2030-01-03T10:00:00.000Z',
    items: [{ bookId: 1, title: 'Practical Distributed Systems', quantity: 1, lineTotalCents: 3999 }], ...over,
  });

  it('offers cancel within 48 hours and hides it afterwards', async () => {
    mockApi({
      ...authenticated,
      'GET /cart': { items: [], itemCount: 0 },
      'GET /orders': { orders: [placed({ id: 8 }), placed({ id: 7, cancellable: false })] },
    });
    renderApp('/orders');
    const recent = await screen.findByRole('article', { name: 'Order 8' });
    const old = screen.getByRole('article', { name: 'Order 7' });
    expect(within(recent).getByRole('button', { name: 'Cancel order' })).toBeInTheDocument();
    expect(within(old).queryByRole('button', { name: 'Cancel order' })).not.toBeInTheDocument();
    expect(within(old).getByText(/48 hrs\) has passed/)).toBeInTheDocument();
  });

  it('cancels an order after confirmation and shows the result', async () => {
    window.confirm = () => true;
    let cancelled = false;
    const calls = mockApi({
      ...authenticated,
      'GET /cart': { items: [], itemCount: 0 },
      'GET /orders': () => ({ orders: [placed(cancelled ? { status: 'CANCELLED', cancellable: false } : {})] }),
      'POST /orders/7/cancel': () => {
        cancelled = true;
        return { message: 'Order #7 has been cancelled and your payment refunded.' };
      },
    });
    renderApp('/orders');
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel order' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Order #7 has been cancelled');
    await waitFor(() => expect(screen.getByText('CANCELLED')).toBeInTheDocument());
    expect(calls.some((c) => c.path === '/orders/7/cancel')).toBe(true);
  });

  it('buy it again adds items and opens the basket', async () => {
    mockApi({
      ...authenticated,
      'GET /orders': { orders: [placed({ cancellable: false })] },
      'GET /cart': { items: [], itemCount: 0, subtotalCents: 0, recommendations: { basis: 'none', books: [] } },
      'POST /orders/7/buy-again': { cart: { items: [], itemCount: 1 }, added: [{ bookId: 1, title: 'x' }], skipped: [] },
    });
    renderApp('/orders');
    await userEvent.click(await screen.findByRole('button', { name: 'Buy it again' }));
    expect(await screen.findByRole('heading', { name: 'Your basket' })).toBeInTheDocument();
  });
});
