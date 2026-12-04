import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth.js';
import { useCart } from '../context/useCart.js';
import { useWishlist } from '../context/useWishlist.js';
import Icon from './Icon.jsx';

const navClass = ({ isActive }) =>
  `no-underline ${isActive ? 'text-[#f4f4f4]' : 'text-muted hover:text-[#f4f4f4]'}`;

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const { cart } = useCart();
  const wishlist = useWishlist();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-10 flex flex-wrap items-center gap-6 border-b border-border bg-black px-5 py-3 max-sm:gap-3">
        <Link to="/" className="text-[1.05rem] font-bold text-[#f4f4f4]">Book Worm</Link>
        <nav className="flex gap-4">
          <NavLink to="/catalogue" className={navClass}>Catalogue</NavLink>
          {user && <NavLink to="/orders" className={navClass}>My Orders</NavLink>}
          {user && (
            <NavLink to="/wishlist" className={navClass}>
              My Wishlist{wishlist.count > 0 && <span className="ml-1 text-xs text-muted">({wishlist.count})</span>}
            </NavLink>
          )}
        </nav>
        <div className="ml-auto flex items-center gap-3 max-sm:ml-0 max-sm:w-full max-sm:justify-end">
          <Link to="/cart" className="relative inline-flex items-center gap-1.5 text-[#f4f4f4]" aria-label="Shopping cart">
            <Icon name="cart" size={18} /> Cart
            {cart.itemCount > 0 && (
              <span className="ml-1 inline-block min-w-5 rounded-full bg-danger px-1.5 text-center text-xs text-white">
                {cart.itemCount}
              </span>
            )}
          </Link>
          {user ? (
            <>
              <span className="text-sm text-muted">{user.fullName}</span>
              <button type="button" className="btn btn-ghost" onClick={handleLogout}>Log out</button>
            </>
          ) : (
            <Link to="/login" className="btn btn-primary no-underline">Log in</Link>
          )}
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1200px] flex-1 px-5 py-6">{children}</main>
      <footer className="border-t border-border p-6 text-center text-xs text-muted">
        Book Worm E-Bookstore · Built with IBM Bob
      </footer>
    </div>
  );
}
