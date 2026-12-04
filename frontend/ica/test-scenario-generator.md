# Input for the ICA "Test Scenario Generator" agent

Paste everything below into the agent.

## Task
Generate end-to-end business test scenarios for the web application "Book Worm" (an online bookstore).
For each scenario give: ID, title, priority (P1/P2/P3), preconditions, steps, expected result, and whether it is a
positive, negative or boundary case. Group scenarios by feature. Do not invent features that are not listed here.

## Application
React single-page app (Vite) + Express REST API + PostgreSQL. Currency is INR. A visitor can browse without an account;
cart, wishlist, checkout, orders and reviews need a logged-in user.

## Features and rules
1. **Account**: register (full name >= 2 chars, valid e-mail, password 8-72 chars, duplicate e-mail rejected), log in, log out. Wrong credentials show "Invalid email or password". A guest who clicks "Add to Cart" is sent to the login page.
2. **Catalogue**: search by title or author (search-as-you-type), filters for language (English, Hindi, Marathi, Tamil, Telugu, Malayalam, Bengali, Other), format (Paperback, Hardcover, eBook, Audiobook), price range (Under 199, 200-399, 400-599, 600-999, Above 1000), brand, category sidebar, sort (relevance, popularity, price low-high, price high-low, newest, rating). "Reset all filters" and a no-results state. Out-of-stock books cannot be added to the cart.
3. **Book page**: details, About the writer, Reviews, Related reads, Add to Cart, Add to Wishlist. A logged-in user can post a review (star rating 1-5 required, text 5-100 characters).
4. **Wishlist**: heart toggle on every book card and the book page; a "My Wishlist (n)" count in the navbar; the list is saved per user on the server and survives a reload; items can be removed or added to the cart.
5. **Cart**: quantity 1-10 per book and never above stock; remove; subtotal; proceed to checkout.
6. **Checkout**: address form (first name, last name, address, e-mail, city, 6-digit PIN, 10-digit phone with country code, state, country); "Use Saved Address" after a first order; coupons BOOKWORM100 (Rs 100 off), BOOKS10 (10% off, max Rs 200), WELCOME100 (Rs 100 off, orders above Rs 300), READMORE15 (15% off, max Rs 300, orders above Rs 700); invalid coupon rejected; gift points (1 point = Rs 1, only if the user has a balance); tax 12%; delivery Rs 40 below Rs 499 subtotal, free from Rs 499.
7. **Payment**: Credit card, Debit card (Luhn-valid card number, name, CVV 3-4 digits, expiry MM/YYYY not in the past), UPI (name@bank), Wallet (Paytm, PhonePe, Amazon Pay, Mobikwik), Cash on delivery ("Place Order"). Stock is reduced and the cart emptied only after a successful payment.
8. **Confirmation and My Orders**: success page with order number, date, delivery date, items and "Total paid ... via <method>". My Orders lists orders; an order can be cancelled within 48 hours (stock and gift points are restored); "Buy it again" re-adds the items; recommendations are based on order history.

## Out of scope
Real payment gateways, e-mail or SMS delivery, admin screens.

## Already automated by the Playwright demo script
Register, wrong-password login, all catalogue filters and sort orders, wishlist add/remove/reload, review posting, cart quantity, checkout validation, BOOKS10 and WELCOME100 coupons, card/UPI validation errors, UPI payment, Cash on delivery payment, My Orders. Highlight scenarios that are NOT in this list.
