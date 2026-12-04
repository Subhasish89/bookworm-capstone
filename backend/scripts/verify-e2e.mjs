// Compares what the browser received from the API (captured by frontend/e2e-demo.mjs) with what is
// actually stored in PostgreSQL, and prints a MATCH / MISMATCH line for every check.
//
//   node scripts/verify-e2e.mjs --log ../frontend/e2e-output/network-log.json [--out db-verification.json]
//
// Connection settings come from backend/.env (via src/db.js). Nothing secret is printed or written.
import fs from 'node:fs';
import { pool } from '../src/db.js';

const arg = (flag) => {
  const i = process.argv.indexOf(flag);
  return i > -1 ? process.argv[i + 1] : undefined;
};
const logPath = arg('--log');
const outPath = arg('--out');
if (!logPath) {
  console.error('Usage: node scripts/verify-e2e.mjs --log <network-log.json> [--out <result.json>]');
  process.exit(2);
}

const { calls } = JSON.parse(fs.readFileSync(logPath, 'utf8'));
const ok = (c) => c.status < 400;
const find = (method, re) => calls.filter((c) => c.method === method && re.test(c.path) && ok(c));
const num = (v) => Number(v);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const checks = [];
const check = (area, label, network, database, pass = same(network, database)) => {
  checks.push({ area, label, network, database, pass });
};
const show = (v) => (typeof v === 'string' ? v : JSON.stringify(v));

