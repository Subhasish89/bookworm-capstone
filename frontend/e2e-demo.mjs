// End-to-end UI demo for Book Worm. Drives a real browser through the whole shopping journey:
// guest checks -> register -> catalogue filters -> wishlist -> book page -> cart -> checkout -> payment.
//
// Usage (from the frontend folder, with the API on :4000 and the Vite dev server on :5173):
//   npm run e2e                      headed browser, paced for screen recording
//   npm run e2e -- --pay             full journey: UPI order, then a Cash on delivery order, then My Orders
//   npm run e2e -- --slow            even slower pacing (good for narrating a recording)
//   npm run e2e -- --record          also saves a .webm video of the browser page to e2e-output/
//   npm run e2e -- --devtools        opens the real Chrome DevTools on the Network tab (use a screen recorder)
//   npm run e2e -- --dbeaver         opens DBeaver with the verification SQL at the end (Windows)
//   npm run e2e -- --headless        no visible browser (for a quick check)
//   npm run e2e -- --ica             first step: shows the ICA agents and input files (ica/*.md); set ICA_URL
//                                    (https) to also open ICA in a tab, ICA_WAIT_MS to set how long it stays open
//
// The final step saves every API call the browser made (passwords and card data redacted), shows them
// next to the PostgreSQL rows they created, and prints MATCH / MISMATCH for each check.
//
// Optional environment variables: BASE_URL, SLOW_MO (ms per action), PAUSE_MS (ms between steps),
// E2E_PASSWORD (password for the new account; a random one is generated if not set).
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:5173';
const args = new Set(process.argv.slice(2));
const HEADLESS = args.has('--headless');
const RECORD = args.has('--record');
const COMPLETE_PAYMENT = args.has('--pay');
const SLOW = args.has('--slow');
const DEVTOOLS = args.has('--devtools') && !HEADLESS;
const DBEAVER = args.has('--dbeaver') && !HEADLESS;
const SLOW_MO = Number(process.env.SLOW_MO ?? (HEADLESS ? 0 : SLOW ? 800 : 500));
const PAUSE_MS = Number(process.env.PAUSE_MS ?? (HEADLESS ? 0 : SLOW ? 3200 : 2000));
const OUT = 'e2e-output';

const user = {
  fullName: 'Asha Verma',
  email: `e2e.${Date.now()}@bookworm.test`,
  password: process.env.E2E_PASSWORD ?? `${crypto.randomBytes(9).toString('base64url')}aA1`,
};
const address = {
  firstName: 'Asha', lastName: 'Verma', line1: '221B Baker Street', city: 'Pune',
  pin: '411001', phone: '9876543210', state: 'Maharashtra',
};
const nextYear = new Date().getFullYear() + 2;

fs.mkdirSync(OUT, { recursive: true });
let browser = null;
let context;
let page;
if (DEVTOOLS) {
  // A throwaway browser profile that opens DevTools on the Network tab and keeps the log across page loads.
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'bookworm-e2e-'));
  fs.mkdirSync(path.join(profile, 'Default'), { recursive: true });
  fs.writeFileSync(path.join(profile, 'Default', 'Preferences'), JSON.stringify({
    devtools: { preferences: {
      'panel-selectedTab': '"network"',
      'network_log.preserve-log': 'true',
      currentDockState: '"right"',
    } },
  }));
  context = await chromium.launchPersistentContext(profile, {
    headless: false,
    slowMo: SLOW_MO,
    viewport: null,
    args: ['--auto-open-devtools-for-tabs', '--window-size=1500,900'],
  });
  page = context.pages()[0] ?? (await context.newPage());
} else {
  browser = await chromium.launch({ headless: HEADLESS, slowMo: SLOW_MO });
  context = await browser.newContext({
    viewport: { width: 1366, height: 900 },
    ...(RECORD ? { recordVideo: { dir: OUT, size: { width: 1366, height: 900 } } } : {}),
  });
  page = await context.newPage();
}
page.setDefaultTimeout(10000);

