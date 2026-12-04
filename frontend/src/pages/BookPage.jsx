import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, formatINR, formatDate } from '../api.js';
import { useAuth } from '../context/useAuth.js';
import { useCart } from '../context/useCart.js';
import { useWishlist } from '../context/useWishlist.js';
import BookCover from '../components/BookCover.jsx';
import Icon from '../components/Icon.jsx';

const initials = (name) =>
  name.split(' ').filter((p) => /^[A-Za-z]/.test(p)).slice(0, 2).map((p) => p[0]).join('');

function Stars({ value }) {
  return (
    <span className="inline-flex gap-0.5 text-[#f1c21b]" role="img" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={n <= Math.round(value) ? '' : 'opacity-30'}>★</span>
      ))}
    </span>
  );
}

export default function BookPage() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [adding, setAdding] = useState(false);
  const [reviewText, setReviewText] = useState('');
  const [reviewRating, setReviewRating] = useState(0);
  const [reviewError, setReviewError] = useState('');
  const { user } = useAuth();
  const { addToCart } = useCart();
  const wishlist = useWishlist();
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    api.book(id)
      .then((res) => active && setData(res))
      .catch((e) => active && setError(e.message));
    window.scrollTo({ top: 0 });
    return () => {
      active = false;
    };
  }, [id]);

  const handleAdd = async (bookId) => {
    if (!user) return navigate('/login');
    setAdding(true);
    try {
      await addToCart(bookId, 1);
      setMessage('Added to your cart');
    } catch (e) {
      setError(e.message);
    } finally {
      setAdding(false);
    }
  };

  const handleReview = async (e) => {
    e.preventDefault();
    if (!user) return navigate('/login');
    setReviewError('');
    try {
      const { review } = await api.addReview(id, reviewRating, reviewText);
      setData((d) => ({ ...d, reviews: [review, ...d.reviews] }));
      setReviewText('');
      setReviewRating(0);
    } catch (err) {
      setReviewError(err.message);
    }
  };

  if (error) return <p className="alert alert-error" role="alert">{error}</p>;
  if (!data || String(data.book.id) !== id) return <p className="muted">Loading book…</p>;

  const { book, related, writer, reviews } = data;
  return (
    <>
      <nav className="breadcrumb small">
        <Link to="/">Home</Link> / <Link to={`/catalogue?category=${book.category.id}`}>{book.category.name}</Link> / {book.title}
      </nav>

      <div className="grid gap-6 lg:grid-cols-[1fr_17rem]">
        <div>
          <section className="grid gap-6 md:grid-cols-[minmax(0,14rem)_1fr]">
            <div className="aspect-[2/3] w-full max-w-56 overflow-hidden">
              <BookCover book={book} />
            </div>
            <div className="text-sm">
              <h1 className="!mt-0 !mb-1 !text-xl !font-semibold">{book.title}</h1>
              <p>by <span className="text-link">{book.author}</span></p>
              <p className="mt-2 text-[#c6c6c6]">{book.description}</p>
              <p className="mt-3 text-[#c6c6c6]">Published by: <span className="text-link">{book.brand.name}</span></p>
              <p className="mt-3">{book.format}</p>
              <p className="text-link">{book.category.name}</p>
              <p className="mt-4 text-2xl font-semibold">{formatINR(book.price)}</p>
              <p className="mt-1 text-[#c6c6c6]">
                {book.inStock
                  ? <>Delivery by <strong className="text-white">{formatDate(book.expectedDelivery)}</strong></>
                  : 'Currently out of stock'}
              </p>
              {message && <p className="alert alert-success" role="status">{message}</p>}
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn btn-primary min-w-36 justify-between"
                  disabled={!book.inStock || adding}
                  onClick={() => handleAdd(book.id)}
                >
                  {adding ? 'Adding…' : 'Add to Cart'} <Icon name="cart" size={14} />
                </button>
                <button
                  type="button"
                  className="btn min-w-36 justify-between bg-[#6f6f6f] hover:bg-[#8d8d8d]"
                  aria-pressed={wishlist.has(book.id)}
                  onClick={() => wishlist.toggle(book)}
                >
                  {wishlist.has(book.id) ? 'In Wishlist' : 'Add to Wishlist'}
                  <Icon name="heart" size={14} filled={wishlist.has(book.id)} />
                </button>
              </div>
              <dl className="mt-5 grid grid-cols-3 gap-3 border-t border-border pt-3 text-xs">
                <div><dt className="text-muted">Language</dt><dd className="mt-0.5 text-link">{book.language}</dd></div>
                <div><dt className="text-muted">Rating</dt><dd className="mt-0.5"><Stars value={book.rating} /></dd></div>
                <div><dt className="text-muted">Sells</dt><dd className="mt-0.5 font-semibold">{book.copiesSold} copies sold</dd></div>
              </dl>
            </div>
          </section>

          <section className="mt-8" aria-labelledby="writer-h">
            <h2 id="writer-h" className="!text-base !font-semibold">About the writer</h2>
            <div className="flex gap-4 text-sm">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-border text-lg font-semibold">
                {initials(book.author)}
              </span>
              <div>
                <p className="mb-1 font-medium">{book.author}{writer?.location ? <span className="font-normal text-muted"> · {writer.location}</span> : null}</p>
                <p className="leading-relaxed text-[#c6c6c6]">{writer?.bio ?? 'No author profile is available yet.'}</p>
              </div>
            </div>
          </section>

          <section className="mt-8" aria-labelledby="reviews-h">
            <h2 id="reviews-h" className="!text-base !font-semibold">Reviews</h2>
            <div className="grid gap-6 md:grid-cols-2">
              <form onSubmit={handleReview} noValidate={false}>
                <label>
                  <span className="flex justify-between">Leave your review <span>{reviewText.length}/100</span></span>
                  <textarea
                    rows={4}
                    maxLength={100}
                    minLength={5}
                    required
                    placeholder="Write your review"
                    value={reviewText}
                    onChange={(e) => setReviewText(e.target.value)}
                    className="w-full resize-none border border-border bg-surface-2 px-3 py-2.5 text-text focus:outline-2 focus:outline-accent"
                  />
                </label>
                <div className="mt-2 flex items-center justify-between">
                  <div role="radiogroup" aria-label="Your rating" className="flex gap-0.5 text-xl">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        role="radio"
                        aria-checked={reviewRating === n}
                        aria-label={`${n} stars`}
                        onClick={() => setReviewRating(n)}
                        className={`cursor-pointer border-none bg-transparent p-0 ${n <= reviewRating ? 'text-[#f1c21b]' : 'text-[#6f6f6f] hover:text-[#f1c21b]'}`}
                      >
                        {n <= reviewRating ? '★' : '☆'}
                      </button>
                    ))}
                  </div>
                  <button type="submit" className="btn btn-primary min-w-24" disabled={reviewRating === 0}>Submit</button>
                </div>
                {reviewError && <p className="alert alert-error" role="alert">{reviewError}</p>}
              </form>

              <ul className="m-0 flex list-none flex-col gap-4 p-0 text-sm">
                {reviews.length === 0 && <li className="text-muted">No reviews yet. Be the first to review this book.</li>}
                {reviews.map((r) => (
                  <li key={r.id}>
                    <p className="mb-1 font-medium">
                      {r.author} <span className="font-normal text-muted">· {new Date(r.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                    </p>
                    <p className="text-[#c6c6c6]">{r.text}</p>
                    <Stars value={r.rating} />
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </div>

        <aside className="lg:border-l lg:border-border lg:pl-5" aria-labelledby="related-h">
          <h2 id="related-h" className="!text-base !font-semibold">Related reads</h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-1">
            {related.map((r) => (
              <article key={r.id} className="flex gap-3 text-xs">
                <Link to={`/books/${r.id}`} className="block aspect-[2/3] w-20 shrink-0 self-start" aria-label={`View ${r.title}`}>
                  <BookCover book={r} />
                </Link>
                <div className="min-w-0">
                  <h3 className="!my-0 !mb-0.5 !text-sm !font-medium">
                    <Link to={`/books/${r.id}`} className="text-text">{r.title}</Link>
                  </h3>
                  <p className="text-[#c6c6c6]">by <span className="text-link">{r.author}</span></p>
                  <p className="line-clamp-2 text-[11px] text-[#c6c6c6]">{r.description}</p>
                  <p className="text-[#c6c6c6]">{r.format}</p>
                  <p className="mt-1 text-sm font-semibold">{formatINR(r.price)}</p>
                  <p className="text-[11px] text-[#c6c6c6]">Delivery by <strong className="text-white">{formatDate(r.expectedDelivery)}</strong></p>
                  <button type="button" className="btn btn-ghost mt-1.5 !px-3 !py-1.5 text-xs" disabled={!r.inStock} onClick={() => handleAdd(r.id)}>
                    Add to cart
                  </button>
                </div>
              </article>
            ))}
          </div>
        </aside>
      </div>
    </>
  );
}
