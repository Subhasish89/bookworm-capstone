import crypto from 'node:crypto';
import { Router } from 'express';
import { pool, withTransaction } from '../db.js';
import { requireAuth } from '../auth.js';
import { loadCart } from './cart.js';
import { coverStyle } from './catalog.js';
import { HttpError, cleanText, parseId, round2 } from '../util.js';

const router = Router();

const TAX_RATE = 0.12;
const FREE_DELIVERY_THRESHOLD = 499;
const STANDARD_DELIVERY_CHARGE = 40;
const CANCEL_WINDOW_MS = 48 * 60 * 60 * 1000; // SQL side uses INTERVAL '48 hours'
// Coupon rules mirror the reference bookstore (BOOKS10, WELCOME100, READMORE15).
const COUPONS = {
  BOOKWORM100: { description: '₹100 off', flat: 100, minOrder: 0 },
  BOOKS10: { description: '10% off (max ₹200)', percent: 10, maxDiscount: 200, minOrder: 0 },
  WELCOME100: { description: '₹100 off on orders above ₹300', flat: 100, minOrder: 300 },
  READMORE15: { description: '15% off (max ₹300) on orders above ₹700', percent: 15, maxDiscount: 300, minOrder: 700 },
};
const PAYMENT_METHODS = ['CREDIT_CARD', 'DEBIT_CARD', 'UPI', 'WALLET', 'CASH_ON_DELIVERY'];
const WALLETS = ['Paytm', 'PhonePe', 'Amazon Pay', 'Mobikwik'];

function couponDiscount(couponCode, subtotal) {
  if (!couponCode) return 0;
  if (!Object.hasOwn(COUPONS, couponCode)) throw new HttpError(400, 'This coupon is not valid');
  const c = COUPONS[couponCode];
  if (subtotal < c.minOrder) throw new HttpError(400, `${couponCode} needs an order of at least ₹${c.minOrder}`);
  const raw = c.flat ?? round2((subtotal * c.percent) / 100);
  return Math.min(c.maxDiscount ?? raw, raw, subtotal);
}

function quote({ subtotal, couponCode, giftPointsRequested, availablePoints }) {
  const tax = round2(subtotal * TAX_RATE);
  const deliveryCharge = subtotal >= FREE_DELIVERY_THRESHOLD ? 0 : STANDARD_DELIVERY_CHARGE;
  const discount = couponDiscount(couponCode, subtotal);
  const beforePoints = round2(subtotal + tax + deliveryCharge - discount);
  const giftPointsUsed = Math.max(0, Math.min(giftPointsRequested, availablePoints, Math.floor(beforePoints)));
  const total = round2(beforePoints - giftPointsUsed);
  return { tax, deliveryCharge, discount, giftPointsUsed, total };
}

function validateAddress(body) {
  const address = {
    fullName: cleanText(body?.fullName, 120),
    phone: cleanText(body?.phone, 20).replace(/[\s-]/g, ''),
    line1: cleanText(body?.line1, 200),
    line2: cleanText(body?.line2, 200) || null,
    city: cleanText(body?.city, 80),
    state: cleanText(body?.state, 80),
    pin: cleanText(body?.pin, 10),
    country: cleanText(body?.country, 80) || 'India',
  };
  if (address.fullName.length < 2) throw new HttpError(400, 'Full name is required');
  if (!/^\+?\d{10,15}$/.test(address.phone)) throw new HttpError(400, 'Enter a valid phone number');
  if (!address.line1 || !address.city || !address.state) {
    throw new HttpError(400, 'Address line, city and state are required');
  }
  if (!/^\d{6}$/.test(address.pin)) throw new HttpError(400, 'Enter a valid 6-digit PIN code');
  return address;
}

function luhnValid(number) {
  let sum = 0;
  let double = false;
  for (let i = number.length - 1; i >= 0; i--) {
    let digit = Number(number[i]);
    if (double) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    double = !double;
  }
  return sum % 10 === 0;
}

