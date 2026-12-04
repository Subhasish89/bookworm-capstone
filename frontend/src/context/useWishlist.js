import { useContext } from 'react';
import { WishlistContext } from './wishlistContextValue.js';

export function useWishlist() {
  return useContext(WishlistContext);
}
