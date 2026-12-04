import { Link } from 'react-router-dom';
import { formatINR, formatDate } from '../api.js';
import { useWishlist } from '../context/useWishlist.js';
import BookCover from './BookCover.jsx';
import Icon from './Icon.jsx';

// Horizontal card from the reference bookstore: cover on the left, details and actions on the right.
export default function BookCard({ book, onAdd }) {
  const wishlist = useWishlist();
  const wished = wishlist.has(book.id);
  return (
    <article className="flex gap-3 text-xs" data-testid={`book-${book.id}`}>
      <Link
        to={`/books/${book.id}`}
        className="block aspect-[2/3] w-[34%] max-w-[8.5rem] min-w-[4.5rem] shrink-0 self-start transition-opacity hover:opacity-90"
        aria-label={`View ${book.title}`}
      >
        <BookCover book={book} />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h3 className="!my-0 !mb-0 !text-sm !leading-tight !font-medium">
          <Link to={`/books/${book.id}`} className="text-white hover:underline">{book.title}</Link>
        </h3>
        <p className="!my-0 text-[#c6c6c6]">by <span className="text-link underline underline-offset-2">{book.author}</span></p>
        <p className="!my-0 line-clamp-2 text-[11px] leading-snug text-[#c6c6c6]">{book.description}</p>
        <p className="!mt-0.5 !mb-0 text-[#c6c6c6]">{book.format}</p>
        <p className="!my-0 text-[11px]">
          <span className="text-muted">{book.category.name} · </span>
          <span className="text-link underline underline-offset-2">{book.language}</span>
        </p>
        <p className="!mt-1 !mb-0 text-base font-semibold text-white">{formatINR(book.price)}</p>
        <p className="!my-0 text-[11px] text-[#c6c6c6]">
          {book.inStock
            ? <>Delivery by <strong className="text-white">{formatDate(book.expectedDelivery)}</strong></>
            : 'Out of stock'}
        </p>
        {onAdd && (
          <div className="mt-1.5 flex gap-2">
            <button type="button" className="btn btn-primary !px-3 !py-1.5 text-xs" disabled={!book.inStock} onClick={() => onAdd(book)}>
              Add to Cart
            </button>
            <button
              type="button"
              className="btn btn-ghost !px-3 !py-1.5"
              onClick={() => wishlist.toggle(book)}
              aria-pressed={wished}
              aria-label={wished ? 'Remove from wishlist' : 'Add to wishlist'}
            >
              <Icon name="heart" size={13} filled={wished} />
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
