import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, formatINR, formatDate } from '../api.js';
import BookCover from '../components/BookCover.jsx';
import Backdrop from '../components/Backdrop.jsx';
import Icon from '../components/Icon.jsx';

const METHOD_LABELS = {
  CREDIT_CARD: 'Credit card',
  DEBIT_CARD: 'Debit card',
  UPI: 'UPI',
  WALLET: 'Wallet',
  CASH_ON_DELIVERY: 'Cash on delivery',
};

export default function ConfirmationPage() {
  const { orderId } = useParams();
  const navigate = useNavigate();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.orders()
      .then((data) => setOrder(data.orders.find((o) => String(o.id) === orderId) ?? null))
      .catch((e) => setError(e.message));
  }, [orderId]);

  if (error) return <p className="alert alert-error" role="alert">{error}</p>;
  if (!order) return <p className="muted">Loading confirmation…</p>;

  const lastDelivery = order.items.map((i) => i.expectedDelivery).sort().at(-1);

  return (
    <Backdrop>
    <section className="confirmation-card">
      <span className="check" aria-hidden="true"><Icon name="check" size={22} /></span>
      <h2 className="mx-auto !mb-0 max-w-xs !text-sm">Your purchase of the following reads is successful</h2>
      <p className="mt-3 text-[#c6c6c6]">Thank you for shopping with Book Worm!</p>

      <dl className="m-0 mx-auto mt-3 grid max-w-md grid-cols-1 gap-1 bg-bg p-3 text-left text-xs sm:grid-cols-3 sm:text-center">
        <div><dt className="text-muted">Order number</dt><dd className="m-0 font-semibold break-all">#{order.id}</dd></div>
        <div><dt className="text-muted">Order date</dt><dd className="m-0 font-semibold">{new Date(order.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</dd></div>
        <div><dt className="text-muted">Tentative delivery</dt><dd className="m-0 font-semibold">{formatDate(lastDelivery)}</dd></div>
      </dl>

      <ul className="m-0 mt-5 grid list-none grid-cols-1 gap-4 p-0 text-left text-xs sm:grid-cols-2">
        {order.items.map((item) => (
          <li key={item.bookId} className="flex gap-3">
            <div className="aspect-[2/3] w-24 shrink-0 self-start"><BookCover book={item} /></div>
            <div className="min-w-0">
              <p className="m-0 text-sm font-medium">{item.title}</p>
              <p className="text-[#c6c6c6]">by <span className="text-link">{item.author}</span></p>
              <p className="line-clamp-2 text-[11px] text-[#c6c6c6]">{item.description}</p>
              <p className="mt-0.5 text-[#c6c6c6]">{item.format}</p>
              <p className="mt-1 text-base font-semibold">{formatINR(item.unitPrice)} <span className="text-[11px] font-normal text-muted">× {item.quantity}</span></p>
              <p className="text-[11px] text-[#c6c6c6]">Delivery by <strong className="text-white">{formatDate(item.expectedDelivery)}</strong></p>
            </div>
          </li>
        ))}
      </ul>

      <p className="mt-4 text-[11px] text-muted">
        Total paid <strong className="text-white">{formatINR(order.total)}</strong>
        {order.paymentMethod && <> via {METHOD_LABELS[order.paymentMethod] ?? order.paymentMethod}</>} ·
        You can cancel this order within 48 hours from <Link to="/orders">My Orders</Link>.
      </p>

      <button type="button" className="btn btn-primary mx-auto mt-5 min-w-44 justify-between" onClick={() => navigate('/catalogue')}>
        Continue your Shopping <Icon name="arrow" size={14} />
      </button>
    </section>
    </Backdrop>
  );
}
