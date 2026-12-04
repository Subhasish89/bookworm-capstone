import { Router } from 'express';
import { pool } from '../db.js';
import { requireAuth } from '../auth.js';
import { HttpError, cleanText, optionalId, optionalPrice, parseId } from '../util.js';

const router = Router();

export const BOOK_SELECT = `
  SELECT b.id, b.title, b.author, b.description, b.price, b.format, b.language, b.rating,
         b.copies_sold, b.stock, b.delivery_days, b.cover_color, b.cover_fg, b.cover_accent, b.cover_motif,
         b.bestseller, b.new_launch, b.recommended,
         c.id AS category_id, c.name AS category, br.id AS brand_id, br.name AS brand
  FROM books b
  JOIN categories c ON c.id = b.category_id
  JOIN brands br ON br.id = b.brand_id`;

const MAIN_LANGUAGES = ['English', 'Hindi', 'Marathi', 'Tamil', 'Telugu', 'Malayalam', 'Bengali'];

const SORTS = {
  relevance: 'b.bestseller DESC, b.copies_sold DESC',
  popularity: 'b.copies_sold DESC',
  price_asc: 'b.price ASC',
  price_desc: 'b.price DESC',
  rating: 'b.rating DESC',
  newest: 'b.new_launch DESC, b.id DESC',
};

export function coverStyle(row) {
  return { bg: row.cover_color, fg: row.cover_fg, accent: row.cover_accent, motif: row.cover_motif };
}

export function toBook(row) {
  const expectedDelivery = new Date();
  expectedDelivery.setDate(expectedDelivery.getDate() + row.delivery_days);
  return {
    id: row.id,
    title: row.title,
    author: row.author,
    description: row.description,
    price: Number(row.price),
    format: row.format,
    language: row.language,
    rating: Number(row.rating),
    copiesSold: row.copies_sold,
    stock: row.stock,
    inStock: row.stock > 0,
    deliveryDays: row.delivery_days,
    expectedDelivery: expectedDelivery.toISOString(),
    cover: coverStyle(row),
    bestseller: row.bestseller,
    newLaunch: row.new_launch,
    recommended: row.recommended,
    category: { id: row.category_id, name: row.category },
    brand: { id: row.brand_id, name: row.brand },
  };
}

router.get('/categories', async (req, res) => {
  const { rows } = await pool.query('SELECT id, name FROM categories ORDER BY name');
  res.json({ categories: rows });
});

router.get('/brands', async (req, res) => {
  const { rows } = await pool.query('SELECT id, name FROM brands ORDER BY name');
  res.json({ brands: rows });
});

router.get('/books', async (req, res) => {
  const { category, brand, format, language, minPrice, maxPrice, q, sort } = req.query;
  const filters = [];
  const params = [];
  const param = (value) => {
    params.push(value);
    return `$${params.length}`;
  };

  const categoryId = optionalId(category, 'category');
  const brandId = optionalId(brand, 'brand');
  const min = optionalPrice(minPrice, 'minPrice');
  const max = optionalPrice(maxPrice, 'maxPrice');
  if (categoryId !== undefined) filters.push(`b.category_id = ${param(categoryId)}`);
  if (brandId !== undefined) filters.push(`b.brand_id = ${param(brandId)}`);
  if (format) filters.push(`b.format = ${param(String(format))}`);
  if (language === 'Other') filters.push(`b.language NOT IN (${MAIN_LANGUAGES.map(param).join(', ')})`);
  else if (language) filters.push(`b.language = ${param(String(language))}`);
  if (min !== undefined) filters.push(`b.price >= ${param(min)}`);
  if (max !== undefined) filters.push(`b.price <= ${param(max)}`);

  const search = cleanText(q, 100).replace(/[%_\\]/g, '\\$&');
  if (search) {
    const p = param(`%${search}%`);
    filters.push(`(b.title ILIKE ${p} OR b.author ILIKE ${p})`);
  }

  const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
  const orderBy = Object.hasOwn(SORTS, sort) ? SORTS[sort] : SORTS.relevance;
  const { rows } = await pool.query(`${BOOK_SELECT} ${where} ORDER BY ${orderBy} LIMIT 200`, params);
  res.json({ books: rows.map(toBook) });
});

