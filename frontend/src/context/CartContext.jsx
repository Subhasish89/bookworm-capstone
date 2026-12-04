import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { useAuth } from './useAuth.js';
import { CartContext } from './cartContextValue.js';

const EMPTY_CART = { items: [], itemCount: 0, subtotal: 0 };

export function CartProvider({ children }) {
  const { user } = useAuth();
  const [cart, setCart] = useState(EMPTY_CART);

  useEffect(() => {
    let active = true;
    if (user) {
      api.cart()
        .then((data) => active && setCart(data))
        .catch(() => active && setCart(EMPTY_CART));
    }
    return () => {
      active = false;
    };
  }, [user]);

  const addToCart = useCallback(async (bookId, quantity = 1) => {
    setCart(await api.addToCart(bookId, quantity));
  }, []);

  const updateQuantity = useCallback(async (bookId, quantity) => {
    setCart(await api.updateCartItem(bookId, quantity));
  }, []);

  const removeFromCart = useCallback(async (bookId) => {
    setCart(await api.removeCartItem(bookId));
  }, []);

  const refreshCart = useCallback(async () => {
    setCart(await api.cart());
  }, []);

  const value = useMemo(
    () => ({ cart: user ? cart : EMPTY_CART, addToCart, updateQuantity, removeFromCart, refreshCart }),
    [cart, user, addToCart, updateQuantity, removeFromCart, refreshCart],
  );
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}
