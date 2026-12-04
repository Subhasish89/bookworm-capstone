const BASE = '/api';

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function request(method, path, body) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    credentials: 'same-origin',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? 'Request failed');
  return data;
}

export const api = {
  me: () => request('GET', '/auth/me'),
  login: (email, password) => request('POST', '/auth/login', { email, password }),
  register: (fullName, email, password) => request('POST', '/auth/register', { fullName, email, password }),
  logout: () => request('POST', '/auth/logout'),

  home: () => request('GET', '/books/home'),
  categories: () => request('GET', '/categories'),
  brands: () => request('GET', '/brands'),
  books: (params = {}) => {
    const query = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null));
    return request('GET', `/books?${query}`);
  },
  book: (id) => request('GET', `/books/${id}`),
  addReview: (id, rating, text) => request('POST', `/books/${id}/reviews`, { rating, text }),
  recommendations: () => request('GET', '/recommendations'),

  cart: () => request('GET', '/cart'),
  addToCart: (bookId, quantity = 1) => request('POST', '/cart/items', { bookId, quantity }),
  updateCartItem: (bookId, quantity) => request('PATCH', `/cart/items/${bookId}`, { quantity }),
  removeCartItem: (bookId) => request('DELETE', `/cart/items/${bookId}`),

  wishlist: () => request('GET', '/wishlist'),
  addToWishlist: (bookId) => request('PUT', `/wishlist/${bookId}`),
  removeFromWishlist: (bookId) => request('DELETE', `/wishlist/${bookId}`),

  addresses: () => request('GET', '/addresses'),
  quote: (payload) => request('POST', '/checkout/quote', payload),
  addAddress: (address) => request('POST', '/addresses', address),
  checkout: (payload) => request('POST', '/checkout', payload),
  pay: (orderId, method, details) => request('POST', `/orders/${orderId}/payments`, { method, details }),

  orders: () => request('GET', '/orders'),
  order: (orderId) => request('GET', `/orders/${orderId}`),
  cancelOrder: (orderId) => request('POST', `/orders/${orderId}/cancel`),
  buyAgain: (orderId) => request('POST', `/orders/${orderId}/buy-again`),
};

export const formatINR = (amount) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(amount);

export const formatDate = (iso) =>
  new Date(iso).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
