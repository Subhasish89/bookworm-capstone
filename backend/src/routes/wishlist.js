import { Router } from 'express';
import { pool } from '../db.js';
import { requireAuth } from '../auth.js';
import { HttpError, parseId } from '../util.js';
import { BOOK_SELECT, toBook } from './catalog.js';

const router = Router();
router.use(requireAuth);

async function loadWishlist(userId) {
  const { rows } = await pool.query(
    `${BOOK_SELECT} JOIN wishlist_items w ON w.book_id = b.id
     WHERE w.user_id = $1
     ORDER BY w.created_at DESC, b.id DESC`,
    [userId],
  );
  return { books: rows.map(toBook) };
}

router.get('/', async (req, res) => {
  res.json(await loadWishlist(req.userId));
});

router.put('/:bookId', async (req, res) => {
  const bookId = parseId(req.params.bookId);
  if (bookId === null) throw new HttpError(404, 'Book not found');
  const { rowCount } = await pool.query(
    `INSERT INTO wishlist_items (user_id, book_id)
     SELECT $1::int, b.id FROM books b WHERE b.id = $2
     ON CONFLICT DO NOTHING`,
    [req.userId, bookId],
  );
  if (!rowCount) {
    const { rowCount: exists } = await pool.query('SELECT 1 FROM books WHERE id = $1', [bookId]);
    if (!exists) throw new HttpError(404, 'Book not found');
  }
  res.json(await loadWishlist(req.userId));
});

router.delete('/:bookId', async (req, res) => {
  const bookId = parseId(req.params.bookId);
  if (bookId !== null) {
    await pool.query('DELETE FROM wishlist_items WHERE user_id = $1 AND book_id = $2', [req.userId, bookId]);
  }
  res.json(await loadWishlist(req.userId));
});

export default router;
