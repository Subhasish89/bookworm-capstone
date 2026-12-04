import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';

export const SESSION_COOKIE = 'bookworm_session';
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;

export function assertAuthConfig() {
  if (!process.env.AUTH_SECRET || process.env.AUTH_SECRET.length < 32) {
    throw new Error('AUTH_SECRET must be set to at least 32 characters (see .env.example)');
  }
}

export const hashPassword = (password) => bcrypt.hash(password, 12);
export const verifyPassword = (password, hash) => bcrypt.compare(password, hash);

function sign(payload) {
  return crypto.createHmac('sha256', process.env.AUTH_SECRET).update(payload).digest('base64url');
}

function createSessionToken(userId) {
  const payload = Buffer.from(JSON.stringify({ sub: userId, exp: Date.now() + SESSION_TTL_MS })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

function readSessionUserId(token) {
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return null;
  const given = Buffer.from(signature);
  const expected = Buffer.from(sign(payload));
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;
  try {
    const { sub, exp } = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return exp > Date.now() ? sub : null;
  } catch {
    return null;
  }
}

function readCookie(header, name) {
  for (const part of (header ?? '').split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return rest.join('=');
  }
  return null;
}

// Secure cookies are only sent over HTTPS, so enable the flag in production only.
const secureFlag = () => (process.env.NODE_ENV === 'production' ? '; Secure' : '');

export function setSessionCookie(res, userId) {
  const token = createSessionToken(userId);
  res.append('Set-Cookie', `${SESSION_COOKIE}=${token}; HttpOnly${secureFlag()}; SameSite=Strict; Path=/; Max-Age=${SESSION_TTL_MS / 1000}`);
}

export function clearSessionCookie(res) {
  res.append('Set-Cookie', `${SESSION_COOKIE}=; HttpOnly${secureFlag()}; SameSite=Strict; Path=/; Max-Age=0`);
}

export function requireAuth(req, res, next) {
  const token = readCookie(req.headers.cookie, SESSION_COOKIE);
  const userId = token ? readSessionUserId(token) : null;
  if (!userId) return res.status(401).json({ error: 'Please log in to continue' });
  req.userId = userId;
  next();
}
