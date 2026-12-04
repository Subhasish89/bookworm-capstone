import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, formatINR, formatDate } from '../api.js';
import { useCart } from '../context/useCart.js';
import { useAuth } from '../context/useAuth.js';
import BookCard from '../components/BookCard.jsx';
import BookCover from '../components/BookCover.jsx';

export default function OrdersPage() {
  const [orders, setOrders] = useState(null);
  const [recs, setRecs] = useState([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const { refreshCart } = useCart();
  const { refreshUser } = useAuth();
  const navigate = useNavigate();

  const load = () =>
    Promise.all([api.orders(), api.recommendations()]).then(([o, r]) => {
      setOrders(o.orders);
      setRecs(r.books);
    });

  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, []);

  const run = async (action, success) => {
    setError('');
    setMessage('');
    try {
      await action();
      setMessage(success);
    } catch (e) {
      setError(e.message);
    }
  };

  const handleCancel = (order) =>
    run(async () => {
      await api.cancelOrder(order.id);
      await load();
      await refreshUser();
    }, `Order #${order.id} has been cancelled`);

  const handleBuyAgain = (order) =>
    run(async () => {
      await api.buyAgain(order.id);
      await refreshCart();
      navigate('/cart');
    }, '');

  if (error && !orders) return <p className="alert alert-error" role="alert">{error}</p>;
  if (!orders) return <p className="muted">Loading orders…</p>;

  return (
    <>
      <h1>My Orders</h1>
      {message && <p className="alert alert-success" role="status">{message}</p>}
      {error && <p className="alert alert-error" role="alert">{error}</p>}

      {orders.length === 0 && (
        <p className="muted">You have not placed any orders yet. <Link to="/catalogue">Browse books</Link></p>
      )}

      {orders.map((order) => (
        <article key={order.id} className="order-card">
          <header className="order-header">
            <div>
              <strong>Order #{order.id}</strong>
              <p className="muted small">Placed {formatDate(order.createdAt)} · Status: {order.status}</p>
            </div>
            <strong>{formatINR(order.total)}</strong>
          </header>
          <ul className="order-items">
            {order.items.map((item) => (
              <li key={item.bookId}>
                <div className="cover-dot">
                  <BookCover book={item} />
                </div>
                <div>
                  <Link to={`/books/${item.bookId}`}>{item.title}</Link>
                  <p className="muted small">Qty {item.quantity} · {formatINR(item.unitPrice)} · Delivery by {formatDate(item.expectedDelivery)}</p>
                </div>
              </li>
            ))}
          </ul>
          <div className="actions">
            <button type="button" className="btn btn-primary" onClick={() => handleBuyAgain(order)}>Buy it again</button>
            {order.cancellable && (
              <button type="button" className="btn btn-ghost" onClick={() => handleCancel(order)}>Cancel order</button>
            )}
          </div>
        </article>
      ))}

      {recs.length > 0 && (
        <section className="shelf">
          <h2>Recommended based on your order history</h2>
          <div className="grid grid-cols-1 gap-x-5 gap-y-6 sm:grid-cols-2 xl:grid-cols-3">
            {recs.map((book) => (
              <BookCard key={book.id} book={book} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