// Simulated gateway: validates the payment details format only; no card data is stored.
function validatePaymentDetails(method, details = {}) {
  if (method === 'CREDIT_CARD' || method === 'DEBIT_CARD') {
    const number = String(details.cardNumber ?? '').replace(/\s/g, '');
    if (!/^\d{13,19}$/.test(number) || !luhnValid(number)) return 'Enter a valid card number';
    if (cleanText(details.cardName, 100).length < 2) return 'Enter the name on card';
    if (!/^\d{3,4}$/.test(String(details.cvv ?? ''))) return 'Enter a valid CVV';
    const match = /^(\d{2})\/(\d{4})$/.exec(String(details.expiry ?? ''));
    if (!match) return 'Enter expiry as MM/YYYY';
    const month = Number(match[1]);
    const year = Number(match[2]);
    if (month < 1 || month > 12) return 'Enter a valid expiry month';
    if (new Date(year, month, 0, 23, 59, 59) < new Date()) return 'This card has expired';
  }
  if (method === 'UPI' && !/^[\w.-]{2,}@[a-zA-Z]{2,}$/.test(String(details.upiId ?? ''))) {
    return 'Enter a valid UPI ID';
  }
  if (method === 'WALLET' && !WALLETS.includes(details.wallet)) return 'Select a wallet';
  return null;
}

async function loadOrders(userId, { orderId = null, includePending = false } = {}) {
  const { rows: orders } = await pool.query(
    `SELECT id, status, subtotal, tax, delivery_charge, discount, gift_points_used, total,            created_at, cancelled_at,
            (SELECT p.method FROM payments p WHERE p.order_id = orders.id ORDER BY p.id DESC LIMIT 1) AS payment_method
     FROM orders
     WHERE user_id = $1
       AND ($2::int IS NULL OR id = $2::int)
       AND ($3::boolean OR status <> 'PENDING_PAYMENT')
     ORDER BY created_at DESC, id DESC`,
    [userId, orderId, includePending],
  );
  const { rows: lines } = await pool.query(
    `SELECT oi.order_id, oi.book_id, oi.quantity, oi.unit_price,
            to_char(oi.expected_delivery, 'YYYY-MM-DD') AS expected_delivery,
            b.title, b.author, b.description, b.format,
            b.cover_color, b.cover_fg, b.cover_accent, b.cover_motif
     FROM order_items oi
     JOIN books b ON b.id = oi.book_id
     WHERE oi.order_id = ANY($1::int[])
     ORDER BY oi.id`,
    [orders.map((o) => o.id)],
  );

  return orders.map((o) => ({
    id: o.id,
    status: o.status,
    subtotal: Number(o.subtotal),
    tax: Number(o.tax),
    deliveryCharge: Number(o.delivery_charge),
    discount: Number(o.discount),
    giftPointsUsed: o.gift_points_used,
    total: Number(o.total),
    paymentMethod: o.payment_method,
    createdAt: o.created_at,
    cancelledAt: o.cancelled_at,
    cancellable: o.status === 'CONFIRMED' && Date.now() - new Date(o.created_at).getTime() < CANCEL_WINDOW_MS,
    items: lines
      .filter((l) => l.order_id === o.id)
      .map((l) => ({
        bookId: l.book_id,
        title: l.title,
        author: l.author,
        description: l.description,
        format: l.format,
        cover: coverStyle(l),
        quantity: l.quantity,
        unitPrice: Number(l.unit_price),
        expectedDelivery: l.expected_delivery,
      })),
  }));
}

// Addresses

router.get('/addresses', requireAuth, async (req, res) => {
  const { rows } = await pool.query(
    'SELECT id, full_name, phone, line1, line2, city, state, pin, country FROM addresses WHERE user_id = $1 ORDER BY id',
    [req.userId],
  );
  res.json({
    addresses: rows.map((a) => ({
      id: a.id,
      fullName: a.full_name,
      phone: a.phone,
      line1: a.line1,
      line2: a.line2,
      city: a.city,
      state: a.state,
      pin: a.pin,
      country: a.country,
    })),
  });
});

router.post('/addresses', requireAuth, async (req, res) => {
  const a = validateAddress(req.body);
  const { rows } = await pool.query(
    `INSERT INTO addresses (user_id, full_name, phone, line1, line2, city, state, pin, country)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING id`,
    [req.userId, a.fullName, a.phone, a.line1, a.line2, a.city, a.state, a.pin, a.country],
  );
  res.status(201).json({ address: { id: rows[0].id, ...a } });
});

// Checkout

