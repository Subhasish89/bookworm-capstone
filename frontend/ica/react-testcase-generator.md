# Input for the ICA "Test Case Generator for React" agent

Paste everything below into the agent.

## Task
Generate UI test cases for the React front end of "Book Worm". Output Playwright-style test cases (title, steps,
expected result, suggested selector or accessible role/name). Prefer role- and label-based locators. Do not invent pages.

## Stack
React 19, react-router-dom 7, Vite, Tailwind CSS 4. State is held in three React contexts: `AuthContext`, `CartContext`,
`WishlistContext`. Pages use `fetch` to `/api/*` (proxied to the Express API). Dark theme.

## Routes and components
| Route | Page | Access | Key UI |
|---|---|---|---|
| `/` | HomePage | public | hero "Discover your next read"; shelves "Recommended for You", "Bestsellers this Month", "New Launches"; BookCard grid |
| `/login` | LoginPage | public | toggle Log in / Create account; fields fullName, email, password; error alert; demo account hint |
| `/catalogue` | CataloguePage | public | category sidebar; toolbar: Search, Language, Format, Price Range, Brand, Sort by; "N books found" + "Reset all filters"; no-results state with "Clear filters"; status message after Add to Cart |
| `/books/:id` | BookPage | public | title, price, delivery date, Add to Cart, Add to Wishlist / In Wishlist; About the writer; Reviews form (textarea 5-100 chars with counter, 5 star radio buttons, Submit) and list; Related reads |
| `/wishlist` | WishlistPage | login | "My Wishlist (n)", BookCard grid, empty state with "Browse books", "View cart" link after adding |
| `/cart` | CartPage | login | line items with Decrease/Increase quantity, Remove, Order summary, "Proceed to checkout" |
| `/checkout` | CheckoutPage | login | cart items with stepper; Address form (First Name, Last Name, Address, e-mail, City, Pin, Phone + country code, State, Country, "Save this address for next time"); "Use Saved Address"; Grand Total (Price, Tax, Delivery Charges, Discount, Coupon, Gift points, Total Amount); Apply Coupon + Apply; "Use gift points"; "Pay Now" |
| `/payment/:orderId` | PaymentPage | login | "Complete Payment", "Payable Amount"; tabs Credit card, Debit card, UPI, Wallet, Cash on delivery; "Pay Now" / "Place Order" |
| `/confirmation/:orderId` | ConfirmationPage | login | success heading, "Thank you for shopping with Book Worm!", order number/date/delivery, items, "Total paid ... via ...", "Continue your Shopping" |
| `/orders` | OrdersPage | login | order cards with status, "Buy it again", "Cancel order" (within 48 h), recommendations |

Shared: `Layout` (navbar with Catalogue, My Orders, My Wishlist (n), Cart with count badge, user name, Log out / Log in), `BookCard` (cover, title, author, description, format, category and language, price, delivery date, Add to Cart, heart toggle with aria-label "Add to wishlist" / "Remove from wishlist"), `BookCover`, `ProtectedRoute` (redirects guests to `/login`), `Backdrop` (illustrated background on payment and confirmation).

## Cover these UI behaviours
- Form validation messages (checkout address, review, login) and disabled states (out-of-stock Add to Cart, "Use Saved Address" before a first order, "Use gift points" with zero balance, Submit review until a star is chosen).
- Navbar counters update immediately after cart and wishlist changes and after reload.
- Protected routes redirect guests; after login the user returns to the page they wanted.
- Responsive layout: card grid 1 / 2 / 3 columns, checkout columns stack on small screens.
- Accessibility: roles `tab`, `tablist`, `radio`, `alert`, `status`; labels on every input.
