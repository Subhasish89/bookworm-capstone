import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:5173';
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
const results = [];
const step = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` – ${detail}` : ''}`);
};

try {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.fill('input[name="email"]', 'demo@bookworm.test');
  await page.fill('input[name="password"]', 'password123');
  await page.click('button[type="submit"]');
  await page.waitForURL(`${BASE}/`, { timeout: 10000 });
  step('login redirects to home', true);

  await page.goto(`${BASE}/catalogue?category=7`, { waitUntil: 'networkidle' });
  const firstAdd = page.getByRole('button', { name: 'Add to cart' }).first();
  await firstAdd.click();
  await page.getByRole('status').waitFor({ timeout: 5000 });
  step('add to cart from catalogue', true);

  await page.goto(`${BASE}/cart`, { waitUntil: 'networkidle' });
  const cartCount = await page.locator('[aria-label="Quantity"]').count();
  step('cart shows items', cartCount > 0, `${cartCount} line(s)`);

  await page.click('text=Proceed to checkout');
  await page.waitForURL(`${BASE}/checkout`);
  await page.getByPlaceholder('Apply Coupon').fill('BOOKS10');
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await page.getByText('BOOKS10 applied').waitFor({ timeout: 5000 });
  step('coupon applied on checkout', true);

  await page.getByRole('button', { name: /Pay Now/ }).click();
  await page.waitForURL(/\/payment\/\d+/, { timeout: 10000 });
  step('checkout creates pending order and opens payment', true, page.url());

  await page.getByRole('tab', { name: 'UPI' }).click();
  await page.fill('input[name="upiId"]', 'demo@okbank');
  await page.getByRole('button', { name: /Pay Now/ }).click();
  await page.waitForURL(/\/confirmation\/\d+/, { timeout: 10000 });
  await page.waitForSelector('h2:has-text("successful")', { timeout: 10000 });
  await page.getByText('Thank you for shopping with Book Worm!').waitFor({ timeout: 5000 });
  const confirmText = await page.textContent('h2');
  step('payment redirects to confirmation', confirmText.includes('successful'), confirmText);

  await page.goto(`${BASE}/wishlist`, { waitUntil: 'networkidle' });
  const wished = await page.getByRole('link', { name: 'Beneath the Stars' }).count();
  step('wishlist shows seeded books', wished > 0);

  await page.goto(`${BASE}/orders`, { waitUntil: 'networkidle' });
  const orderCards = await page.locator('.order-card').count();
  step('order appears in history', orderCards > 0, `${orderCards} order(s)`);
} catch (err) {
  step('flow completed without error', false, err.message.split('\n')[0]);
  await page.screenshot({ path: 'walkthrough-failure.png', fullPage: true });
} finally {
  await browser.close();
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} steps passed`);
  process.exitCode = failed ? 1 : 0;
}
