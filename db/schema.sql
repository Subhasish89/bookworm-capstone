-- Book Worm e-bookstore schema and seed data
-- Run against the "bookworm" database:
--   psql -U postgres -d bookworm -f db/schema.sql

DROP TABLE IF EXISTS wishlist_items CASCADE;
DROP TABLE IF EXISTS reviews CASCADE;
DROP TABLE IF EXISTS writers CASCADE;
DROP TABLE IF EXISTS payments CASCADE;
DROP TABLE IF EXISTS order_items CASCADE;
DROP TABLE IF EXISTS orders CASCADE;
DROP TABLE IF EXISTS cart_items CASCADE;
DROP TABLE IF EXISTS addresses CASCADE;
DROP TABLE IF EXISTS books CASCADE;
DROP TABLE IF EXISTS brands CASCADE;
DROP TABLE IF EXISTS categories CASCADE;
DROP TABLE IF EXISTS users CASCADE;

CREATE TABLE users (
  id             SERIAL PRIMARY KEY,
  full_name      VARCHAR(120) NOT NULL,
  email          VARCHAR(160) NOT NULL UNIQUE,
  password_hash  VARCHAR(100) NOT NULL,
  gift_points    INTEGER NOT NULL DEFAULT 0 CHECK (gift_points >= 0),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE categories (
  id    SERIAL PRIMARY KEY,
  name  VARCHAR(80) NOT NULL UNIQUE
);

CREATE TABLE brands (
  id    SERIAL PRIMARY KEY,
  name  VARCHAR(120) NOT NULL UNIQUE
);

CREATE TABLE books (
  id                  SERIAL PRIMARY KEY,
  title               VARCHAR(200) NOT NULL,
  author              VARCHAR(120) NOT NULL,
  description         TEXT NOT NULL,
  category_id         INTEGER NOT NULL REFERENCES categories(id),
  brand_id            INTEGER NOT NULL REFERENCES brands(id),
  price               NUMERIC(10,2) NOT NULL CHECK (price >= 0),
  format              VARCHAR(30) NOT NULL,        -- Paperback, Hardcover, eBook
  language            VARCHAR(40) NOT NULL DEFAULT 'English',
  rating              NUMERIC(2,1) NOT NULL DEFAULT 0 CHECK (rating BETWEEN 0 AND 5),
  copies_sold         INTEGER NOT NULL DEFAULT 0,
  stock               INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  delivery_days       INTEGER NOT NULL DEFAULT 3,  -- tentative delivery window
  cover_color        VARCHAR(7) NOT NULL DEFAULT '#1f2937',   -- cover background
  cover_fg           VARCHAR(7) NOT NULL DEFAULT '#ffffff',   -- cover title and author colour
  cover_accent       VARCHAR(7) NOT NULL DEFAULT '#ffffff',   -- cover motif colour
  cover_motif        VARCHAR(20) NOT NULL DEFAULT 'book',     -- one of the motifs in frontend/src/components/BookCover.jsx
  bestseller          BOOLEAN NOT NULL DEFAULT FALSE,
  new_launch          BOOLEAN NOT NULL DEFAULT FALSE,
  recommended         BOOLEAN NOT NULL DEFAULT FALSE
);

-- Author profiles shown in "About the writer"; matched to books.author by name.
CREATE TABLE writers (
  name      VARCHAR(120) PRIMARY KEY,
  location  VARCHAR(80) NOT NULL DEFAULT 'India',
  bio       TEXT NOT NULL
);

CREATE TABLE reviews (
  id          SERIAL PRIMARY KEY,
  book_id     INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  user_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
  author_name VARCHAR(120) NOT NULL,
  rating      INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body        VARCHAR(100) NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE addresses (
  id          SERIAL PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  full_name   VARCHAR(120) NOT NULL,
  phone       VARCHAR(20) NOT NULL,
  line1       VARCHAR(200) NOT NULL,
  line2       VARCHAR(200),
  city        VARCHAR(80) NOT NULL,
  state       VARCHAR(80) NOT NULL,
  pin         VARCHAR(10) NOT NULL,
  country     VARCHAR(80) NOT NULL DEFAULT 'India'
);

CREATE TABLE cart_items (
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  book_id     INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  quantity    INTEGER NOT NULL CHECK (quantity > 0),
  PRIMARY KEY (user_id, book_id)
);

CREATE TABLE wishlist_items (
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  book_id     INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, book_id)
);

CREATE TABLE orders (
  id                SERIAL PRIMARY KEY,
  user_id           INTEGER NOT NULL REFERENCES users(id),
  address_id        INTEGER NOT NULL REFERENCES addresses(id),
  status            VARCHAR(20) NOT NULL DEFAULT 'PENDING_PAYMENT'
                    CHECK (status IN ('PENDING_PAYMENT', 'CONFIRMED', 'CANCELLED')),
  subtotal          NUMERIC(10,2) NOT NULL,
  tax               NUMERIC(10,2) NOT NULL,
  delivery_charge   NUMERIC(10,2) NOT NULL DEFAULT 0,
  discount          NUMERIC(10,2) NOT NULL DEFAULT 0,
  gift_points_used  INTEGER NOT NULL DEFAULT 0,
  total             NUMERIC(10,2) NOT NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  cancelled_at      TIMESTAMPTZ
);

CREATE TABLE order_items (
  id                 SERIAL PRIMARY KEY,
  order_id           INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  book_id            INTEGER NOT NULL REFERENCES books(id),
  quantity           INTEGER NOT NULL CHECK (quantity > 0),
  unit_price         NUMERIC(10,2) NOT NULL,
  expected_delivery  DATE NOT NULL
);

CREATE TABLE payments (
  id              SERIAL PRIMARY KEY,
  order_id        INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  method          VARCHAR(20) NOT NULL CHECK (method IN ('CREDIT_CARD', 'DEBIT_CARD', 'UPI', 'WALLET', 'CASH_ON_DELIVERY')),
  amount          NUMERIC(10,2) NOT NULL,
  status          VARCHAR(20) NOT NULL DEFAULT 'SUCCESS' CHECK (status IN ('SUCCESS', 'FAILED')),
  transaction_ref VARCHAR(40) NOT NULL UNIQUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_reviews_book ON reviews(book_id);
CREATE INDEX idx_books_category ON books(category_id);
CREATE INDEX idx_books_brand ON books(brand_id);
CREATE INDEX idx_orders_user ON orders(user_id);
CREATE INDEX idx_order_items_order ON order_items(order_id);

-- ---------------------------------------------------------------
-- Seed data
-- ---------------------------------------------------------------

INSERT INTO categories (name) VALUES
  ('Romance'), ('Mystery'), ('Science Fiction'), ('Fantasy'), ('Historical'),
  ('Biography'), ('Self-help'), ('Memoir'), ('Travel'), ('Cooking'),
  ('Children''s'), ('Young Adult'), ('Comics & Graphic Novels'), ('Poetry'),
  ('Drama'), ('Science'), ('Philosophy'), ('Religion'), ('Language Learning');

INSERT INTO brands (name) VALUES
  ('Penguin Haus'), ('Sahitya Press'), ('ARC Publishers'), ('Ember House'),
  ('Lumen Books'), ('Northwind Media');

-- Demo user. Password for all demo accounts: password123
INSERT INTO users (full_name, email, password_hash, gift_points) VALUES
  ('Demo Reader', 'demo@bookworm.test', '$2b$10$PI77hj8yJC1l/MF/xQntie/zhHWji4UcMtsqciO1O8sg6n7LLL77a', 250);

INSERT INTO addresses (user_id, full_name, phone, line1, line2, city, state, pin, country) VALUES
  (1, 'Demo Reader', '+919876543210', '12 MG Road', 'Near Central Park', 'Bengaluru', 'Karnataka', '560001', 'India'),
  (1, 'Demo Reader', '+919876543210', '45 Park Street', NULL, 'Kolkata', 'West Bengal', '700016', 'India');

-- Books: (title, author, description, category, brand, price, format, language, rating, copies_sold, stock, delivery_days, color, bestseller, new_launch, recommended)
INSERT INTO books (title, author, description, category_id, brand_id, price, format, language, rating, copies_sold, stock, delivery_days, cover_color, bestseller, new_launch, recommended) VALUES
  ('The Art of Focus', 'Arjun Patel', 'Practical guide to mastering focus and boosting productivity every day.',
     (SELECT id FROM categories WHERE name='Self-help'), (SELECT id FROM brands WHERE name='Penguin Haus'),
     399, 'Paperback', 'English', 4.5, 820, 40, 3, '#f5efe0', FALSE, FALSE, TRUE),
  ('The Art of Learning', 'Raj Patel', 'Master the mindset and methods for effective lifelong learning.',
     (SELECT id FROM categories WHERE name='Self-help'), (SELECT id FROM brands WHERE name='Penguin Haus'),
     259, 'Paperback', 'English', 4.3, 610, 35, 3, '#c0392b', FALSE, FALSE, TRUE),
  ('The Path to Success', 'James Wright', 'A practical guide to achieving goals with clarity and confidence.',
     (SELECT id FROM categories WHERE name='Self-help'), (SELECT id FROM brands WHERE name='Ember House'),
     359, 'Paperback', 'English', 4.4, 740, 25, 4, '#1b7f8c', FALSE, FALSE, TRUE),
  ('The Midnight Hour', 'James Adams', 'Haunting tale of a man''s journey through the shadows of a forgotten past.',
     (SELECT id FROM categories WHERE name='Mystery'), (SELECT id FROM brands WHERE name='Lumen Books'),
     299, 'Paperback', 'English', 4.2, 1290, 50, 3, '#0f2b3d', TRUE, FALSE, FALSE),
  ('Beneath the Stars', 'Jessica Martin', 'A heartwarming tale where two souls discover who they need.',
     (SELECT id FROM categories WHERE name='Romance'), (SELECT id FROM brands WHERE name='Ember House'),
     499, 'Hardcover', 'English', 4.6, 980, 18, 4, '#8e2c1f', TRUE, FALSE, FALSE),
  ('The Final Frontier', 'Laura Mitchell', 'A mission to space secrets to change humanity forever.',
     (SELECT id FROM categories WHERE name='Science Fiction'), (SELECT id FROM brands WHERE name='Northwind Media'),
     359, 'Paperback', 'English', 4.4, 1100, 30, 3, '#1d3557', TRUE, FALSE, FALSE),
  ('Joy of Minimalism', 'Daniel Reed', 'Declutter your life to uncover peace, clarity, and joy.',
     (SELECT id FROM categories WHERE name='Self-help'), (SELECT id FROM brands WHERE name='ARC Publishers'),
     149, 'Paperback', 'English', 4.7, 145, 60, 2, '#f4c20d', FALSE, TRUE, TRUE),
  ('The Vanishing House', 'Clara Nelson', 'A chilling mystery unfolds within a house that disappears.',
     (SELECT id FROM categories WHERE name='Mystery'), (SELECT id FROM brands WHERE name='Lumen Books'),
     99, 'eBook', 'English', 4.1, 320, 999, 0, '#1c3b3a', FALSE, TRUE, FALSE),
  ('The Lost Kitten', 'Emily Parker', 'A heartwarming tale of courage, friendship, and feline adventure.',
     (SELECT id FROM categories WHERE name='Children''s'), (SELECT id FROM brands WHERE name='Sahitya Press'),
     339, 'Hardcover', 'English', 4.8, 410, 22, 3, '#e8711a', FALSE, TRUE, FALSE),
  ('Ashes of Ardent Sky', 'Maya Iyer', 'An epic fantasy of a kingdom reborn from its own ruins.',
     (SELECT id FROM categories WHERE name='Fantasy'), (SELECT id FROM brands WHERE name='Lumen Books'),
     449, 'Paperback', 'English', 4.4, 560, 27, 4, '#4b2e83', FALSE, FALSE, FALSE),
  ('Letters from Kolkata', 'Anita Sen', 'Poetry and prose on the streets, rains and river of a city.',
     (SELECT id FROM categories WHERE name='Poetry'), (SELECT id FROM brands WHERE name='Sahitya Press'),
     199, 'Paperback', 'English', 4.0, 230, 45, 3, '#7a1f3d', FALSE, FALSE, FALSE),
  ('Wings of Steel', 'Vikram Rao', 'The biography of a pioneer aviator who changed the skies.',
     (SELECT id FROM categories WHERE name='Biography'), (SELECT id FROM brands WHERE name='Northwind Media'),
     549, 'Hardcover', 'English', 4.5, 480, 12, 5, '#3a4a5c', FALSE, FALSE, FALSE),
  ('Simple Sourdough', 'Chef Lena Brandt', 'Step-by-step recipes for artisan bread at home.',
     (SELECT id FROM categories WHERE name='Cooking'), (SELECT id FROM brands WHERE name='Ember House'),
     279, 'Paperback', 'English', 4.3, 390, 33, 3, '#b7791f', FALSE, FALSE, FALSE),
  ('Pages of Yesterday', 'Rohan Das', 'A memoir of growing up between two cities and two languages.',
     (SELECT id FROM categories WHERE name='Memoir'), (SELECT id FROM brands WHERE name='Sahitya Press'),
     329, 'Paperback', 'English', 4.2, 275, 28, 3, '#2d6a4f', FALSE, FALSE, FALSE),
  ('Clean Code Companion', 'Robert Hale', 'Practical principles for writing readable, maintainable software.',
     (SELECT id FROM categories WHERE name='Science'), (SELECT id FROM brands WHERE name='Northwind Media'),
     599, 'Paperback', 'English', 4.6, 1570, 40, 2, '#111827', TRUE, FALSE, FALSE),
  ('Meditations for Beginners', 'Priya Nair', 'An accessible introduction to philosophy and calm living.',
     (SELECT id FROM categories WHERE name='Philosophy'), (SELECT id FROM brands WHERE name='Penguin Haus'),
     229, 'Paperback', 'English', 4.1, 205, 38, 3, '#6b4f2a', FALSE, FALSE, FALSE),
  ('Spanish in 30 Days', 'Elena Ruiz', 'A structured course for learning Spanish quickly.',
     (SELECT id FROM categories WHERE name='Language Learning'), (SELECT id FROM brands WHERE name='Lumen Books'),
     319, 'Paperback', 'English', 4.0, 150, 26, 4, '#d1495b', FALSE, FALSE, FALSE),
  ('Monsoon Trails', 'Amit Kumar', 'Travel notes from the Western Ghats in the rainy season.',
      (SELECT id FROM categories WHERE name='Travel'), (SELECT id FROM brands WHERE name='Sahitya Press'),
      299, 'eBook', 'English', 3.9, 90, 999, 0, '#2a9d8f', FALSE, FALSE, FALSE);

-- Cover styles (background, title colour, motif colour, motif). Nine come from the reference
-- bookstore seed (books.json); the other nine were picked from the same motif set.
UPDATE books AS b SET cover_fg = v.fg, cover_accent = v.accent, cover_motif = v.motif, cover_color = v.bg
FROM (VALUES
  ('Joy of Minimalism', '#fdd10b', '#1a1a1a', '#1a1a1a', 'sun'),
  ('The Art of Focus', '#f4f0e8', '#1a1a1a', '#d9392b', 'target'),
  ('The Art of Learning', '#d93a22', '#ffffff', '#f9c74f', 'bulb'),
  ('The Path to Success', '#0e7490', '#fde047', '#fde047', 'arrow'),
  ('The Midnight Hour', '#14213d', '#e5e5e5', '#fca311', 'moon'),
  ('Beneath the Stars', '#7b2d4f', '#ffe8d6', '#ffb4a2', 'stars'),
  ('The Final Frontier', '#0b3d6b', '#ffffff', '#ff7b54', 'rocket'),
  ('The Vanishing House', '#10302b', '#cfe8dc', '#7fb99f', 'house'),
  ('The Lost Kitten', '#f97316', '#fff7ed', '#fff7ed', 'cat'),
  ('Ashes of Ardent Sky', '#4b2e83', '#ffffff', '#fbbf24', 'crown'),
  ('Letters from Kolkata', '#7a1f3d', '#f5e6c8', '#e9c46a', 'waves'),
  ('Wings of Steel', '#3a4a5c', '#ffffff', '#cbd5e1', 'rocket'),
  ('Simple Sourdough', '#b7791f', '#fff7ed', '#fff7ed', 'leaf'),
  ('Pages of Yesterday', '#2d6a4f', '#f1faee', '#e9c46a', 'book'),
  ('Clean Code Companion', '#111827', '#f9fafb', '#38bdf8', 'bulb'),
  ('Meditations for Beginners', '#6b4f2a', '#f5e6c8', '#e9c46a', 'sun'),
  ('Spanish in 30 Days', '#d1495b', '#ffffff', '#fde047', 'globe'),
  ('Monsoon Trails', '#2a9d8f', '#ffffff', '#e0f2f1', 'waves')
) AS v(title, bg, fg, accent, motif)
WHERE b.title = v.title;

-- Extra catalogue so every toolbar filter has results: all languages (including "Other"),
-- all formats (including Audiobook), every price band, every category and an out-of-stock title.
INSERT INTO books (title, author, description, category_id, brand_id, price, format, language, rating,
                   copies_sold, stock, delivery_days, cover_color, cover_fg, cover_accent, cover_motif,
                   bestseller, new_launch, recommended)
SELECT v.title, v.author, v.description, c.id, br.id, v.price, v.format, v.language, v.rating,
       v.sold, v.stock, v.days, v.bg, v.fg, v.accent, v.motif, v.best, v.new, v.rec
FROM (VALUES
  -- Hindi
  ('Godaan Reimagined', 'Meera Kapoor', 'A retelling of rural India''s struggles and dignity across generations.', 'Historical', 'Sahitya Press', 249, 'Paperback', 'Hindi', 4.5, 860, 40, 3, '#8b5a2b', '#fff7e6', '#f4d58d', 'leaf', TRUE, FALSE, FALSE),
  ('Gita Saar', 'Swami Anand', 'The essence of the Gita explained in simple, everyday Hindi.', 'Religion', 'Sahitya Press', 159, 'Paperback', 'Hindi', 4.8, 1500, 80, 3, '#b45309', '#fffbeb', '#fde68a', 'sun', TRUE, FALSE, FALSE),
  ('Chacha Detective', 'Vikram Shah', 'Laugh-out-loud capers of a small-town detective and his nephew.', 'Comics & Graphic Novels', 'Sahitya Press', 129, 'Paperback', 'Hindi', 4.2, 610, 45, 3, '#f77f00', '#ffffff', '#fcbf49', 'target', FALSE, FALSE, FALSE),
  ('Antariksh Yatra', 'Rahul Verma', 'A space adventure in Hindi for curious young minds.', 'Science Fiction', 'Sahitya Press', 229, 'Paperback', 'Hindi', 4.0, 200, 30, 3, '#1d3557', '#f1faee', '#ffb703', 'rocket', FALSE, FALSE, FALSE),
  ('Manzil Ki Awaaz', 'Rohan Gupta', 'Motivational talks to keep you going when the path is long.', 'Self-help', 'Sahitya Press', 99, 'Audiobook', 'Hindi', 4.1, 380, 999, 0, '#e85d04', '#ffffff', '#ffba08', 'sun', FALSE, TRUE, FALSE),
  -- Marathi
  ('Chhaava Ki Gatha', 'Rahul Verma', 'A gripping account of a warrior king and the empire he defended.', 'Biography', 'Sahitya Press', 399, 'Hardcover', 'Marathi', 4.6, 720, 20, 4, '#9c2a1a', '#ffffff', '#f9c74f', 'crown', TRUE, FALSE, FALSE),
  ('Majha Gaav', 'Karan Mehta', 'A memoir of growing up in a village in Maharashtra.', 'Memoir', 'Sahitya Press', 249, 'Paperback', 'Marathi', 4.3, 240, 26, 3, '#386641', '#f2e8cf', '#a7c957', 'house', FALSE, FALSE, FALSE),
  -- Tamil
  ('Ponniyin Echoes', 'Lakshmi Iyer', 'Intrigue and romance in the court of an ancient Tamil dynasty.', 'Historical', 'Penguin Haus', 549, 'Paperback', 'Tamil', 4.7, 640, 18, 5, '#143d59', '#f4b41a', '#f4b41a', 'crown', FALSE, FALSE, TRUE),
  ('Kutti Yaanai', 'Tina Bose', 'A baby elephant''s first monsoon, told in rhyme.', 'Children''s', 'Sahitya Press', 149, 'Hardcover', 'Tamil', 4.7, 510, 36, 3, '#2a9d8f', '#ffffff', '#ffe66d', 'heart', FALSE, TRUE, FALSE),
  -- Telugu / Malayalam / Bengali
  ('Vennela Rathri', 'Sunita Joshi', 'Moonlit stories of love and loss from a coastal Telugu village.', 'Romance', 'Lumen Books', 199, 'Paperback', 'Telugu', 4.2, 310, 35, 4, '#4a1942', '#ffe8f0', '#ff9ebb', 'moon', FALSE, FALSE, FALSE),
  ('Kayal Kadha', 'Aditya Kulkarni', 'A boatman''s tale along the backwaters of Kerala.', 'Travel', 'Ember House', 329, 'Paperback', 'Malayalam', 4.3, 260, 22, 4, '#0b6e4f', '#e8fff6', '#a7f3d0', 'waves', FALSE, FALSE, FALSE),
  ('Pather Panchali Nights', 'Subrata Sen', 'Lyrical essays on childhood, trains and the Bengal countryside.', 'Poetry', 'Sahitya Press', 179, 'Paperback', 'Bengali', 4.4, 410, 50, 3, '#3d405b', '#f4f1de', '#e07a5f', 'book', FALSE, TRUE, FALSE),
  -- Other languages
  ('Cien Noches', 'Elena Ruiz', 'Short stories from Madrid, to be read one night at a time.', 'Drama', 'Lumen Books', 289, 'Paperback', 'Spanish', 4.0, 120, 15, 6, '#7f1d1d', '#fef3c7', '#fbbf24', 'stars', FALSE, FALSE, FALSE),
  ('Tokyo Tides', 'Karan Mehta', 'A travel diary of small towns and tea houses across Japan.', 'Travel', 'Northwind Media', 459, 'Hardcover', 'Japanese', 4.5, 190, 12, 7, '#1e3a5f', '#ffffff', '#f87171', 'waves', FALSE, FALSE, FALSE),
  -- Audiobooks
  ('The Focus Hour', 'Arjun Patel', 'A narrated companion to The Art of Focus in ten short sessions.', 'Self-help', 'Penguin Haus', 149, 'Audiobook', 'English', 4.4, 520, 999, 0, '#222831', '#eeeeee', '#00adb5', 'bulb', FALSE, TRUE, TRUE),
  ('Whispers in Room 12', 'Lakshmi Iyer', 'A full-cast audio mystery set in a seaside hotel.', 'Mystery', 'Lumen Books', 189, 'Audiobook', 'English', 4.3, 270, 999, 0, '#1b1b2f', '#e0e0e0', '#c77dff', 'house', FALSE, FALSE, FALSE),
  -- Young adult, comics, drama, religion
  ('Starlight Academy', 'Nora Ellis', 'A scholarship student discovers the school''s hidden constellation club.', 'Young Adult', 'Ember House', 349, 'Paperback', 'English', 4.5, 930, 28, 3, '#2b2d6e', '#ffffff', '#ffd166', 'stars', TRUE, FALSE, TRUE),
  ('The Last Locker', 'Nora Ellis', 'Secrets, friendship and one final year of high school.', 'Young Adult', 'Penguin Haus', 299, 'Paperback', 'English', 4.1, 450, 0, 3, '#264653', '#ffffff', '#e9c46a', 'book', FALSE, FALSE, FALSE),
  ('Captain Cosmos Vol. 1', 'Vikram Shah', 'An astronaut-turned-superhero battles space pirates.', 'Comics & Graphic Novels', 'Northwind Media', 449, 'Paperback', 'English', 4.6, 1200, 30, 3, '#0d1b2a', '#ffffff', '#ffd60a', 'rocket', TRUE, FALSE, FALSE),
  ('The Final Curtain', 'Devika Menon', 'A theatre troupe stages its last play, and every secret comes out.', 'Drama', 'Lumen Books', 379, 'Paperback', 'English', 4.4, 330, 24, 4, '#590d22', '#fff0f3', '#ff758f', 'crown', FALSE, FALSE, FALSE),
  ('The Quiet Path', 'Swami Anand', 'Teachings on stillness, compassion and daily practice.', 'Religion', 'Penguin Haus', 219, 'Paperback', 'English', 4.6, 780, 60, 3, '#6f4e37', '#fff8e7', '#e9c46a', 'sun', FALSE, FALSE, TRUE),
  -- Price bands: under 199, 400-599, 600-999, above 1000
  ('Pocket Poems', 'Ishita Das', 'One hundred tiny poems for a busy day.', 'Poetry', 'Ember House', 79, 'eBook', 'English', 4.0, 540, 999, 0, '#ffb703', '#023047', '#023047', 'leaf', FALSE, FALSE, FALSE),
  ('Chai at Midnight', 'Sunita Joshi', 'Two strangers, one late-night tea stall.', 'Romance', 'Ember House', 189, 'eBook', 'English', 4.4, 700, 999, 0, '#9d0208', '#fff1e6', '#ffba08', 'heart', TRUE, TRUE, FALSE),
  ('Learn Tamil Fast', 'Pooja Sharma', 'A pocket phrasebook and grammar guide for travellers.', 'Language Learning', 'ARC Publishers', 129, 'eBook', 'English', 4.0, 95, 999, 0, '#0077b6', '#ffffff', '#caf0f8', 'globe', FALSE, FALSE, FALSE),
  ('Dragons of the Deccan', 'Aria Stone', 'A young cartographer maps a land where dragons sleep.', 'Fantasy', 'Lumen Books', 499, 'Paperback', 'English', 4.5, 880, 33, 3, '#3a0ca3', '#ffffff', '#4cc9f0', 'crown', FALSE, TRUE, FALSE),
  ('Letters from the Raj', 'Henry Collins', 'Letters from a colonial clerk reveal a vanishing world.', 'Historical', 'Penguin Haus', 429, 'Paperback', 'English', 4.1, 155, 19, 4, '#5f0f40', '#fff', '#fb8b24', 'book', FALSE, FALSE, FALSE),
  ('Cooking Across India', 'Anita Rao', 'Regional recipes from twenty-eight states and union territories.', 'Cooking', 'Ember House', 799, 'Hardcover', 'English', 4.6, 560, 16, 4, '#bc4749', '#f2e8cf', '#a7c957', 'leaf', FALSE, FALSE, FALSE),
  ('The Philosopher''s Notebook', 'Marcus Hale', 'Essays and exercises on living a deliberate life.', 'Philosophy', 'Lumen Books', 649, 'Hardcover', 'English', 4.2, 170, 14, 4, '#33415c', '#ffffff', '#ffd166', 'bulb', FALSE, FALSE, FALSE),
  ('Atlas of Indian Art', 'Meera Kapoor', 'A lavishly illustrated collector''s edition covering 5,000 years of art.', 'Historical', 'ARC Publishers', 1299, 'Hardcover', 'English', 4.7, 95, 8, 6, '#264653', '#ffffff', '#e9c46a', 'globe', FALSE, FALSE, FALSE),
  ('Applied Data Science', 'Dr. Nikhil Sen', 'A hardcover reference for statistics and machine learning in practice.', 'Science', 'Northwind Media', 1499, 'Hardcover', 'English', 4.5, 210, 10, 5, '#0b132b', '#ffffff', '#5bc0be', 'target', FALSE, FALSE, FALSE)
) AS v(title, author, description, category, brand, price, format, language, rating, sold, stock, days, bg, fg, accent, motif, best, new, rec)
JOIN categories c ON c.name = v.category
JOIN brands br ON br.name = v.brand;

-- Writer profiles. Daniel Reed's bio comes from the reference bookstore seed; the rest
-- use the reference's generic bio built from the author's category.
INSERT INTO writers (name, bio)
SELECT b.author,
       b.author || ' is a published author whose work spans ' || MIN(c.name) ||
       '. Readers appreciate the clear voice and the thoughtful, well-researched storytelling.'
FROM books b JOIN categories c ON c.id = b.category_id
GROUP BY b.author;

UPDATE writers SET location = 'San Francisco, USA',
  bio = 'Daniel Reed is a writer, minimalist, and productivity coach based in San Francisco. With a passion for intentional living, Daniel has dedicated his career to helping individuals simplify their lives - one habit, one space, and one thought at a time. He is the author of The Joy of Minimalism, an acclaimed guide to decluttering both physically and mentally. His other works include Less, But Better and The Focus Reset, which have helped thousands rethink consumerism, prioritize what truly matters, and build sustainable habits for personal growth.'
WHERE name = 'Daniel Reed';

INSERT INTO reviews (book_id, user_id, author_name, rating, body, created_at) VALUES
  ((SELECT id FROM books WHERE title='Joy of Minimalism'), NULL, 'John Smith', 5,
   'Clear, calming and genuinely practical. Loved it.', NOW() - INTERVAL '5 days'),
  ((SELECT id FROM books WHERE title='Joy of Minimalism'), NULL, 'Priya Nair', 4,
   'Short chapters, easy to finish in a weekend.', NOW() - INTERVAL '12 days'),
  ((SELECT id FROM books WHERE title='The Art of Focus'), NULL, 'Amit Shah', 5,
   'The two-hour deep work routine changed my mornings.', NOW() - INTERVAL '3 days'),
  ((SELECT id FROM books WHERE title='The Midnight Hour'), NULL, 'Sara Khan', 4,
   'Atmospheric and tense. I could not put it down.', NOW() - INTERVAL '8 days'),
  ((SELECT id FROM books WHERE title='Gita Saar'), NULL, 'Ramesh Kulkarni', 5,
   'Simple language and a very clear explanation.', NOW() - INTERVAL '2 days'),
  ((SELECT id FROM books WHERE title='Captain Cosmos Vol. 1'), NULL, 'Dev Malhotra', 5,
   'My kids read it twice in one evening.', NOW() - INTERVAL '6 days');

-- Demo wishlist so the Wishlist page has content on first load.
INSERT INTO wishlist_items (user_id, book_id)
SELECT 1, id FROM books WHERE title IN ('Beneath the Stars', 'Starlight Academy', 'Dragons of the Deccan');

-- Two orders in history so "Buy Again" and "Recommended based on order history" have data.
INSERT INTO orders (user_id, address_id, status, subtotal, tax, delivery_charge, discount, gift_points_used, total, created_at)
VALUES (1, 1, 'CONFIRMED', 508.00, 62.00, 0, 100, 0, 470.00, NOW() - INTERVAL '10 days');

INSERT INTO order_items (order_id, book_id, quantity, unit_price, expected_delivery) VALUES
  (1, (SELECT id FROM books WHERE title='Joy of Minimalism'), 1, 149.00, CURRENT_DATE - INTERVAL '7 days'),
  (1, (SELECT id FROM books WHERE title='The Path to Success'), 1, 359.00, CURRENT_DATE - INTERVAL '7 days');

INSERT INTO payments (order_id, method, amount, status, transaction_ref) VALUES
  (1, 'UPI', 470.00, 'SUCCESS', 'TXN-SEED-0001');
