import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from './useAuth.js';
import { WishlistContext } from './wishlistContextValue.js';

export function WishlistProvider({ children }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [books, setBooks] = useState([]);

  useEffect(() => {
    let active = true;
    if (user) {
      api.wishlist()
        .then((data) => active && setBooks(data.books))
        .catch(() => active && setBooks([]));
    }
    return () => {
      active = false;
    };
  }, [user]);

  const visible = useMemo(() => (user ? books : []), [user, books]);
  const has = useCallback((bookId) => visible.some((b) => b.id === bookId), [visible]);

  const toggle = useCallback(
    async (book) => {
      if (!user) return navigate('/login');
      const data = has(book.id) ? await api.removeFromWishlist(book.id) : await api.addToWishlist(book.id);
      setBooks(data.books);
    },
    [user, has, navigate],
  );

  const value = useMemo(() => ({ books: visible, count: visible.length, has, toggle }), [visible, has, toggle]);
  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>;
}
