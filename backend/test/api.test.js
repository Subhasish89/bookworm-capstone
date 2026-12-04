import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

const BASE = process.env.API_URL ?? 'http://127.0.0.1:4000/api';
let cookie;

async function call(method, path, body) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const setCookie = res.headers.get('set-cookie');
  if (setCookie) cookie = setCookie.split(';')[0];
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

before(async () => {
  const login = await call('POST', '/auth/login', { email: 'demo@bookworm.test', password: 'password123' });
  assert.equal(login.status, 200, 'demo login should succeed');
});

test('health endpoint responds', async () => {
  const res = await fetch(`${BASE}/health`);
  assert.equal(res.status, 200);
});

test('home feed returns recommended, bestsellers and new launches', async () => {
  const { status, body } = await call('GET', '/books/home');
  assert.equal(status, 200);
  assert.ok(body.recommended.length > 0);
  assert.ok(body.bestsellers.length > 0);
  assert.ok(body.newLaunches.length > 0);
});

test('catalogue filters by category and sorts by price', async () => {
  const { body } = await call('GET', '/books?category=7&sort=price_asc');
  assert.ok(body.books.length > 0);
  const prices = body.books.map((b) => b.price);
  assert.deepEqual(prices, [...prices].sort((a, b) => a - b));
});

test('search matches title and author', async () => {
  const { body } = await call('GET', '/books?q=focus');
  assert.ok(body.books.some((b) => b.title === 'The Art of Focus'));
});

test('book detail includes category, brand and related books', async () => {
  const { status, body } = await call('GET', '/books/7');
  assert.equal(status, 200);
  assert.equal(body.book.category.name, 'Self-help');
  assert.ok(body.related.every((b) => b.category.id === body.book.category.id && b.id !== 7));
});

test('unknown book returns 404', async () => {
  const { status } = await call('GET', '/books/999999');
  assert.equal(status, 404);
});

test('cart add, update and remove', async () => {
  await call('DELETE', '/cart/items/9');
  const added = await call('POST', '/cart/items', { bookId: 9, quantity: 2 });
  assert.equal(added.status, 201);
  assert.equal(added.body.items.find((i) => i.bookId === 9).quantity, 2);

  const updated = await call('PATCH', '/cart/items/9', { quantity: 3 });
  assert.equal(updated.body.items.find((i) => i.bookId === 9).quantity, 3);

  const removed = await call('DELETE', '/cart/items/9');
  assert.ok(!removed.body.items.some((i) => i.bookId === 9));
});

test('in-stock eBook can be added to cart', async () => {
  const { status } = await call('POST', '/cart/items', { bookId: 8, quantity: 1 });
  assert.equal(status, 201);
});

test('checkout rejects a missing address', async () => {
  const { status } = await call('POST', '/checkout', { giftPoints: 0 });
  assert.equal(status, 400);
});

test('card payment with an invalid card number is rejected', async () => {
  await call('POST', '/cart/items', { bookId: 7, quantity: 1 });
  const checkout = await call('POST', '/checkout', { addressId: 1, giftPoints: 0 });
  assert.equal(checkout.status, 201);
  const orderId = checkout.body.order.id;

  const payment = await call('POST', `/orders/${orderId}/payments`, {
    method: 'CREDIT_CARD',
    details: { cardNumber: '4111111111111112', cardName: 'Demo', cvv: '123', expiry: '12/2099' },
  });
  assert.equal(payment.status, 400);
});

test('full purchase: checkout, pay, see in history, cancel within 48h', async () => {
  await call('DELETE', '/cart/items/7');
  await call('POST', '/cart/items', { bookId: 7, quantity: 1 });

  const checkout = await call('POST', '/checkout', { addressId: 1, giftPoints: 50 });
  assert.equal(checkout.status, 201);
  assert.equal(checkout.body.order.status, 'PENDING_PAYMENT');
  const orderId = checkout.body.order.id;

  const paid = await call('POST', `/orders/${orderId}/payments`, {
    method: 'UPI',
    details: { upiId: 'demo@okbank' },
  });
  assert.equal(paid.status, 200);
  assert.equal(paid.body.order.status, 'CONFIRMED');

  const history = await call('GET', '/orders');
  assert.ok(history.body.orders.some((o) => o.id === orderId));

  const cancelled = await call('POST', `/orders/${orderId}/cancel`);
  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.body.order.status, 'CANCELLED');
});

test('wishlist add, list and remove', async () => {
  await call('DELETE', '/wishlist/10');
  const added = await call('PUT', '/wishlist/10');
  assert.equal(added.status, 200);
  assert.ok(added.body.books.some((b) => b.id === 10));

  const removed = await call('DELETE', '/wishlist/10');
  assert.ok(!removed.body.books.some((b) => b.id === 10));

  const missing = await call('PUT', '/wishlist/999999');
  assert.equal(missing.status, 404);
});

test('catalogue filters by language, format and price band', async () => {
  const hindi = await call('GET', '/books?language=Hindi');
  assert.ok(hindi.body.books.length >= 3);
  assert.ok(hindi.body.books.every((b) => b.language === 'Hindi'));

  const other = await call('GET', '/books?language=Other');
  assert.ok(other.body.books.length > 0);
  assert.ok(other.body.books.every((b) => !['English', 'Hindi', 'Marathi', 'Tamil', 'Telugu', 'Malayalam', 'Bengali'].includes(b.language)));

  const audio = await call('GET', '/books?format=Audiobook');
  assert.ok(audio.body.books.length > 0);

  const band = await call('GET', '/books?minPrice=600&maxPrice=999');
  assert.ok(band.body.books.length > 0);
  assert.ok(band.body.books.every((b) => b.price >= 600 && b.price <= 999));

  const popular = await call('GET', '/books?sort=popularity');
  const sold = popular.body.books.map((b) => b.copiesSold);
  assert.deepEqual(sold, [...sold].sort((a, b) => b - a));
});

test('reviews can be posted and appear on the book', async () => {
  const bad = await call('POST', '/books/7/reviews', { rating: 0, text: 'ok' });
  assert.equal(bad.status, 400);
  const good = await call('POST', '/books/7/reviews', { rating: 5, text: 'A wonderful, calming read.' });
  assert.equal(good.status, 201);
  const detail = await call('GET', '/books/7');
  assert.ok(detail.body.reviews.some((r) => r.text === 'A wonderful, calming read.'));
  assert.equal(detail.body.writer.name, 'Daniel Reed');
});

test('checkout quote applies coupon rules', async () => {
  await call('DELETE', '/cart/items/7');
  await call('POST', '/cart/items', { bookId: 7, quantity: 1 });
  const plain = await call('POST', '/checkout/quote', {});
  assert.equal(plain.status, 200);
  const withCoupon = await call('POST', '/checkout/quote', { couponCode: 'books10' });
  assert.ok(withCoupon.body.discount > 0);
  assert.ok(withCoupon.body.total < plain.body.total);
  const invalid = await call('POST', '/checkout/quote', { couponCode: 'NOPE' });
  assert.equal(invalid.status, 400);
  await call('DELETE', '/cart/items/7');
});

test('buy again adds previous order items to cart', async () => {
  const { status, body } = await call('POST', '/orders/1/buy-again');
  assert.equal(status, 200);
  assert.ok(body.addedItems > 0);
});

test('recommendations are based on order history', async () => {
  const { body } = await call('GET', '/recommendations');
  assert.equal(typeof body.basedOnOrderHistory, 'boolean');
  assert.ok(body.books.length > 0);
});

after(async () => {
  await call('POST', '/auth/logout');
});