// Price preview used by the checkout page; the same rules are applied again when the order is placed.
router.post('/checkout/quote', requireAuth, async (req, res) => {
  const couponCode = cleanText(req.body?.couponCode, 40).toUpperCase() || null;
  const giftPointsRequested = Number(req.body?.giftPoints ?? 0);
  if (!Number.isInteger(giftPointsRequested) || giftPointsRequested < 0) {
    throw new HttpError(400, 'Invalid gift points value');
  }
  const cart = await loadCart(req.userId);
  const { rows: [user] } = await pool.query('SELECT gift_points FROM users WHERE id = $1', [req.userId]);
  const q = quote({ subtotal: cart.subtotal, couponCode, giftPointsRequested, availablePoints: user.gift_points });
  res.json({
    subtotal: cart.subtotal,
    itemCount: cart.itemCount,
    ...q,
    coupon: couponCode ? { code: couponCode, description: COUPONS[couponCode].description } : null,
  });
});

router.post('/checkout', requireAuth, async (req, res) => {
  const addressId = parseId(req.body?.addressId);
  const couponCode = cleanText(req.body?.couponCode, 40).toUpperCase() || null;
  const giftPointsRequested = Number(req.body?.giftPoints ?? 0);

  if (addressId === null) throw new HttpError(400, 'Select a delivery address');
  if (!Number.isInteger(giftPointsRequested) || giftPointsRequested < 0) {
    throw new HttpError(400, 'Invalid gift points value');
  }
  if (couponCode && !Object.hasOwn(COUPONS, couponCode)) throw new HttpError(400, 'This coupon is not valid');

  const { rowCount } = await pool.query('SELECT 1 FROM addresses WHERE id = $1 AND user_id = $2', [addressId, req.userId]);
  if (!rowCount) throw new HttpError(400, 'Delivery address not found');

  const cart = await loadCart(req.userId);
  if (!cart.items.length) throw new HttpError(400, 'Your cart is empty');
  const short = cart.items.filter((i) => i.quantity > i.stock);
  if (short.length) {
    throw new HttpError(409, `Not enough stock for: ${short.map((i) => i.title).join(', ')}`);
  }

  const { rows: [user] } = await pool.query('SELECT gift_points FROM users WHERE id = $1', [req.userId]);
  const q = quote({
    subtotal: cart.subtotal,
    couponCode,
    giftPointsRequested,
    availablePoints: user.gift_points,
  });

  const orderId = await withTransaction(async (client) => {
    const { rows: [order] } = await client.query(
      `INSERT INTO orders (user_id, address_id, status, subtotal, tax, delivery_charge, discount, gift_points_used, total)
       VALUES ($1, $2, 'PENDING_PAYMENT', $3, $4, $5, $6, $7, $8)
       RETURNING id`,
      [req.userId, addressId, cart.subtotal, q.tax, q.deliveryCharge, q.discount, q.giftPointsUsed, q.total],
    );
    for (const item of cart.items) {
      await client.query(
        `INSERT INTO order_items (order_id, book_id, quantity, unit_price, expected_delivery)
         VALUES ($1, $2, $3, $4, CURRENT_DATE + $5::int)`,
        [order.id, item.bookId, item.quantity, item.unitPrice, item.deliveryDays],
      );
    }
    return order.id;
  });

  const [order] = await loadOrders(req.userId, { orderId, includePending: true });
  res.status(201).json({ order });
});

// Payment

