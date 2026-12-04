import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, formatINR } from '../api.js';
import Backdrop from '../components/Backdrop.jsx';
import Icon from '../components/Icon.jsx';
import { useAuth } from '../context/useAuth.js';

const METHODS = [
  { value: 'CREDIT_CARD', label: 'Credit card' },
  { value: 'DEBIT_CARD', label: 'Debit card' },
  { value: 'UPI', label: 'UPI' },
  { value: 'WALLET', label: 'Wallet' },
  { value: 'CASH_ON_DELIVERY', label: 'Cash on delivery' },
];
const WALLETS = ['Paytm', 'PhonePe', 'Amazon Pay', 'Mobikwik'];

const EMPTY_DETAILS = { cardNumber: '', cardName: '', expiry: '', cvv: '', upiId: '', wallet: '' };

export default function PaymentPage() {
  const { orderId } = useParams();
  const [method, setMethod] = useState('CREDIT_CARD');
  const [details, setDetails] = useState(EMPTY_DETAILS);
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { refreshUser } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    api.order(orderId)
      .then((data) => setOrder(data.order))
      .catch((e) => setError(e.message));
  }, [orderId]);

  const handlePay = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await api.pay(orderId, method, details);
      await refreshUser();
      navigate(`/confirmation/${orderId}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const change = (e) => setDetails({ ...details, [e.target.name]: e.target.value });

  if (!order && !error) return <p className="muted">Loading order…</p>;
  if (!order) return <p className="alert alert-error" role="alert">Order not found.</p>;
  if (order.status !== 'PENDING_PAYMENT') {
    return (
      <section className="empty-state">
        <h1>This order is already paid</h1>
        <button type="button" className="btn btn-primary" onClick={() => navigate('/orders')}>View my orders</button>
      </section>
    );
  }

  return (
    <Backdrop>
    <section className="payment-card">
      <div className="payment-header">
        <h2>Complete Payment</h2>
        <strong>Payable Amount: {formatINR(order.total)}</strong>
      </div>
      <div className="payment-body">
        <div className="method-tabs" role="tablist">
          {METHODS.map((m) => (
            <button
              key={m.value}
              type="button"
              role="tab"
              aria-selected={method === m.value}
              className={method === m.value ? 'active' : ''}
              onClick={() => setMethod(m.value)}
            >
              {m.label}
            </button>
          ))}
        </div>

        <form className="stack" onSubmit={handlePay}>
          {(method === 'CREDIT_CARD' || method === 'DEBIT_CARD') && (
            <div className="form-grid">
              <label>Card Number<input name="cardNumber" placeholder="XXXX XXXX XXXX XXXX" value={details.cardNumber} onChange={change} inputMode="numeric" required /></label>
              <label>Name on Card<input name="cardName" placeholder="Name" value={details.cardName} onChange={change} required /></label>
              <label>CVV<input name="cvv" type="password" placeholder="XXX" value={details.cvv} onChange={change} inputMode="numeric" maxLength={4} required /></label>
              <label>Date of Expiry<input name="expiry" placeholder="MM/YYYY" value={details.expiry} onChange={change} required /></label>
            </div>
          )}
          {method === 'UPI' && (
            <label>UPI ID<input name="upiId" placeholder="name@bank" value={details.upiId} onChange={change} autoComplete="off" required /></label>
          )}
          {method === 'WALLET' && (
            <label>
              Choose wallet
              <select name="wallet" value={details.wallet} onChange={change} required>
                <option value="" disabled>Select a wallet</option>
                {WALLETS.map((w) => <option key={w} value={w}>{w}</option>)}
              </select>
            </label>
          )}
          {method === 'CASH_ON_DELIVERY' && (
            <p className="m-0 text-[#c6c6c6]">Pay in cash when your order is delivered. Please keep the exact amount ready.</p>
          )}

          {error && <p className="alert alert-error" role="alert">{error}</p>}
          <div className="flex justify-end">
            <button type="submit" className="btn btn-primary min-w-32 justify-between" disabled={submitting}>
              {submitting ? 'Processing…' : <>{method === 'CASH_ON_DELIVERY' ? 'Place Order' : 'Pay Now'} <Icon name="lock" size={14} /></>}
            </button>
          </div>
        </form>
        <p className="small muted">Demo gateway: no real money is charged. Card data is validated but never stored.</p>
      </div>
    </section>
    </Backdrop>
  );
}