try {
  // ---- user ----
  const register = find('POST', /^\/api\/auth\/register$/)[0];
  if (!register) throw new Error('No successful registration found in the network log');
  const apiUser = register.body.user;
  const { rows: [dbUser] } = await pool.query(
    'SELECT id, full_name, email, gift_points, password_hash FROM users WHERE id = $1',
    [apiUser.id],
  );
  check('User', 'id, name and e-mail', { id: apiUser.id, name: apiUser.fullName, email: apiUser.email },
    { id: dbUser?.id, name: dbUser?.full_name, email: dbUser?.email });
  const leaked = calls.some((c) => /"password/i.test(JSON.stringify(c.body ?? '')));
  const hashed = /^\$2[aby]\$/.test(dbUser?.password_hash ?? '');
  check('User', 'password handling', 'never returned by the API', hashed ? 'stored only as a bcrypt hash' : 'NOT hashed',
    !leaked && hashed);

  // ---- wishlist ----
  const wishlistCalls = calls.filter((c) => /^\/api\/wishlist/.test(c.path) && ok(c) && c.body?.books);
  const apiWish = (wishlistCalls.at(-1)?.body.books ?? []).map((b) => b.id).sort((a, b) => a - b);
  const { rows: dbWish } = await pool.query(
    'SELECT book_id FROM wishlist_items WHERE user_id = $1 ORDER BY book_id',
    [apiUser.id],
  );
  check('Wishlist', 'book ids after the last wishlist call', apiWish, dbWish.map((r) => r.book_id));

  // ---- review ----
  const review = find('POST', /^\/api\/books\/\d+\/reviews$/).at(-1);
  if (review) {
    const r = review.body.review;
    const { rows: [dbReview] } = await pool.query(
      'SELECT id, author_name, rating, body FROM reviews WHERE id = $1 AND user_id = $2',
      [r.id, apiUser.id],
    );
    check('Review', 'id, author, rating and text', { id: r.id, author: r.author, rating: r.rating, text: r.text },
      { id: dbReview?.id, author: dbReview?.author_name, rating: dbReview?.rating, text: dbReview?.body });
  }

  // ---- address ----
  const addressCall = find('POST', /^\/api\/addresses$/)[0];
  if (addressCall) {
    const a = addressCall.body.address;
    const { rows: [dbAddr] } = await pool.query(
      'SELECT id, full_name, phone, line1, city, state, pin FROM addresses WHERE id = $1 AND user_id = $2',
      [a.id, apiUser.id],
    );
    check('Address', 'saved delivery address',
      { id: a.id, name: a.fullName, phone: a.phone, line1: a.line1, city: a.city, state: a.state, pin: a.pin },
      { id: dbAddr?.id, name: dbAddr?.full_name, phone: dbAddr?.phone, line1: dbAddr?.line1, city: dbAddr?.city,
        state: dbAddr?.state, pin: dbAddr?.pin });
  }

  // ---- orders, order lines and payments ----
  const placed = calls.filter((c) => c.method === 'POST' && c.path === '/api/checkout' && c.status === 201);
  for (const call of placed) {
    const o = call.body.order;
    const label = `Order #${o.id}`;
    const { rows: [dbOrder] } = await pool.query(
      `SELECT id, address_id, subtotal, tax, delivery_charge, discount, gift_points_used, total, status
       FROM orders WHERE id = $1 AND user_id = $2`,
      [o.id, apiUser.id],
    );
    check(label, 'amounts (subtotal, tax, delivery, discount, total)',
      { subtotal: o.subtotal, tax: o.tax, delivery: o.deliveryCharge, discount: o.discount, total: o.total },
      { subtotal: num(dbOrder?.subtotal), tax: num(dbOrder?.tax), delivery: num(dbOrder?.delivery_charge),
        discount: num(dbOrder?.discount), total: num(dbOrder?.total) });
    check(label, 'delivery address id', call.request?.addressId, dbOrder?.address_id);

    const { rows: dbLines } = await pool.query(
      'SELECT book_id, quantity, unit_price FROM order_items WHERE order_id = $1 ORDER BY book_id',
      [o.id],
    );
    const apiLines = o.items.map((i) => ({ book: i.bookId, qty: i.quantity, price: i.unitPrice }))
      .sort((a, b) => a.book - b.book);
    check(label, 'books, quantities and unit prices', apiLines,
      dbLines.map((l) => ({ book: l.book_id, qty: l.quantity, price: num(l.unit_price) })));

    const paid = find('POST', new RegExp(`^/api/orders/${o.id}/payments$`)).at(-1);
    if (paid) {
      const { rows: [dbPay] } = await pool.query(
        'SELECT method, amount, status, transaction_ref FROM payments WHERE order_id = $1 ORDER BY id DESC LIMIT 1',
        [o.id],
      );
      check(label, 'status after payment', paid.body.order.status, dbOrder?.status);
      check(label, 'payment method, amount and result',
        { method: paid.body.order.paymentMethod, amount: paid.body.order.total, status: 'SUCCESS' },
        { method: dbPay?.method, amount: num(dbPay?.amount), status: dbPay?.status });
      check(label, 'payment has a transaction reference', 'not exposed by the API',
        dbPay?.transaction_ref ? `${dbPay.transaction_ref.slice(0, 4)}…` : 'missing', Boolean(dbPay?.transaction_ref));
    }
  }

  // ---- My Orders list ----
  const ordersCall = calls.filter((c) => c.method === 'GET' && c.path === '/api/orders' && ok(c)).at(-1);
  if (ordersCall) {
    const { rows: dbOrders } = await pool.query(
      `SELECT id, status, total FROM orders
       WHERE user_id = $1 AND status <> 'PENDING_PAYMENT' ORDER BY created_at DESC, id DESC`,
      [apiUser.id],
    );
    check('My Orders', 'orders listed on the page (id, status, total)',
      ordersCall.body.orders.map((o) => ({ id: o.id, status: o.status, total: o.total })),
      dbOrders.map((o) => ({ id: o.id, status: o.status, total: num(o.total) })));
  }

  // ---- raw rows, for display ----
  const q = async (sql) => (await pool.query(sql, [apiUser.id])).rows;
  const tables = {
    users: await q(`SELECT id, full_name, email, gift_points, left(password_hash, 7) || '… (bcrypt)' AS password_hash
                    FROM users WHERE id = $1`),
    wishlist_items: await q(`SELECT w.book_id, b.title, w.created_at FROM wishlist_items w
                             JOIN books b ON b.id = w.book_id WHERE w.user_id = $1 ORDER BY w.created_at`),
    reviews: await q(`SELECT id, book_id, author_name, rating, body FROM reviews WHERE user_id = $1 ORDER BY id`),
    addresses: await q(`SELECT id, full_name, phone, line1, city, state, pin FROM addresses WHERE user_id = $1 ORDER BY id`),
    orders: await q(`SELECT id, status, subtotal, tax, delivery_charge, discount, total, address_id
                     FROM orders WHERE user_id = $1 ORDER BY id`),
    order_items: await q(`SELECT oi.order_id, b.title, oi.quantity, oi.unit_price FROM order_items oi
                          JOIN orders o ON o.id = oi.order_id JOIN books b ON b.id = oi.book_id
                          WHERE o.user_id = $1 ORDER BY oi.order_id, oi.id`),
    payments: await q(`SELECT p.id, p.order_id, p.method, p.amount, p.status, p.transaction_ref FROM payments p
                       JOIN orders o ON o.id = p.order_id WHERE o.user_id = $1 ORDER BY p.id`),
  };

  // ---- print ----
  console.log(`\nDatabase check for ${apiUser.email} (user id ${apiUser.id})`);
  console.log('='.repeat(78));
  for (const c of checks) {
    console.log(`${c.pass ? 'MATCH   ' : 'MISMATCH'}  ${c.area} - ${c.label}`);
    console.log(`          network : ${show(c.network)}`);
    console.log(`          database: ${show(c.database)}`);
  }
  for (const [name, rows] of Object.entries(tables)) {
    console.log(`\n${name} (${rows.length} row${rows.length === 1 ? '' : 's'})`);
    if (rows.length) console.table(rows);
  }
  const failed = checks.filter((c) => !c.pass).length;
  console.log(`\n${checks.length - failed}/${checks.length} checks match the database`);

  if (outPath) {
    fs.writeFileSync(outPath, JSON.stringify({ user: apiUser, checks, tables, failed }, null, 2));
  }
  process.exitCode = failed ? 1 : 0;
} catch (err) {
  console.error(`Verification could not run: ${err.message}`);
  process.exitCode = 2;
} finally {
  await pool.end();
}