router.get('/books/home', async (req, res) => {
  const [recommended, bestsellers, newLaunches] = await Promise.all(
    ['recommended', 'bestseller', 'new_launch'].map((flag) =>
      pool.query(`${BOOK_SELECT} WHERE b.${flag} = TRUE ORDER BY b.id LIMIT 6`),
    ),
  );
  res.json({
    recommended: recommended.rows.map(toBook),
    bestsellers: bestsellers.rows.map(toBook),
    newLaunches: newLaunches.rows.map(toBook),
  });
});

router.get('/books/:id', async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) throw new HttpError(404, 'Book not found');

  const { rows } = await pool.query(`${BOOK_SELECT} WHERE b.id = $1`, [id]);
  if (!rows[0]) throw new HttpError(404, 'Book not found');

  const related = await pool.query(
    `${BOOK_SELECT} WHERE b.category_id = $1 AND b.id <> $2 ORDER BY b.rating DESC LIMIT 3`,
    [rows[0].category_id, id],
  );
  const [writer, reviews] = await Promise.all([
    pool.query('SELECT name, location, bio FROM writers WHERE name = $1', [rows[0].author]),
    pool.query(
      'SELECT id, author_name, rating, body, created_at FROM reviews WHERE book_id = $1 ORDER BY created_at DESC LIMIT 50',
      [id],
    ),
  ]);
  res.json({
    book: toBook(rows[0]),
    related: related.rows.map(toBook),
    writer: writer.rows[0] ?? null,
    reviews: reviews.rows.map(toReview),
  });
});

const toReview = (row) => ({
  id: row.id,
  author: row.author_name,
  rating: row.rating,
  text: row.body,
  date: row.created_at,
});

router.post('/books/:id/reviews', requireAuth, async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) throw new HttpError(404, 'Book not found');

  const rating = Number(req.body?.rating);
  const text = cleanText(req.body?.text, 100);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new HttpError(400, 'Please choose a star rating');
  if (text.length < 5) throw new HttpError(400, 'Write at least 5 characters');

  const { rows } = await pool.query(
    `INSERT INTO reviews (book_id, user_id, author_name, rating, body)
     SELECT b.id, u.id, u.full_name, $3, $4 FROM books b, users u WHERE b.id = $1 AND u.id = $2
     RETURNING id, author_name, rating, body, created_at`,
    [id, req.userId, rating, text],
  );
  if (!rows[0]) throw new HttpError(404, 'Book not found');
  res.status(201).json({ review: toReview(rows[0]) });
});

router.get('/recommendations', requireAuth, async (req, res) => {
  const { rows } = await pool.query(
    `${BOOK_SELECT}
     WHERE b.stock > 0
       AND b.category_id IN (
         SELECT b2.category_id FROM order_items oi
         JOIN books b2 ON b2.id = oi.book_id
         JOIN orders o ON o.id = oi.order_id
         WHERE o.user_id = $1)
       AND b.id NOT IN (
         SELECT oi.book_id FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         WHERE o.user_id = $1)
     ORDER BY b.rating DESC, b.copies_sold DESC
     LIMIT 6`,
    [req.userId],
  );

  if (rows.length) {
    return res.json({ basedOnOrderHistory: true, books: rows.map(toBook) });
  }
  const fallback = await pool.query(`${BOOK_SELECT} WHERE b.recommended = TRUE ORDER BY b.rating DESC LIMIT 6`);
  res.json({ basedOnOrderHistory: false, books: fallback.rows.map(toBook) });
});

export default router;
