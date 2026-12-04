import { Router } from 'express';
import { pool } from '../db.js';
import { requireAuth } from '../auth.js';
import { HttpError, parseId, round2 } from '../util.js';
import { coverStyle } from './catalog.js';

const router = Router();
router.use(requireAuth);

const MAX_LINE_QUANTITY = 10;

export async function loadCart(userId) {
  const { rows } = await pool.query(
    `SELECT ci.quantity, b.id AS book_id, b.title, b.author, b.description, b.format, b.price,
            b.cover_color, b.cover_fg, b.cover_accent, b.cover_motif, b.stock, b.delivery_days
     FROM cart_items ci
     JOIN books b ON b.id = ci.book_id
     WHERE ci.user_id = $1
     ORDER BY b.title`,
    [userId],
  );
  const items = rows.map((r) => {
    const unitPrice = Number(r.price);
    return {
      bookId: r.book_id,
      title: r.title,
      author: r.author,
      description: r.description,
      format: r.format,
      cover: coverStyle(r),
      unitPrice,
      quantity: r.quantity,
      stock: r.stock,
      lineTotal: round2(unitPrice * r.quantity),
      deliveryDays: r.delivery_days,
    };
  });
  return {
    items,
    itemCount: items.reduce((sum, i) => sum + i.quantity, 0),
    subtotal: round2(items.reduce((sum, i) => sum + i.lineTotal, 0)),
  };
}

function parseQuantity(value) {
  const quantity = Number(value);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_LINE_QUANTITY) {
    throw new HttpError(400, `Quantity must be between 1 and ${MAX_LINE_QUANTITY}`);
  }
  return quantity;
}

router.get('/', async (req, res) => {
  res.json(await loadCart(req.userId));
});

router.post('/items', async (req, res) => {
  const bookId = parseId(req.body?.bookId);
  if (bookId === null) throw new HttpError(400, 'Invalid book');
  const quantity = parseQuantity(req.body?.quantity ?? 1);

  const { rowCount } = await pool.query(
    `INSERT INTO cart_items (user_id, book_id, quantity)
     SELECT $1::int, b.id, LEAST($3::int, b.stock)
     FROM books b WHERE b.id = $2 AND b.stock > 0
     ON CONFLICT (user_id, book_id) DO UPDATE
       SET quantity = GREATEST(1, LEAST(cart_items.quantity + EXCLUDED.quantity,
                       (SELECT stock FROM books WHERE id = EXCLUDED.book_id)))`,
    [req.userId, bookId, quantity],
  );
  if (!rowCount) throw new HttpError(409, 'This book is out of stock or does not exist');
  res.status(201).json(await loadCart(req.userId));
});

router.patch('/items/:bookId', async (req, res) => {
  const bookId = parseId(req.params.bookId);
  if (bookId === null) throw new HttpError(404, 'Item not in cart');
  const quantity = parseQuantity(req.body?.quantity);

  const { rowCount } = await pool.query(
    `UPDATE cart_items ci
     SET quantity = GREATEST(1, LEAST($3::int, b.stock))
     FROM books b
     WHERE ci.book_id = b.id AND ci.user_id = $1 AND ci.book_id = $2`,
    [req.userId, bookId, quantity],
  );
  if (!rowCount) throw new HttpError(404, 'Item not in cart');
  res.json(await loadCart(req.userId));
});

router.delete('/items/:bookId', async (req, res) => {
  const bookId = parseId(req.params.bookId);
  if (bookId !== null) {
    await pool.query('DELETE FROM cart_items WHERE user_id = $1 AND book_id = $2', [req.userId, bookId]);
  }
  res.json(await loadCart(req.userId));
});

export default router;