// ---------- network capture (what the browser sent to the API and what came back) ----------
const calls = [];
const pending = [];
let seq = 0;
const SECRET_KEYS = new Set(['password', 'cardNumber', 'cvv', 'expiry']);
const redact = (value) => {
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, SECRET_KEYS.has(k) ? '[redacted]' : redact(v)]));
  }
  return value;
};
page.on('response', (response) => {
  const url = new URL(response.url());
  if (!url.pathname.startsWith('/api/')) return;
  const request = response.request();
  const order = (seq += 1);
  pending.push((async () => {
    let body = null;
    let size = 0;
    try {
      const text = await response.text();
      size = Buffer.byteLength(text);
      body = JSON.parse(text);
    } catch { /* empty or non-JSON response */ }
    let sent = null;
    try { sent = request.postDataJSON(); } catch { /* no request body */ }
    calls.push({
      seq: order, method: request.method(), path: url.pathname, query: url.search, status: response.status(),
      ms: Math.max(0, Math.round(request.timing().responseEnd)), size, request: redact(sent), body,
    });
  })());
});

// ---------- helpers ----------
const results = [];
let stepNo = 0;

async function step(title, fn) {
  stepNo += 1;
  console.log(`\n[${stepNo}] ${title}`);
  try {
    await fn();
    results.push({ title, ok: true });
    console.log('    PASS');
  } catch (err) {
    results.push({ title, ok: false });
    const shot = `${OUT}/failure-step-${stepNo}.png`;
    await page.screenshot({ path: shot, fullPage: true }).catch(() => {});
    console.log(`    FAIL: ${err.message.split('\n')[0]}\n    screenshot: ${shot}`);
    throw err;
  }
}

const check = (condition, message) => {
  if (!condition) throw new Error(message);
  console.log(`    ok: ${message}`);
};
const pause = (ms = PAUSE_MS) => page.waitForTimeout(ms);
const settle = async () => {
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(400);
};
const go = async (path) => {
  await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' });
  await pause(500);
};
const card = (title) => page.locator('article').filter({ has: page.getByRole('heading', { name: title }) });
const cardTexts = () => page.locator('article').allInnerTexts();
const cardPrices = async () =>
  (await cardTexts()).map((t) => Number(/₹([\d,]+(?:\.\d+)?)/.exec(t)[1].replace(/,/g, '')));
const wishlistLink = (n) => page.getByRole('link', { name: n === 0 ? /^My Wishlist$/ : new RegExp('My Wishlist\\s*\\(' + n + '\\)') });
// The toolbar labels wrap their <select>, so find the select inside the label that starts with the given text.
const toolbar = (label) => page.locator('label').filter({ hasText: new RegExp('^' + label) }).locator('select');
const search = async (text) => {
  const box = page.getByPlaceholder('Search', { exact: true });
  await box.fill(text);
  await settle();
};
const findBook = async (title) => {
  await go('/catalogue');
  await search(title);
  await card(title).waitFor();
};

// ---------- end-of-run report helpers ----------
const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const pretty = (v) => (typeof v === 'string' ? v : JSON.stringify(v));

// The same queries the terminal check uses, saved as a script you can run in DBeaver (Alt+X).
function writeVerifySql(file) {
  const who = `(SELECT id FROM users WHERE email = '${user.email}')`;
  fs.writeFileSync(file, `-- Rows created by this e2e run for ${user.email}
-- Run the whole script in DBeaver with Alt+X (each query opens in its own result tab).
SELECT id, full_name, email, gift_points, left(password_hash, 7) || '... (bcrypt)' AS password_hash FROM users WHERE email = '${user.email}';
SELECT w.book_id, b.title, w.created_at FROM wishlist_items w JOIN books b ON b.id = w.book_id WHERE w.user_id = ${who} ORDER BY w.created_at;
SELECT id, book_id, author_name, rating, body FROM reviews WHERE user_id = ${who} ORDER BY id;
SELECT id, full_name, phone, line1, city, state, pin FROM addresses WHERE user_id = ${who} ORDER BY id;
SELECT id, status, subtotal, tax, delivery_charge, discount, total, address_id FROM orders WHERE user_id = ${who} ORDER BY id;
SELECT oi.order_id, b.title, oi.quantity, oi.unit_price FROM order_items oi JOIN orders o ON o.id = oi.order_id JOIN books b ON b.id = oi.book_id WHERE o.user_id = ${who} ORDER BY oi.order_id, oi.id;
SELECT p.id, p.order_id, p.method, p.amount, p.status, p.transaction_ref FROM payments p JOIN orders o ON o.id = p.order_id WHERE o.user_id = ${who} ORDER BY p.id;
`);
}

