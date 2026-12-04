import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { formatINR } from '../api.js';
import { useCart } from '../context/useCart.js';
import BookCover from '../components/BookCover.jsx';

export default function CartPage() {
  const { cart, updateQuantity, removeFromCart } = useCart();
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const run = async (action) => {
    setError('');
    try {
      await action();
    } catch (e) {
      setError(e.message);
    }
  };

  if (!cart.items.length) {
    return (
      <section className="empty-state">
        <h1>Your cart is empty</h1>
        <p className="muted">Browse the catalogue to find your next read.</p>
        <Link to="/catalogue" className="btn btn-primary">Browse books</Link>
      </section>
    );
  }

  return (
    <>
      <h1>Shopping Cart</h1>
      {error && <p className="alert alert-error" role="alert">{error}</p>}
      <div className="cart-layout">
        <ul className="cart-list">
          {cart.items.map((item) => (
            <li key={item.bookId} className="cart-item">
              <div className="cart-cover">
                <BookCover book={item} />
              </div>
              <div className="cart-info">
                <Link to={`/books/${item.bookId}`} className="book-title">{item.title}</Link>
                <p className="muted small">by {item.author}</p>
                <p className="price">{formatINR(item.unitPrice)}</p>
                <div className="qty">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    disabled={item.quantity <= 1}
                    onClick={() => run(() => updateQuantity(item.bookId, item.quantity - 1))}
                  >
                    −
                  </button>
                  <span aria-label="Quantity">{item.quantity}</span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    disabled={item.quantity >= item.stock || item.quantity >= 10}
                    onClick={() => run(() => updateQuantity(item.bookId, item.quantity + 1))}
                  >
                    +
                  </button>
                </div>
                <button type="button" className="link-button small" onClick={() => run(() => removeFromCart(item.bookId))}>
                  Remove
                </button>
              </div>
              <p className="line-total">{formatINR(item.lineTotal)}</p>
            </li>
          ))}
        </ul>

        <aside className="summary">
          <h3>Order summary</h3>
          <p className="summary-row"><span>Items ({cart.itemCount})</span><span>{formatINR(cart.subtotal)}</span></p>
          <p className="summary-row muted small">Tax and delivery are calculated at checkout.</p>
          <button type="button" className="btn btn-primary btn-block" onClick={() => navigate('/checkout')}>
            Proceed to checkout
          </button>
        </aside>
      </div>
    </>
  );
}