router.post('/orders/:id/payments', requireAuth, async (req, res) => {
  const orderId = parseId(req.params.id);
  const { method, details } = req.body ?? {};
  if (orderId === null) throw new HttpError(404, 'Order not found');
  if (!PAYMENT_METHODS.includes(method)) throw new HttpError(400, 'Select a valid payment method');
  const problem = validatePaymentDetails(method, details);
  if (problem) throw new HttpError(400, problem);

  await withTransaction(async (client) => {
    const { rows: [order] } = await client.query(
      'SELECT id, status, total, gift_points_used FROM orders WHERE id = $1 AND user_id = $2 FOR UPDATE',
      [orderId, req.userId],
    );
    if (!order) throw new HttpError(404, 'Order not found');
    if (order.status !== 'PENDING_PAYMENT') throw new HttpError(409, 'This order has already been paid or cancelled');

    const { rows: lines } = await client.query(
      'SELECT book_id, quantity FROM order_items WHERE order_id = $1 ORDER BY book_id',
      [orderId],
    );
    for (const line of lines) {
      const { rowCount } = await client.query(
        'UPDATE books SET stock = stock - $1, copies_sold = copies_sold + $1 WHERE id = $2 AND stock >= $1',
        [line.quantity, line.book_id],
      );
      if (!rowCount) throw new HttpError(409, 'An item in this order is no longer in stock');
    }

    if (order.gift_points_used > 0) {
      const { rowCount } = await client.query(
        'UPDATE users SET gift_points = gift_points - $1 WHERE id = $2 AND gift_points >= $1',
        [order.gift_points_used, req.userId],
      );
      if (!rowCount) throw new HttpError(409, 'Not enough gift points to complete this order');
    }

    await client.query(
      `INSERT INTO payments (order_id, method, amount, status, transaction_ref)
       VALUES ($1, $2, $3, 'SUCCESS', $4)`,
      [orderId, method, order.total, `TXN-${crypto.randomBytes(6).toString('hex').toUpperCase()}`],
    );
    await client.query("UPDATE orders SET status = 'CONFIRMED' WHERE id = $1", [orderId]);
    await client.query(
      'DELETE FROM cart_items WHERE user_id = $1 AND book_id = ANY($2::int[])',
      [req.userId, lines.map((l) => l.book_id)],
    );
  });

  const [confirmed] = await loadOrders(req.userId, { orderId, includePending: true });
  res.json({ order: confirmed });
});

// Order history, cancellation, buy again

router.get('/orders', requireAuth, async (req, res) => {
  res.json({ orders: await loadOrders(req.userId) });
});

router.get('/orders/:id', requireAuth, async (req, res) => {
  const orderId = parseId(req.params.id);
  const [order] = orderId === null ? [] : await loadOrders(req.userId, { orderId, includePending: true });
  if (!order) throw new HttpError(404, 'Order not found');
  res.json({ order });
});

router.post('/orders/:id/cancel', requireAuth, async (req, res) => {
  const orderId = parseId(req.params.id);
  if (orderId === null) throw new HttpError(404, 'Order not found');

  await withTransaction(async (client) => {
    const { rows: [order] } = await client.query(
      `SELECT id, status, gift_points_used,
              (created_at > NOW() - INTERVAL '48 hours') AS within_window
       FROM orders WHERE id = $1 AND user_id = $2 FOR UPDATE`,
      [orderId, req.userId],
    );
    if (!order) throw new HttpError(404, 'Order not found');
    if (order.status !== 'CONFIRMED') throw new HttpError(409, 'Only confirmed orders can be cancelled');
    if (!order.within_window) throw new HttpError(409, 'The 48-hour cancellation window has passed');

    await client.query("UPDATE orders SET status = 'CANCELLED', cancelled_at = NOW() WHERE id = $1", [orderId]);
    await client.query(
      `UPDATE books b
       SET stock = b.stock + oi.quantity,
           copies_sold = GREATEST(0, b.copies_sold - oi.quantity)
       FROM order_items oi
       WHERE oi.order_id = $1 AND oi.book_id = b.id`,
      [orderId],
    );
    if (order.gift_points_used > 0) {
      await client.query('UPDATE users SET gift_points = gift_points + $1 WHERE id = $2', [order.gift_points_used, req.userId]);
    }
  });

  const [cancelled] = await loadOrders(req.userId, { orderId, includePending: true });
  res.json({ order: cancelled });
});

router.post('/orders/:id/buy-again', requireAuth, async (req, res) => {
  const orderId = parseId(req.params.id);
  if (orderId === null) throw new HttpError(404, 'Order not found');

  const { rowCount: owned } = await pool.query('SELECT 1 FROM orders WHERE id = $1 AND user_id = $2', [orderId, req.userId]);
  if (!owned) throw new HttpError(404, 'Order not found');

  const { rowCount } = await pool.query(
    `INSERT INTO cart_items (user_id, book_id, quantity)
     SELECT $1::int, oi.book_id, LEAST(oi.quantity, b.stock)
     FROM order_items oi
     JOIN books b ON b.id = oi.book_id
     WHERE oi.order_id = $2 AND b.stock > 0
     ON CONFLICT (user_id, book_id) DO UPDATE
       SET quantity = GREATEST(1, LEAST(cart_items.quantity + EXCLUDED.quantity,
                       (SELECT stock FROM books WHERE id = EXCLUDED.book_id)))`,
    [req.userId, orderId],
  );
  res.json({ addedItems: rowCount, cart: await loadCart(req.userId) });
});

export default router;
