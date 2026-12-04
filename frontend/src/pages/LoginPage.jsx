import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth.js';

export default function LoginPage() {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ fullName: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from ?? '/';

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'login') await login(form.email, form.password);
      else await register(form.fullName, form.email, form.password);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="mx-auto my-8 max-w-[420px] bg-surface p-8">
      <h1>{mode === 'login' ? 'Log in' : 'Create account'}</h1>
      <p className="text-muted">
        {mode === 'login' ? 'Log in to add books to your cart and check out.' : 'Sign up to start shopping.'}
      </p>
      <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
        {mode === 'register' && (
          <label className="flex flex-col gap-1.5 text-sm text-muted">
            Full name
            <input className="field" name="fullName" value={form.fullName} onChange={handleChange} required minLength={2} />
          </label>
        )}
        <label className="flex flex-col gap-1.5 text-sm text-muted">
          Email
          <input className="field" name="email" type="email" value={form.email} onChange={handleChange} required />
        </label>
        <label className="flex flex-col gap-1.5 text-sm text-muted">
          Password
          <input
            className="field"
            name="password"
            type="password"
            value={form.password}
            onChange={handleChange}
            required
            minLength={8}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          />
        </label>
        {error && <p role="alert" className="border-l-4 border-danger bg-surface-2 px-4 py-3">{error}</p>}
        <button type="submit" className="btn btn-primary w-full" disabled={submitting}>
          {submitting ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create account'}
        </button>
      </form>
      <p className="mt-4 text-sm">
        <span className="text-muted">{mode === 'login' ? 'New here? ' : 'Already have an account? '}</span>
        <button
          type="button"
          className="link-button"
          onClick={() => {
            setError('');
            setMode(mode === 'login' ? 'register' : 'login');
          }}
        >
          {mode === 'login' ? 'Create an account' : 'Log in'}
        </button>
      </p>
      <p className="mt-2 text-sm text-muted">Demo account: demo@bookworm.test / password123</p>
    </section>
  );
}
