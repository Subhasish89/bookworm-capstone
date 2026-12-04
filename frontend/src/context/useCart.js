import { useContext } from 'react';
import { CartContext } from './cartContextValue.js';

export function useCart() {
  return useContext(CartContext);
}