// Opens the script in DBeaver (the app must already have a connection to the "bookworm" database).
function openDbeaver(sqlFile) {
  const exe = [
    path.join(process.env.LOCALAPPDATA ?? '', 'DBeaver', 'dbeaver.exe'),
    path.join(process.env.ProgramFiles ?? '', 'DBeaver', 'dbeaver.exe'),
  ].find((p) => fs.existsSync(p));
  if (!exe) return false;
  spawn(exe, ['-f', path.resolve(sqlFile)], { detached: true, stdio: 'ignore' }).unref();
  return true;
}

function renderReport(result) {
  const interesting = calls.filter((c) => c.method !== 'GET' || /^\/api\/(orders|wishlist|cart)/.test(c.path));
  const summary = (c) => {
    const b = c.body ?? {};
    if (c.status >= 400) return b.error ?? '';
    if (/\/auth\/register/.test(c.path)) return `user #${b.user?.id} ${b.user?.email}`;
    if (/\/wishlist/.test(c.path)) return `${b.books?.length ?? 0} book(s): ${(b.books ?? []).map((x) => x.id).join(', ')}`;
    if (/\/reviews/.test(c.path)) return `review #${b.review?.id}, ${b.review?.rating} stars`;
    if (/\/cart/.test(c.path)) return `${b.itemCount ?? 0} item(s), subtotal ${b.subtotal}`;
    if (/\/addresses/.test(c.path) && b.address) return `address #${b.address.id}, ${b.address.city}`;
    if (/\/payments$/.test(c.path)) return `order #${b.order?.id} ${b.order?.status} via ${b.order?.paymentMethod}`;
    if (/\/checkout$/.test(c.path)) return `order #${b.order?.id} total ${b.order?.total} (${b.order?.status})`;
    if (/\/orders$/.test(c.path) && b.orders) return `${b.orders.length} order(s): ${b.orders.map((o) => `#${o.id} ${o.status}`).join(', ')}`;
    return '';
  };
  const netRows = interesting.map((c) => `<tr class="${c.status >= 400 ? 'warn' : ''}">
    <td>${c.seq}</td><td><b>${esc(c.method)}</b></td><td>${esc(c.path + c.query)}</td>
    <td>${c.status}</td><td>${c.ms} ms</td><td>${c.size} B</td><td>${esc(summary(c))}</td></tr>`).join('');
  const checkRows = result.checks.map((c) => `<tr class="${c.pass ? 'ok' : 'bad'}">
    <td><b>${c.pass ? 'MATCH' : 'MISMATCH'}</b></td><td>${esc(c.area)}</td><td>${esc(c.label)}</td>
    <td><code>${esc(pretty(c.network))}</code></td><td><code>${esc(pretty(c.database))}</code></td></tr>`).join('');
  const tableHtml = Object.entries(result.tables).map(([name, rows]) => {
    if (!rows.length) return `<h3>${esc(name)} <small>(0 rows)</small></h3>`;
    const cols = Object.keys(rows[0]);
    return `<h3>${esc(name)} <small>(${rows.length} row${rows.length === 1 ? '' : 's'})</small></h3>
      <table><tr>${cols.map((k) => `<th>${esc(k)}</th>`).join('')}</tr>
      ${rows.map((r) => `<tr>${cols.map((k) => `<td>${esc(r[k] instanceof Date ? r[k].toISOString() : r[k])}</td>`).join('')}</tr>`).join('')}</table>`;
  }).join('');
  const good = result.checks.length - result.failed;
  return `<!doctype html><html><head><title>Network vs database</title><style>
    body{margin:0;background:#161616;color:#f4f4f4;font:14px/1.5 -apple-system,"Segoe UI",system-ui,sans-serif;padding:24px 32px}
    h1{font-size:22px;font-weight:400;margin:0 0 4px} h2{font-size:17px;margin:28px 0 8px;color:#78a9ff} h3{font-size:14px;margin:18px 0 6px}
    small,.muted{color:#a8a8a8;font-weight:400} table{border-collapse:collapse;width:100%;margin-bottom:8px;font-size:12px}
    th,td{border:1px solid #393939;padding:5px 8px;text-align:left;vertical-align:top} th{background:#262626}
    code{font:12px Consolas,monospace;word-break:break-all} tr.ok td:first-child{color:#42be65} tr.bad td:first-child{color:#ff8389}
    tr.warn td{color:#f1c21b} .pill{display:inline-block;padding:2px 10px;background:${result.failed ? '#da1e28' : '#24a148'};color:#fff;font-weight:600}
  </style></head><body>
    <h1>Network calls vs database rows</h1>
    <p class="muted">${esc(user.email)} · ${calls.length} API calls captured · <span class="pill">${good}/${result.checks.length} checks match PostgreSQL</span></p>
    <h2>1. What the API returned to the browser (writes, wishlist, cart and orders)</h2>
    <table><tr><th>#</th><th>Method</th><th>URL</th><th>Status</th><th>Time</th><th>Size</th><th>Response summary</th></tr>${netRows}</table>
    <h2>2. The same data read straight from PostgreSQL</h2>
    <table><tr><th>Result</th><th>Area</th><th>Check</th><th>Network (API response)</th><th>Database (SQL)</th></tr>${checkRows}</table>
    <h2>3. Rows stored for this user</h2>${tableHtml}
  </body></html>`;
}

