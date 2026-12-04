import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, formatDate, formatINR } from '../api.js';
import BookCover from '../components/BookCover.jsx';
import Icon from '../components/Icon.jsx';
import { useAuth } from '../context/useAuth.js';
import { useCart } from '../context/useCart.js';

const COUNTRY_CODES = ['+91', '+1', '+44', '+61', '+971'];
const COUNTRIES = ['India', 'United States', 'United Kingdom', 'Australia', 'UAE'];
const STATES = [
  'Andhra Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh',
  'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Odisha', 'Punjab', 'Rajasthan',
  'Tamil Nadu', 'Telangana', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
];
const COUPON_HINTS = 'BOOKWORM100, BOOKS10, WELCOME100, READMORE15';
const EMPTY_FORM = {
  firstName: '', lastName: '', line1: '', email: '', city: '', pin: '',
  countryCode: '+91', phone: '', state: '', country: 'India', remember: true,
};

function formFromAddress(address, email) {
  const [firstName, ...rest] = address.fullName.split(' ');
  const countryCode = COUNTRY_CODES.find((c) => address.phone.startsWith(c)) ?? '+91';
  return {
    firstName,
    lastName: rest.join(' '),
    line1: address.line2 ? `${address.line1}, ${address.line2}` : address.line1,
    email,
    city: address.city,
    pin: address.pin,
    countryCode,
    phone: address.phone.startsWith(countryCode) ? address.phone.slice(countryCode.length) : address.phone.replace(/^\+/, ''),
    state: address.state,
    country: address.country,
    remember: true,
  };
}

function validate(f) {
  const errors = {};
  if (f.firstName.trim().length < 1) errors.firstName = 'First name is required';
  if (f.lastName.trim().length < 1) errors.lastName = 'Last name is required';
  if (!f.line1.trim()) errors.line1 = 'Address is required';
  if (!/^\S+@\S+\.\S+$/.test(f.email)) errors.email = 'Enter a valid e-mail';
  if (!f.city.trim()) errors.city = 'City is required';
  if (!/^\d{6}$/.test(f.pin)) errors.pin = 'Enter a 6-digit PIN';
  if (!/^\d{10}$/.test(f.phone)) errors.phone = 'Enter a 10-digit phone number';
  if (!f.state) errors.state = 'Select a state';
  return errors;
}

function FieldError({ message }) {
  return message ? <p className="mt-1 text-[11px] text-[#ff8389]">{message}</p> : null;
}

