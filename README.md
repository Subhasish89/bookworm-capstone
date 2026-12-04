# Book Worm – E-Bookstore

Online bookstore where customers browse, select, and buy books. Built as a capstone with an agentic IDE workflow (IBM Bob).

| Layer      | Technology                         |
|------------|------------------------------------|
| Frontend   | React 19, Vite, Tailwind CSS v4, React Router |
| Backend    | Node.js, Express 5, `pg`, bcryptjs |
| Database   | PostgreSQL 16                      |
| Tests      | `node --test` (API integration)    |

## Access points (local)

| Service     | URL / connection                                  | Notes |
|-------------|---------------------------------------------------|-------|
| Frontend    | http://127.0.0.1:5173                             | Vite dev server; proxies `/api` to the API |
| Express API| http://127.0.0.1:4000/api                         | Health check: `GET /api/health` |
| PostgreSQL  | Host `127.0.0.1`, port `5432`, database `bookworm`, user `postgres`, password in `backend/.env` | Use with DBeaver, psql, or any client |

Demo login: **demo@bookworm.test** / **password123** (seeded with 250 gift points and two past orders).

## Prerequisites

- Node.js 20+ (tested with v26.13.1)
- PostgreSQL 16 (tested with 16.16)
- Git

## Setup

### 1. Create the database and load the schema

```powershell
$env:PGPASSWORD = "<your postgres password>"
& "C:\Program Files\PostgreSQL\16\bin\psql.exe" -U postgres -h 127.0.0.1 -c "CREATE DATABASE bookworm;"
& "C:\Program Files\PostgreSQL\16\bin\psql.exe" -U postgres -h 127.0.0.1 -d bookworm -f db/schema.sql
```

`db/schema.sql` drops and recreates all tables, so re-running it resets the data to the seed state.

### 2. Configure and start the API

```powershell
cd backend
npm install
copy .env.example .env   # then set PGPASSWORD and AUTH_SECRET (32+ random characters)
npm start                # http://127.0.0.1:4000
```

Run the API tests against the running server:

```powershell
npm test
```

### 3. Start the frontend

```powershell
cd frontend
npm install
npm run dev              # http://127.0.0.1:5173
```

Other frontend scripts: `npm run build`, `npm run lint`, `npm run preview`.

## End-to-end automation and ICA test-case generation

The demo video is recorded through automation: `frontend/e2e-demo.mjs` (Playwright) drives a real browser through the whole journey, then compares every API call with the PostgreSQL rows it created. `backend/scripts/verify-e2e.mjs` does the database comparison.

```powershell
cd frontend
node e2e-demo.mjs --pay --slow --devtools --dbeaver --ica   # full recorded run
node e2e-demo.mjs --headless --pay                           # quick check, no visible browser
```

Flags: `--pay` (UPI order, then a Cash on delivery order, then My Orders), `--slow`, `--record` (saves a `.webm` of the page), `--devtools` (Chrome DevTools on the Network tab), `--dbeaver` (opens the verification SQL), `--ica`, `--headless`.
The run needs the API on :4000 and the Vite dev server on :5173. Output goes to `frontend/e2e-output/` (git-ignored). Each run leaves a test user and orders in the database, so reload `db/schema.sql` before a final recording.

**ICA agents (AI-augmented test case generator).** `frontend/ica/` holds one input document per agent. Paste the matching file into ICA as the prompt:

| ICA agent | Input file |
|-----------|-----------|
| Test Scenario Generator | `frontend/ica/test-scenario-generator.md` |
| API Testcase Generator | `frontend/ica/api-testcase-generator.md` |
| Test case generator for React | `frontend/ica/react-testcase-generator.md` |

`--ica` adds a first step that shows these agents and files. Set `ICA_URL` (https only) to also open ICA in a tab, and `ICA_WAIT_MS` for how long it stays open. ICA is driven by hand, and no ICA credentials are stored.

## Application walkthrough

1. **Home** – Recommended, Bestsellers this Month, and New Launches shelves.
2. **Log in / Create account** – Session cookie (HttpOnly, SameSite=Strict).
3. **Catalogue** – Filter by category and brand, format, search by title or author, sort by price, rating, or newness.
4. **Book page** – Details, expected delivery date, and related books from the same category.
5. **Cart** – Change quantities or remove items. Stock limits apply.
6. **Checkout** – Choose or add a delivery address, redeem gift points, apply coupon `BOOKWORM100`. Tax is 12%; delivery is free above ₹499.
7. **Payment** – Credit card, debit card, UPI, or wallet. Card numbers are checked with the Luhn algorithm. No card data is stored. This is a simulated gateway.
8. **Confirmation** – Shows the purchased items and expected delivery dates.
9. **My Orders** – Order history, **Buy it again**, **Cancel order** (within 48 hours of purchase, restores stock and gift points), and recommendations based on past orders.

## API reference

All request and response bodies are JSON. Protected routes require the `bookworm_session` cookie, which is set by login or register. Errors return `{ "error": "message" }`.

### Health

| Method | Path          | Auth | Description |
|--------|---------------|------|-------------|
| GET    | `/api/health` | No   | Service status |

### Auth

| Method | Path             | Auth | Body | Response |
|--------|------------------|------|------|----------|
| POST   | `/api/auth/register` | No | `{ fullName, email, password }` (password 8–72 chars) | `201 { user }` |
| POST   | `/api/auth/login`    | No | `{ email, password }` | `200 { user }` |
| POST   | `/api/auth/logout`   | No | – | `204` |
| GET    | `/api/auth/me`       | Yes | – | `200 { user }` |