// Slowly scrolls the report so a recording can follow it.
const scrollReport = () => page.evaluate(async () => {
  const step = 260;
  while (window.scrollY + window.innerHeight < document.body.scrollHeight - 4) {
    window.scrollBy(0, step);
    await new Promise((r) => setTimeout(r, 900));
  }
  await new Promise((r) => setTimeout(r, 2500));
});


// ---------- the journey ----------
try {

  if (args.has('--ica')) {
    await step('ICA Agent: AI-augmented test case generator (inputs prepared, agent chosen in ICA)', async () => {
      const agents = [
        ['Test Scenario Generator', 'ica/test-scenario-generator.md'],
        ['API Testcase Generator', 'ica/api-testcase-generator.md'],
        ['Test case generator for React', 'ica/react-testcase-generator.md'],
      ];
      for (const [, file] of agents) check(fs.existsSync(file), `input file exists: ${file}`);
      const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
      const rows = agents.map(([name, file]) =>
        `<tr><td>${esc(name)}</td><td><code>${esc(file)}</code></td><td>${fs.statSync(file).size} bytes</td></tr>`).join('');
      await page.setContent(`<body style="font-family:Segoe UI,sans-serif;padding:40px;max-width:900px;margin:auto">
        <h1>ICA Agent: AI-augmented test case generator</h1>
        <p>Choose an agent in ICA and paste the matching input file as the prompt.</p>
        <table border="1" cellpadding="10" style="border-collapse:collapse;width:100%">
          <tr><th align="left">Agent</th><th align="left">Input file</th><th align="left">Size</th></tr>${rows}
        </table></body>`);
      await pause();
      const icaUrl = process.env.ICA_URL;
      if (icaUrl && /^https:\/\//.test(icaUrl)) {
        const icaPage = await context.newPage();
        await icaPage.goto(icaUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
        check(true, 'opened ICA in a new tab; sign in and generate test cases manually');
        // Leave time to sign in, pick the agent and generate. Override with ICA_WAIT_MS.
        await icaPage.waitForTimeout(Number(process.env.ICA_WAIT_MS ?? 60000));
        await icaPage.close();
      } else {
        check(true, 'ICA_URL not set (needs an https URL), so ICA itself is not opened');
      }
    });
  }

  await step('Guest: home page loads and "Add to Cart" asks the visitor to log in', async () => {
    await go('/');
    await page.getByRole('heading', { name: 'Discover your next read' }).waitFor();
    await page.getByRole('heading', { name: 'Recommended for You' }).waitFor();
    check(true, 'home page shows the hero and book shelves');
    await pause();
    await page.getByRole('button', { name: 'Add to Cart' }).first().click();
    await page.waitForURL(/\/login/);
    check(true, 'guest is redirected to the login page');
  });

  await step('Login validation: wrong password is rejected', async () => {
    await page.fill('input[name="email"]', 'demo@bookworm.test');
    await page.fill('input[name="password"]', 'not-the-password-1');
    await page.getByRole('button', { name: 'Log in', exact: true }).last().click();
    await page.getByRole('alert').filter({ hasText: 'Invalid email or password' }).waitFor();
    check(true, 'shows "Invalid email or password"');
    await pause();
  });

  await step('Register a new account', async () => {
    await page.getByRole('button', { name: 'Create an account' }).click();
    await page.fill('input[name="fullName"]', user.fullName);
    await page.fill('input[name="email"]', user.email);
    await page.fill('input[name="password"]', user.password);
    await pause(600);
    await page.getByRole('button', { name: 'Create account', exact: true }).click();
    await page.waitForURL(`${BASE}/`);
    await page.getByText(user.fullName).first().waitFor();
    check(true, `registered ${user.email} and landed on home as ${user.fullName}`);
    check(await wishlistLink(0).isVisible(), 'wishlist starts empty (no count in the navbar)');
    await pause();
  });

  await step('Catalogue: search, language, format, price, sort, category and reset', async () => {
    await go('/catalogue');

    await search('Starlight');
    await card('Starlight Academy').waitFor();
    check(true, 'search finds "Starlight Academy"');
    await pause();

    await search('zzzzqqq');
    await page.getByText('No books match your search and filters.').waitFor();
    check(true, 'no-results state is shown for an unknown title');
    await pause(800);
    await page.getByRole('button', { name: 'Clear filters' }).click();
    await settle();
    check((await cardTexts()).length > 10, 'clearing the filters brings the full catalogue back');

    await toolbar('Language').selectOption('Hindi');
    await settle();
    let texts = await cardTexts();
    check(texts.length > 0 && texts.every((t) => t.includes('Hindi')), `language = Hindi shows ${texts.length} Hindi books`);
    await pause();
    await toolbar('Language').selectOption('Tamil');
    await settle();
    texts = await cardTexts();
    check(texts.length > 0 && texts.every((t) => t.includes('Tamil')), `language = Tamil shows ${texts.length} Tamil books`);
    await page.getByRole('button', { name: 'Reset all filters' }).click();
    await settle();

    await toolbar('Format').selectOption('Audiobook');
    await settle();
    texts = await cardTexts();
    check(texts.length > 0 && texts.every((t) => t.includes('Audiobook')), `format = Audiobook shows ${texts.length} audiobooks`);
    await pause();
    await page.getByRole('button', { name: 'Reset all filters' }).click();
    await settle();

    await toolbar('Price Range').selectOption('Under ₹199');
    await settle();
    let prices = await cardPrices();
    check(prices.length > 0 && prices.every((p) => p <= 199), `price range "Under ₹199" shows ${prices.length} books, all at or below ₹199`);
    await pause();
    await toolbar('Price Range').selectOption('Above ₹1,000');
    await settle();
    prices = await cardPrices();
    check(prices.length > 0 && prices.every((p) => p >= 1000), `price range "Above ₹1,000" shows ${prices.length} books, all at or above ₹1,000`);
    await page.getByRole('button', { name: 'Reset all filters' }).click();
    await settle();

    await toolbar('Sort by').selectOption('price_asc');
    await settle();
    prices = await cardPrices();
    check(prices.every((p, i) => i === 0 || prices[i - 1] <= p), 'sort "Price: Low to High" is in ascending order');
    await pause();
    await toolbar('Sort by').selectOption('price_desc');
    await settle();
    prices = await cardPrices();
    check(prices.every((p, i) => i === 0 || prices[i - 1] >= p), 'sort "Price: High to Low" is in descending order');
    await toolbar('Sort by').selectOption('relevance');
    await settle();

    await page.getByRole('button', { name: 'Mystery', exact: true }).click();
    await settle();
    check((await page.getByRole('button', { name: 'Mystery', exact: true }).getAttribute('aria-current')) === 'true', 'category "Mystery" is selected in the sidebar');
    await pause();
    await page.getByRole('button', { name: 'All', exact: true }).click();
    await settle();

    await search('The Last Locker');
    const locker = card('The Last Locker');
    await locker.waitFor();
    check(await locker.getByRole('button', { name: 'Add to Cart' }).isDisabled(), 'out-of-stock book has a disabled "Add to Cart"');
    check((await locker.innerText()).includes('Out of stock'), 'out-of-stock book is labelled "Out of stock"');
    await pause();
  });

  await step('Wishlist: starts empty, add from a catalogue card', async () => {
    await go('/wishlist');
    await page.getByText('Your wishlist is empty').waitFor();
    check(true, 'wishlist page shows its empty state');
    await pause();

    await findBook('Starlight Academy');
    const starlight = card('Starlight Academy');
    await starlight.getByRole('button', { name: 'Add to wishlist' }).click();
    await starlight.getByRole('button', { name: 'Remove from wishlist' }).waitFor();
    await wishlistLink(1).waitFor();
    check(true, 'heart toggles on and the navbar shows "My Wishlist (1)"');
    await pause();
  });

  await step('Book page: writer, reviews, related reads, wishlist button and posting a review', async () => {
    await findBook('Dragons of the Deccan');
    await card('Dragons of the Deccan').getByRole('link', { name: 'Dragons of the Deccan', exact: true }).click();
    await page.getByRole('heading', { name: 'Dragons of the Deccan', level: 1 }).waitFor();
    for (const heading of ['About the writer', 'Reviews', 'Related reads']) {
      await page.getByRole('heading', { name: heading }).waitFor();
      check(true, `"${heading}" section is visible`);
    }
    await page.getByRole('heading', { name: 'About the writer' }).scrollIntoViewIfNeeded();
    await pause();

    await page.getByRole('button', { name: 'Add to Wishlist' }).click();
    await page.getByRole('button', { name: /In Wishlist/ }).waitFor();
    await wishlistLink(2).waitFor();
    check(true, 'book-page wishlist button flips to "In Wishlist" and the count becomes 2');

    const review = `Loved the setting, great read! (run ${String(Date.now()).slice(-6)})`;
    await page.getByPlaceholder('Write your review').fill(review);
    await page.getByRole('radio', { name: '4 stars' }).click();
    await pause(600);
    await page.getByRole('button', { name: 'Submit' }).click();
    await page.getByText(review).waitFor();
    check(true, 'the new review appears in the reviews list');
    await pause();
  });

  await step('Wishlist page: list, persistence after reload, remove, add to cart', async () => {
    await page.getByRole('link', { name: /My Wishlist/ }).click();
    await page.waitForURL(/\/wishlist/);
    await card('Starlight Academy').waitFor();
    await card('Dragons of the Deccan').waitFor();
    check(true, 'wishlist page lists both saved books');
    await pause();

    await page.reload({ waitUntil: 'networkidle' });
    await wishlistLink(2).waitFor();
    check(true, 'wishlist survives a page reload (saved on the server)');

    await card('Dragons of the Deccan').getByRole('button', { name: 'Remove from wishlist' }).click();
    await wishlistLink(1).waitFor();
    await card('Dragons of the Deccan').waitFor({ state: 'detached' });
    check(true, 'removing a book updates the list and the count (1)');
    await pause();

    await card('Starlight Academy').getByRole('button', { name: 'Add to Cart' }).click();
    await page.getByRole('status').filter({ hasText: 'Added "Starlight Academy" to your cart' }).waitFor();
    check(true, 'wishlist book can be added to the cart');
    await pause();
  });

  await step('Add a second book to the cart from the catalogue', async () => {
    await findBook('The Art of Focus');
    await card('The Art of Focus').getByRole('button', { name: 'Add to Cart' }).click();
    await page.getByRole('status').filter({ hasText: 'Added "The Art of Focus" to your cart' }).waitFor();
    check(true, 'confirmation message shown for "The Art of Focus"');
    await pause();
  });

  await step('Cart page: items, quantity stepper, proceed to checkout', async () => {
    await page.getByRole('link', { name: 'Shopping cart' }).click();
    await page.waitForURL(/\/cart/);
    await page.getByRole('heading', { name: 'Shopping Cart' }).waitFor();
    check((await page.locator('[aria-label="Quantity"]').count()) === 2, 'cart has the 2 chosen books');
    await pause();

    await page.getByRole('button', { name: 'Increase quantity' }).first().click();
    await page.locator('[aria-label="Quantity"]').first().filter({ hasText: '2' }).waitFor();
    check(true, 'quantity stepper increases to 2');
    await pause(800);
    await page.getByRole('button', { name: 'Decrease quantity' }).first().click();
    await page.locator('[aria-label="Quantity"]').first().filter({ hasText: '1' }).waitFor();
    check(true, 'quantity stepper decreases back to 1');
    await pause();

    await page.getByRole('button', { name: 'Proceed to checkout' }).click();
    await page.waitForURL(/\/checkout/);
  });

  await step('Checkout: validation, coupons, gift points, address, Pay Now', async () => {
    await page.getByRole('heading', { name: 'Address', exact: true }).waitFor();
    check((await page.locator('section[aria-label="Items in your cart"] > ul > li').filter({ hasText: 'Delivery by' }).count()) === 2, 'both books are listed with delivery dates');
    check(await page.getByLabel('Use Saved Address').isDisabled(), '"Use Saved Address" is disabled for a new account');
    check(await page.getByLabel(/Use gift points/).isDisabled(), '"Use gift points" is disabled (0 points balance)');
    await pause();

    await page.getByRole('button', { name: /Pay Now/ }).click();
    await page.getByText('First name is required').waitFor();
    await page.getByText('Enter a 6-digit PIN').waitFor();
    check(true, 'empty address form shows validation messages and does not place the order');
    await pause();

    await page.getByPlaceholder('Apply Coupon').fill('NOSUCH');
    await page.getByRole('button', { name: 'Apply', exact: true }).click();
    await page.getByText('This coupon is not valid').waitFor();
    check(true, 'invalid coupon is rejected');
    await page.getByPlaceholder('Apply Coupon').fill('BOOKS10');
    await page.getByRole('button', { name: 'Apply', exact: true }).click();
    await page.getByText('BOOKS10 applied').waitFor();
    await page.getByText('Coupon (BOOKS10)').waitFor();
    check(true, 'BOOKS10 is applied and shown in the Grand Total');
    await pause();

    await page.locator('#firstName').fill(address.firstName);
    await page.locator('#lastName').fill(address.lastName);
    await page.locator('#line1').fill(address.line1);
    await page.locator('#email').fill(user.email);
    await page.locator('#city').fill(address.city);
    await page.locator('#pin').fill(address.pin);
    await page.locator('#phone').fill(address.phone);
    await page.locator('#state').selectOption(address.state);
    await pause();
    check(true, 'address form filled in');

    await page.getByRole('button', { name: /Pay Now/ }).click();
    await page.waitForURL(/\/payment\/\d+/);
    check(true, 'order created and the payment page opened');
  });

  await step('Payment page: modes, validation' + (COMPLETE_PAYMENT ? ', pay and confirm' : ' (stops here)'), async () => {
    await page.getByRole('heading', { name: 'Complete Payment' }).waitFor();
    await page.getByText(/Payable Amount: ₹/).waitFor();
    check(true, 'payment page shows the payable amount');

    for (const [tab, marker] of [
      ['Credit card', 'Card Number'], ['Debit card', 'Card Number'], ['UPI', 'UPI ID'],
      ['Wallet', 'Choose wallet'], ['Cash on delivery', 'Pay in cash when your order is delivered'],
    ]) {
      await page.getByRole('tab', { name: tab, exact: true }).click();
      await page.getByText(marker).first().waitFor();
      check(true, `"${tab}" tab shows its form`);
      await pause(700);
    }

    await page.getByRole('tab', { name: 'Credit card' }).click();
    await page.locator('input[name="cardNumber"]').fill('1234 5678 9012 3456');
    await page.locator('input[name="cardName"]').fill(user.fullName);
    await page.locator('input[name="cvv"]').fill('123');
    await page.locator('input[name="expiry"]').fill(`12/${nextYear}`);
    await page.getByRole('button', { name: /Pay Now/ }).click();
    await page.getByRole('alert').filter({ hasText: 'Enter a valid card number' }).waitFor();
    check(true, 'an invalid card number is rejected with a clear message');
    await pause();

    if (!COMPLETE_PAYMENT) {
      await page.getByRole('tab', { name: 'UPI' }).click();
      await pause(2500);
      return;
    }

    await page.getByRole('tab', { name: 'UPI' }).click();
    await page.locator('input[name="upiId"]').fill('not-a-upi-id');
    await page.getByRole('button', { name: /Pay Now/ }).click();
    await page.getByRole('alert').filter({ hasText: 'Enter a valid UPI ID' }).waitFor();
    check(true, 'an invalid UPI ID is rejected');
    await page.locator('input[name="upiId"]').fill('asha@okbank');
    await pause(600);
    await page.getByRole('button', { name: /Pay Now/ }).click();
    await page.waitForURL(/\/confirmation\/\d+/);
    await page.getByText('Thank you for shopping with Book Worm!').waitFor();
    await page.getByText('Your purchase of the following reads is successful').waitFor();
    check(true, 'confirmation page shows the success message and the order summary');
    await pause(2500);

    await page.getByRole('link', { name: 'My Orders', exact: true }).first().click();
    await page.waitForURL(/\/orders/);
    await page.getByText(/Order #\d+/).first().waitFor();
    await page.getByRole('button', { name: 'Cancel order' }).waitFor();
    check(true, 'the order appears in My Orders and can still be cancelled (48-hour window)');
    await pause(2500);
  });

  if (COMPLETE_PAYMENT) {
    await step('Second order: saved address, WELCOME100 coupon and Cash on delivery, then My Orders', async () => {
      await findBook('Beneath the Stars');
      await card('Beneath the Stars').getByRole('button', { name: 'Add to Cart' }).click();
      await page.getByRole('status').filter({ hasText: 'Added "Beneath the Stars" to your cart' }).waitFor();
      check(true, '"Beneath the Stars" added to the cart');
      await pause();

      await page.getByRole('link', { name: 'Shopping cart' }).click();
      await page.waitForURL(/\/cart/);
      await page.locator('[aria-label="Quantity"]').first().waitFor();
      await page.waitForTimeout(500);
      const lines = await page.locator('[aria-label="Quantity"]').count();
      check(lines === 1, `cart holds only the new book (the first order emptied it) - found ${lines} line(s)`);
      await pause();
      await page.getByRole('button', { name: 'Proceed to checkout' }).click();
      await page.waitForURL(/\/checkout/);
      await page.getByRole('heading', { name: 'Address', exact: true }).waitFor();

      await page.waitForFunction(() => document.querySelector('#firstName')?.value !== '');
      check(await page.getByLabel('Use Saved Address').isChecked(), '"Use Saved Address" is ticked because the first order saved an address');
      check((await page.locator('#firstName').inputValue()) === address.firstName
        && (await page.locator('#city').inputValue()) === address.city, 'the saved address is pre-filled');
      await pause();

      await page.getByPlaceholder('Apply Coupon').fill('WELCOME100');
      await page.getByRole('button', { name: 'Apply', exact: true }).click();
      await page.getByText('WELCOME100 applied').waitFor();
      check(true, 'WELCOME100 (₹100 off orders above ₹300) is applied');
      await pause();
      await page.getByRole('button', { name: /Pay Now/ }).click();
      await page.waitForURL(/\/payment\/\d+/);

      await page.getByRole('tab', { name: 'Cash on delivery', exact: true }).click();
      await page.getByText('Pay in cash when your order is delivered').waitFor();
      check(true, 'Cash on delivery needs no card or UPI details');
      await pause();
      await page.getByRole('button', { name: /Place Order/ }).click();
      await page.waitForURL(/\/confirmation\/\d+/);
      await page.getByText('via Cash on delivery').waitFor();
      check(true, 'confirmation page says "via Cash on delivery"');
      await pause(2500);

      await page.getByRole('link', { name: 'My Orders', exact: true }).first().click();
      await page.waitForURL(/\/orders/);
      const orderCards = page.locator('.order-card');
      await orderCards.nth(1).waitFor();
      check((await orderCards.count()) === 2, 'My Orders lists both orders');
      check((await orderCards.first().innerText()).includes('Beneath the Stars'), 'the newest (Cash on delivery) order is at the top');
      check((await orderCards.allInnerTexts()).every((t) => t.includes('CONFIRMED')), 'both orders are CONFIRMED');
      await orderCards.first().scrollIntoViewIfNeeded();
      await pause(3500);
    });
  }

  await step('Network calls vs database rows', async () => {
    await page.waitForTimeout(600);
    await Promise.all(pending);
    calls.sort((a, b) => a.seq - b.seq);
    const logPath = path.resolve(OUT, 'network-log.json');
    const resultPath = path.resolve(OUT, 'db-verification.json');
    const sqlPath = path.resolve(OUT, 'verify.sql');
    fs.writeFileSync(logPath, JSON.stringify({ user: { email: user.email }, calls }, null, 2));
    writeVerifySql(sqlPath);
    check(calls.length > 0, `${calls.length} API calls were captured from the browser`);

    console.log('\n    --- Terminal check: what the API returned vs what PostgreSQL holds ---');
    const run = spawnSync(process.execPath, [path.resolve('../backend/scripts/verify-e2e.mjs'), '--log', logPath, '--out', resultPath], {
      cwd: path.resolve('../backend'),
      stdio: 'inherit',
    });
    const result = JSON.parse(fs.readFileSync(resultPath, 'utf8'));

    await page.setContent(renderReport(result), { waitUntil: 'load' });
    await pause(2500);
    await scrollReport();

    if (DBEAVER) {
      console.log(openDbeaver(sqlPath) ? '    DBeaver launched with verify.sql (run it with Alt+X)' : '    DBeaver not available - the terminal check above is the database verification');
      await pause(3000);
    }
    check(run.status === 0, `all ${result.checks.length} network-vs-database checks match`);
  });

} catch {
  process.exitCode = 1;
} finally {
  const video = RECORD ? page.video() : null;
  await context.close();
  if (browser) await browser.close();
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} steps passed${failed ? ' - stopped at the first failure' : ''}`);
  console.log(`Test account used: ${user.email}`);
  if (video) console.log(`Video saved to: ${await video.path()}`);
}
