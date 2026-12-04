# Input for the ICA "API Testcase Generator" agent

Paste everything below into the agent.

## Task
Generate API test cases (positive, negative, boundary and security) for the Book Worm REST API. For each test case give:
ID, endpoint, method, auth state, request body or query, expected status code and expected response fields.
Use only the endpoints listed here.

## Conventions
- Base URL `http://127.0.0.1:4000/api`, JSON bodies, no API key. The session is an HTTP cookie set by register/login.
- "Auth" = a valid session cookie is required. Without it the API answers `401 {"error":"Please log in to continue"}`.
- Errors are `{"error": "<message>"}`: 400 validation, 401 not logged in, 404 not found, 409 conflict. Unknown `/api/*` paths return 404. Server errors return a generic message (no stack traces).
- Money values are numbers in INR with 2 decimals.

## Endpoints
| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | /health | no | `{status:"ok"}` |
| POST | /auth/register | no | body fullName (>=2), email, password (8-72). 201 `{user}`; 409 duplicate e-mail |
| POST | /auth/login | no | body email, password. 200 `{user}`; 401 "Invalid email or password" |
| POST | /auth/logout | no | clears the cookie |
| GET | /auth/me | yes | `{user:{id,fullName,email,giftPoints}}` |
| GET | /categories, /brands | no | lists |
| GET | /books | no | query: category, brand, language (or `Other`), format, minPrice, maxPrice, q, sort (relevance, popularity, price_asc, price_desc, newest, rating). Max 200 rows |
| GET | /books/home | no | recommended, bestsellers, newLaunches |
| GET | /books/:id | no | book + writer + reviews + related; 404 unknown id |
| POST | /books/:id/reviews | yes | body rating (1-5 integer), text (5-100 chars). 201 `{review}` |
| GET | /recommendations | yes | based on order history |
| GET | /cart | yes | `{items,itemCount,subtotal}` |
| POST | /cart/items | yes | body bookId, quantity (1-10). 201; 409 if out of stock |
| PATCH | /cart/items/:bookId | yes | body quantity 1-10, capped at stock |
| DELETE | /cart/items/:bookId | yes | |
| GET | /wishlist | yes | `{books}` |
| PUT | /wishlist/:bookId | yes | idempotent add; 404 unknown book |
| DELETE | /wishlist/:bookId | yes | idempotent remove |
| GET | /addresses | yes | |
| POST | /addresses | yes | body fullName, phone (+ and 10-15 digits), line1, line2?, city, state, pin (6 digits), country |
| POST | /checkout/quote | yes | body couponCode?, giftPoints?. Returns subtotal, tax, deliveryCharge, discount, giftPointsUsed, total, coupon |
| POST | /checkout | yes | body addressId, couponCode?, giftPoints?. 201 `{order}` with status PENDING_PAYMENT |
| POST | /orders/:id/payments | yes | body method (CREDIT_CARD, DEBIT_CARD, UPI, WALLET, CASH_ON_DELIVERY) and details. 409 if already paid or out of stock |
| GET | /orders, /orders/:id | yes | only the caller's own orders |
| POST | /orders/:id/cancel | yes | only CONFIRMED orders within 48 hours; restores stock and gift points |
| POST | /orders/:id/buy-again | yes | re-adds items to the cart |

## Business rules to verify
- Tax = 12% of subtotal. Delivery = 40 if subtotal < 499, else 0.
- Coupons: BOOKWORM100 flat 100; BOOKS10 10% capped at 200; WELCOME100 flat 100 when subtotal >= 300; READMORE15 15% capped at 300 when subtotal >= 700. Unknown coupon -> 400 "This coupon is not valid".
- Gift points: 1 point = Rs 1, limited by the user's balance and the payable amount.
- Payment `details`: card -> cardNumber (Luhn), cardName, cvv, expiry `MM/YYYY`; UPI -> upiId `name@bank`; WALLET -> wallet one of Paytm, PhonePe, Amazon Pay, Mobikwik; CASH_ON_DELIVERY needs none.
- Order totals: total = subtotal + tax + delivery - discount - giftPointsUsed.

## Security cases to include
Unauthenticated access to every protected endpoint, reading another user's order (expect 404), SQL-injection strings in `q`, `language`, `format`, oversized JSON body (limit 32 kb), malformed JSON (400), non-numeric ids, negative or fractional quantities.