export default function CheckoutPage() {
  const { cart, updateQuantity, refreshCart } = useCart();
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();

  const [savedAddress, setSavedAddress] = useState(null);
  const [useSaved, setUseSaved] = useState(false);
  const [form, setForm] = useState({ ...EMPTY_FORM, email: user?.email ?? '' });
  const [touched, setTouched] = useState(false);

  const [couponInput, setCouponInput] = useState('');
  const [coupon, setCoupon] = useState('');
  const [couponError, setCouponError] = useState('');
  const [usePoints, setUsePoints] = useState(false);
  const [pricing, setPricing] = useState(null);

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const pointsBalance = user?.giftPoints ?? 0;
  const email = user?.email ?? '';

  useEffect(() => {
    api.addresses().then((data) => {
      if (!data.addresses.length) return;
      const saved = data.addresses[0];
      setSavedAddress(saved);
      setUseSaved(true);
      setForm(formFromAddress(saved, email));
    });
  }, [email]);

  useEffect(() => {
    let active = true;
    api.quote({ couponCode: coupon, giftPoints: usePoints ? pointsBalance : 0 })
      .then((q) => active && setPricing(q))
      .catch((e) => active && setError(e.message));
    return () => {
      active = false;
    };
  }, [cart, coupon, usePoints, pointsBalance]);

  const errors = touched ? validate(form) : {};
  const set = (name) => (e) => setForm({ ...form, [name]: e.target.value });
  const fieldClass = (name) => (errors[name] ? '!border-[#ff8389]' : '');

  const toggleSaved = (checked) => {
    setUseSaved(checked);
    setForm(checked ? formFromAddress(savedAddress, email) : { ...EMPTY_FORM, email });
  };

  const applyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    setCouponError('');
    if (!code) {
      setCouponError('Enter a coupon code');
      return;
    }
    try {
      await api.quote({ couponCode: code, giftPoints: 0 });
      setCoupon(code);
    } catch (e) {
      setCouponError(e.message);
    }
  };

  const removeCoupon = () => {
    setCoupon('');
    setCouponInput('');
  };

  const payNow = async (e) => {
    e.preventDefault();
    setError('');
    setTouched(true);
    if (!useSaved && Object.keys(validate(form)).length) return;
    setSubmitting(true);
    try {
      let addressId = savedAddress?.id;
      if (!useSaved) {
        const { address } = await api.addAddress({
          fullName: `${form.firstName.trim()} ${form.lastName.trim()}`,
          phone: `${form.countryCode}${form.phone}`,
          line1: form.line1.trim(),
          city: form.city.trim(),
          state: form.state,
          pin: form.pin,
          country: form.country,
        });
        addressId = address.id;
      }
      const { order } = await api.checkout({
        addressId,
        giftPoints: pricing?.giftPointsUsed ?? 0,
        couponCode: coupon || undefined,
      });
      await refreshCart();
      await refreshUser();
      navigate(`/payment/${order.id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const changeQuantity = async (bookId, quantity) => {
    setError('');
    try {
      await updateQuantity(bookId, quantity);
    } catch (e) {
      setError(e.message);
    }
  };

  const deliveryDate = (days) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return formatDate(d.toISOString());
  };

  if (!cart.items.length) {
    return (
      <section className="empty-state">
        <h1>Your cart is empty</h1>
        <Link to="/catalogue" className="btn btn-primary">Browse books</Link>
      </section>
    );
  }

  const disabled = useSaved;

  return (
    <div className="mx-auto max-w-[1400px]">
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link to="/">Home</Link> / <Link to="/cart">Cart</Link> / Checkout
      </nav>
      <h1 className="!mb-3 !text-lg !font-semibold">Shopping Cart</h1>
      {error && <p className="alert alert-error" role="alert">{error}</p>}

      <section className="panel mb-5 !p-3 sm:!p-5" aria-label="Items in your cart">
        <ul className="m-0 grid list-none grid-cols-1 gap-5 p-0 md:grid-cols-2">
          {cart.items.map((item) => (
            <li key={item.bookId} className="flex gap-3 text-xs sm:gap-4">
              <div className="aspect-[2/3] w-24 shrink-0 self-start sm:w-32"><BookCover book={item} /></div>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <h2 className="!m-0 !text-sm !font-medium">{item.title}</h2>
                <p className="text-[#c6c6c6]">by <span className="text-link">{item.author}</span></p>
                <p className="line-clamp-2 text-[11px] text-[#c6c6c6]">{item.description}</p>
                <p className="text-[#c6c6c6]">{item.format}</p>
                <p className="mt-1 text-base font-semibold">{formatINR(item.unitPrice)}</p>
                <p className="text-[11px] text-[#c6c6c6]">Delivery by <strong className="text-white">{deliveryDate(item.deliveryDays)}</strong></p>
                <div className="qty mt-1 self-start">
                  <button type="button" aria-label="Decrease quantity" disabled={item.quantity <= 1} onClick={() => changeQuantity(item.bookId, item.quantity - 1)}>−</button>
                  <span aria-label="Quantity">{item.quantity}</span>
                  <button type="button" aria-label="Increase quantity" disabled={item.quantity >= item.stock || item.quantity >= 10} onClick={() => changeQuantity(item.bookId, item.quantity + 1)}>+</button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_22rem]">
        <section className="panel !p-4 sm:!p-5" aria-labelledby="addr-h">
          <h2 id="addr-h" className="!mb-3 !text-sm !font-semibold">Address</h2>
          <label className={`!mb-4 !inline-flex cursor-pointer !flex-row items-center gap-2 text-xs ${savedAddress ? 'text-text' : 'opacity-50'}`}>
            <input
              type="checkbox"
              className="!h-3.5 !w-3.5 accent-[#0f62fe]"
              checked={useSaved}
              disabled={!savedAddress}
              onChange={(e) => toggleSaved(e.target.checked)}
            />
            Use Saved Address
            {!savedAddress && <span className="text-muted">(none saved yet)</span>}
          </label>

          <form id="address-form" noValidate className="grid gap-x-4 gap-y-3.5 sm:grid-cols-6" onSubmit={payNow}>
            <div className="sm:col-span-2">
              <label htmlFor="firstName">First Name</label>
              <input id="firstName" className={fieldClass('firstName')} value={form.firstName} onChange={set('firstName')} placeholder="First Name" autoComplete="given-name" disabled={disabled} />
              <FieldError message={errors.firstName} />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="lastName">Last Name</label>
              <input id="lastName" className={fieldClass('lastName')} value={form.lastName} onChange={set('lastName')} placeholder="Last Name" autoComplete="family-name" disabled={disabled} />
              <FieldError message={errors.lastName} />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="line1">Address</label>
              <input id="line1" className={fieldClass('line1')} value={form.line1} onChange={set('line1')} placeholder="Address Line" autoComplete="street-address" disabled={disabled} />
              <FieldError message={errors.line1} />
            </div>

            <div className="sm:col-span-3">
              <label htmlFor="email">e-mail</label>
              <input id="email" type="email" className={fieldClass('email')} value={form.email} onChange={set('email')} placeholder="e-mail" autoComplete="email" disabled={disabled} />
              <FieldError message={errors.email} />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="city">City</label>
              <input id="city" className={fieldClass('city')} value={form.city} onChange={set('city')} placeholder="City" autoComplete="address-level2" disabled={disabled} />
              <FieldError message={errors.city} />
            </div>
            <div className="sm:col-span-1">
              <label htmlFor="pin">Pin</label>
              <input id="pin" className={fieldClass('pin')} value={form.pin} onChange={set('pin')} placeholder="000000" inputMode="numeric" maxLength={6} autoComplete="postal-code" disabled={disabled} />
              <FieldError message={errors.pin} />
            </div>

            <div className="sm:col-span-3">
              <label htmlFor="phone">Phone Number</label>
              <div className="flex gap-2">
                <select className="!w-24 shrink-0" value={form.countryCode} onChange={set('countryCode')} aria-label="Country code" disabled={disabled}>
                  {COUNTRY_CODES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <input id="phone" className={fieldClass('phone')} value={form.phone} onChange={set('phone')} placeholder="9876543210" inputMode="tel" maxLength={10} autoComplete="tel-national" disabled={disabled} />
              </div>
              <FieldError message={errors.phone} />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="state">State</label>
              <select id="state" className={fieldClass('state')} value={form.state} onChange={set('state')} disabled={disabled}>
                <option value="" disabled>State</option>
                {STATES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <FieldError message={errors.state} />
            </div>
            <div className="sm:col-span-1">
              <label htmlFor="country">Country</label>
              <select id="country" value={form.country} onChange={set('country')} disabled={disabled}>
                {COUNTRIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>

            <label className="!flex-row cursor-pointer items-center gap-2 text-xs text-text sm:col-span-6">
              <input
                type="checkbox"
                className="!h-3.5 !w-3.5 accent-[#0f62fe]"
                checked={form.remember}
                onChange={(e) => setForm({ ...form, remember: e.target.checked })}
                disabled={disabled}
              />
              Save this address for next time
            </label>
          </form>
        </section>

        <aside className="panel !p-4 sm:!p-5 lg:sticky lg:top-20" aria-labelledby="gt-h">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[6rem_1fr]">
            <div className="hidden self-stretch overflow-hidden bg-[#1b3d5f] sm:block" aria-hidden="true">
              <svg viewBox="0 0 100 160" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
                <rect width="100" height="160" fill="#1b4a7a" />
                <rect x="10" y="20" width="60" height="30" fill="#c8693a" transform="rotate(-12 40 35)" />
                <rect x="22" y="60" width="64" height="22" fill="#e3a72f" />
                <rect x="14" y="82" width="70" height="20" fill="#27628f" />
                <path d="M10 125l40-8 40 8-4 24-36-8-36 8z" fill="#e9dcc2" />
                <circle cx="80" cy="25" r="5" fill="#d6a243" />
              </svg>
            </div>
            <div>
              <h2 id="gt-h" className="!mb-3 !text-sm !font-semibold">Grand Total</h2>
              {pricing && (
                <>
                  <dl className="m-0 space-y-1.5 text-xs">
                    <div className="flex justify-between"><dt>Price ({pricing.itemCount} {pricing.itemCount === 1 ? 'item' : 'items'})</dt><dd className="m-0">{formatINR(pricing.subtotal)}</dd></div>
                    <div className="flex justify-between"><dt>Tax</dt><dd className="m-0">{formatINR(pricing.tax)}</dd></div>
                    <div className="flex justify-between"><dt>Delivery Charges</dt><dd className="m-0 text-[#42be65]">{pricing.deliveryCharge === 0 ? 'Free' : formatINR(pricing.deliveryCharge)}</dd></div>
                  </dl>
                  <dl className="m-0 mt-2 space-y-1.5 border-t border-border pt-2 text-xs">
                    <div className="flex justify-between"><dt>Discount</dt><dd className="m-0">{formatINR(0)}</dd></div>
                    {pricing.discount > 0 && (
                      <div className="flex justify-between text-[#42be65]"><dt>Coupon ({pricing.coupon?.code})</dt><dd className="m-0">-{formatINR(pricing.discount)}</dd></div>
                    )}
                    {pricing.giftPointsUsed > 0 && (
                      <div className="flex justify-between text-[#42be65]"><dt>Gift points ({pricing.giftPointsUsed})</dt><dd className="m-0">-{formatINR(pricing.giftPointsUsed)}</dd></div>
                    )}
                  </dl>
                  <div className="mt-2 flex justify-between border-t border-border pt-2 text-sm font-semibold">
                    <span>Total Amount</span><span>{formatINR(pricing.total)}</span>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="mt-3 border-t border-border pt-3">
            <label htmlFor="coupon">Apply Coupon</label>
            {coupon ? (
              <div className="flex items-center justify-between bg-[#0e2b17] px-3 py-2 text-xs">
                <span><strong>{coupon}</strong> applied{pricing?.coupon ? ` – ${pricing.coupon.description}` : ''}</span>
                <button type="button" className="link-button" onClick={removeCoupon}>Remove</button>
              </div>
            ) : (
              <>
                <div className="flex gap-2">
                  <input
                    id="coupon"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        applyCoupon();
                      }
                    }}
                    placeholder="Apply Coupon"
                    autoComplete="off"
                  />
                  <button type="button" className="btn btn-primary shrink-0" onClick={applyCoupon}>Apply</button>
                </div>
                {couponError && <p className="mt-1 text-[11px] text-[#ff8389]" role="alert">{couponError}</p>}
                <p className="mt-1.5 text-[10px] text-muted">Try: {COUPON_HINTS}</p>
              </>
            )}
          </div>

          <label className={`mt-3 !flex-row cursor-pointer items-start gap-2 border-t border-border pt-3 text-xs text-text ${pointsBalance === 0 ? 'opacity-50' : ''}`}>
            <input
              type="checkbox"
              className="mt-0.5 !h-3.5 !w-3.5 accent-[#0f62fe]"
              checked={usePoints}
              disabled={pointsBalance === 0}
              onChange={(e) => setUsePoints(e.target.checked)}
            />
            <span>Use gift points <span className="text-muted">(balance: {pointsBalance} pts · 1 pt = ₹1)</span></span>
          </label>

          <button type="submit" form="address-form" className="btn btn-primary mt-4 ml-auto min-w-28 justify-between" disabled={submitting}>
            {submitting ? 'Placing order…' : <>Pay Now <Icon name="card" size={14} /></>}
          </button>
        </aside>
      </div>
    </div>
  );
}
