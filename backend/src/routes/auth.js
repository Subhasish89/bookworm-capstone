import { Router } from 'express';
import { pool } from '../db.js';
import { requireAuth, setSessionCookie, clearSessionCookie } from '../auth.js';
import { hashPassword, verifyPassword } from '../auth.js';
import { HttpError, cleanText } from '../util.js';

const router = Router();
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const toUser = (row) => ({
  id: row.id,
  fullName: row.full_name,
  email: row.email,
  giftPoints: row.gift_points,
});

router.post('/register', async (req, res) => {
  const fullName = cleanText(req.body?.fullName, 120);
  const email = cleanText(req.body?.email, 160).toLowerCase();
  const password = String(req.body?.password ?? '');

  if (fullName.length < 2) throw new HttpError(400, 'Full name is required');
  if (!EMAIL_PATTERN.test(email)) throw new HttpError(400, 'A valid email is required');
  if (password.length < 8 || password.length > 72) {
    throw new HttpError(400, 'Password must be between 8 and 72 characters');
  }

  const passwordHash = await hashPassword(password);
  try {
    const { rows } = await pool.query(
      'INSERT INTO users (full_name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, full_name, email, gift_points',
      [fullName, email, passwordHash],
    );
    setSessionCookie(res, rows[0].id);
    return res.status(201).json({ user: toUser(rows[0]) });
  } catch (err) {
    if (err.code === '23505') throw new HttpError(409, 'An account with this email already exists');
    throw err;
  }
});

router.post('/login', async (req, res) => {
  const email = cleanText(req.body?.email, 160).toLowerCase();
  const password = String(req.body?.password ?? '');

  const { rows } = await pool.query(
    'SELECT id, full_name, email, gift_points, password_hash FROM users WHERE email = $1',
    [email],
  );
  const user = rows[0];
  const valid = user && (await verifyPassword(password, user.password_hash));
  if (!valid) throw new HttpError(401, 'Invalid email or password');

  setSessionCookie(res, user.id);
  return res.json({ user: toUser(user) });
});

router.post('/logout', (req, res) => {
  clearSessionCookie(res);
  res.status(204).end();
});

router.get('/me', requireAuth, async (req, res) => {
  const { rows } = await pool.query(
    'SELECT id, full_name, email, gift_points FROM users WHERE id = $1',
    [req.userId],
  );
  if (!rows[0]) throw new HttpError(401, 'Please log in to continue');
  res.json({ user: toUser(rows[0]) });
});

export default router;