`user` = `{ id, fullName, email, giftPoints }`

### Catalogue

| Method | Path | Auth | Query / Notes |
|--------|------|------|---------------|
| GET | `/api/categories` | No | `{ categories: [{ id, name }] }` |
| GET | `/api/brands` | No | `{ brands: [{ id, name }] }` |
| GET | `/api/books` | No | `category`, `brand` (ids), `format` (`Paperback`, `Hardcover`, `eBook`), `minPrice`, `maxPrice`, `q` (title/author search), `sort` (`relevance`, `price_asc`, `price_desc`, `rating`, `newest`). Max 200 results. |
| GET | `/api/books/home` | No | `{ recommended, bestsellers, newLaunches }` (up to 6 each) |
| GET | `/api/books/:id` | No | `{ book, related }` (up to 4 related books from the same category). `404` if not found. |
| GET | `/api/recommendations` | Yes | `{ basedOnOrderHistory, books }`. Uses categories from past orders; falls back to editor picks when there is no history. |

A book object includes `id, title, author, description, price, format, language, rating, copiesSold, stock, inStock, deliveryDays, expectedDelivery, coverColor, bestseller, newLaunch, recommended, category: {id, name}, brand: {id, name}`.

### Cart (all require auth)

| Method | Path | Body | Response |
|--------|------|------|----------|
| GET | `/api/cart` | – | Cart (see below) |
| POST | `/api/cart/items` | `{ bookId, quantity }` (1–10) | `201` cart |
| PATCH | `/api/cart/items/:bookId` | `{ quantity }` | cart |
| DELETE | `/api/cart/items/:bookId` | – | cart |

Cart = `{ items: [{ bookId, title, author, coverColor, unitPrice, quantity, stock, lineTotal, deliveryDays }], itemCount, subtotal }`

### Addresses (require auth)

| Method | Path | Body | Response |
|--------|------|------|----------|
| GET | `/api/addresses` | – | `{ addresses }` |
| POST | `/api/addresses` | `{ fullName, phone, line1, line2?, city, state, pin (6 digits), country? }` | `201 { address }` |

### Checkout and orders (require auth)

| Method | Path | Body / Notes | Response |
|--------|------|--------------|----------|
| POST | `/api/checkout` | `{ addressId, giftPoints?, couponCode? }`. Creates a `PENDING_PAYMENT` order from the cart. Gift points are capped by balance and order total. | `201 { order }` |
| POST | `/api/orders/:id/payments` | `{ method, details }`. `method`: `CREDIT_CARD`, `DEBIT_CARD`, `UPI`, `WALLET`. Card details: `cardNumber, cardName, cvv, expiry (MM/YYYY)`. UPI: `upiId`. Wallet: none. Decrements stock, deducts gift points, clears the purchased items from the cart. | `200 { order }` |
| GET | `/api/orders` | Order history, newest first, excluding unpaid checkouts | `{ orders }` |
| GET | `/api/orders/:id` | – | `{ order }` |
| POST | `/api/orders/:id/cancel` | Only within 48 hours of purchase. Restores stock and refunds gift points. | `200 { order }` |
| POST | `/api/orders/:id/buy-again` | Copies the order's items into the cart | `200 { addedItems, cart }` |

Order = `{ id, status (PENDING_PAYMENT, CONFIRMED, CANCELLED), subtotal, tax, deliveryCharge, discount, giftPointsUsed, total, createdAt, cancelledAt, cancellable, items: [{ bookId, title, author, coverColor, quantity, unitPrice, expectedDelivery }] }`

### Error codes

| Status | Meaning |
|--------|---------|
| 400 | Validation failed |
| 401 | Not logged in |
| 404 | Not found (or not owned by the user) |
| 409 | Conflict (duplicate email, out of stock, already paid, cancel window passed) |
| 500 | Unexpected error (details logged server-side only) |

## Project structure

```
bookworm-capstone/
├── db/schema.sql          Tables, seed data
├── backend/
│   ├── src/
│   │   ├── server.js      Entry point
│   │   ├── app.js         Express app and routes
│   │   ├── db.js          PostgreSQL pool and transactions
│   │   ├── auth.js        Password hashing, signed session cookie
│   │   ├── util.js        Validation helpers
│   │   └── routes/        auth, catalog, cart, checkout
│   └── test/api.test.js   Integration tests
└── frontend/
    ├── vite.config.js     Tailwind plugin, /api proxy
    └── src/
        ├── api.js         API client
        ├── context/       Auth and cart state
        ├── components/    Layout, BookCard, ProtectedRoute
        └── pages/         Home, Catalogue, Book, Cart, Checkout, Payment, Confirmation, Orders, Login
```

## Security notes

- Passwords hashed with bcrypt (cost 12).
- Session token is HMAC-SHA256 signed with `AUTH_SECRET`, expires after 8 hours.
- Cookie is `HttpOnly` and `SameSite=Strict`; `Secure` is set when `NODE_ENV=production`.
- The API binds to `127.0.0.1` only.
- Card data is validated but never stored.
- `.env` is git-ignored.
- The demo database password (`postgres`) and demo account are for local development only. Change both before any shared or production deployment.
