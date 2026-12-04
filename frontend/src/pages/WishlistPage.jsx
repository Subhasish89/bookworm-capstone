import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCart } from '../context/useCart.js';
import { useWishlist } from '../context/useWishlist.js';
import BookCard from '../components/BookCard.jsx';

export default function WishlistPage() {
  const { books, count } = useWishlist();
  const { addToCart } = useCart();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const handleAdd = async (book) => {
    setError('');
    try {
      await addToCart(book.id, 1);
      setMessage(`Added "${book.title}" to your cart`);
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <div className="mx-auto max-w-[1100px]">
      <nav className="breadcrumb small"><Link to="/">Home</Link> / My Wishlist</nav>
      <h1 className="!text-lg !font-semibold">
        My Wishlist <span className="text-sm font-normal text-muted">({count})</span>
      </h1>
      {message && <p role="status" className="alert alert-success">{message} · <button type="button" className="link-button" onClick={() => navigate('/cart')}>View cart</button></p>}
      {error && <p role="alert" className="alert alert-error">{error}</p>}

      {books.length > 0 ? (
        <div className="grid grid-cols-1 gap-x-5 gap-y-6 sm:grid-cols-2 xl:grid-cols-3" data-testid="wishlist-items">
          {books.map((book) => (
            <BookCard key={book.id} book={book} onAdd={handleAdd} />
          ))}
        </div>
      ) : (
        <div className="panel grid place-items-center gap-3 p-10 text-center text-sm">
          <p>Your wishlist is empty. Tap the heart on any book to save it here.</p>
          <Link to="/catalogue" className="btn btn-primary">Browse books</Link>
        </div>
      )}
    </div>
  );
}
