import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../context/useAuth.js';
import { useCart } from '../context/useCart.js';
import BookCard from '../components/BookCard.jsx';

function Shelf({ title, books, onAdd }) {
  if (!books?.length) return null;
  return (
    <section className="mt-8">
      <h2 className="mb-4">{title}</h2>
      <div className="grid grid-cols-1 gap-x-5 gap-y-6 sm:grid-cols-2 xl:grid-cols-3">
        {books.map((book) => (
          <BookCard key={book.id} book={book} onAdd={onAdd} />
        ))}
      </div>
    </section>
  );
}

export default function HomePage() {
  const [feed, setFeed] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const { user } = useAuth();
  const { addToCart } = useCart();
  const navigate = useNavigate();

  useEffect(() => {
    api.home().then(setFeed).catch((e) => setError(e.message));
  }, []);

  const handleAdd = async (book) => {
    if (!user) return navigate('/login');
    try {
      await addToCart(book.id, 1);
      setMessage(`Added "${book.title}" to your cart`);
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <>
      <section className="pt-6 pb-2">
        <h1>Discover your next read</h1>
        <p className="text-muted">Browse the catalogue, add books to your basket and check out in a few steps.</p>
      </section>
      {error && <p role="alert" className="my-3 border-l-4 border-danger bg-surface px-4 py-3">{error}</p>}
      {message && <p role="status" className="my-3 border-l-4 border-success bg-surface px-4 py-3">{message}</p>}
      {!feed && !error && <p className="text-muted">Loading books…</p>}
      {feed && (
        <>
          <Shelf title="Recommended for You" books={feed.recommended} onAdd={handleAdd} />
          <Shelf title="Bestsellers this Month" books={feed.bestsellers} onAdd={handleAdd} />
          <Shelf title="New Launches" books={feed.newLaunches} onAdd={handleAdd} />
        </>
      )}
    </>
  );
}
