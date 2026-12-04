import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../context/useAuth.js';
import { useCart } from '../context/useCart.js';
import BookCard from '../components/BookCard.jsx';

// Options mirror the reference bookstore's toolbar (catalog.data.ts).
const LANGUAGES = ['English', 'Hindi', 'Marathi', 'Tamil', 'Telugu', 'Malayalam', 'Bengali', 'Other'];
const FORMATS = ['Paperback', 'Hardcover', 'eBook', 'Audiobook'];
const PRICE_RANGES = [
  { label: 'Under ₹199', min: '', max: '199' },
  { label: '₹200 – ₹399', min: '200', max: '399' },
  { label: '₹400 – ₹599', min: '400', max: '599' },
  { label: '₹600 – ₹999', min: '600', max: '999' },
  { label: 'Above ₹1,000', min: '1000', max: '' },
];
const SORTS = [
  { value: 'relevance', label: 'Relevance' },
  { value: 'popularity', label: 'Popularity' },
  { value: 'price_asc', label: 'Price: Low to High' },
  { value: 'price_desc', label: 'Price: High to Low' },
  { value: 'newest', label: 'Newest First' },
  { value: 'rating', label: 'Highest Rated' },
];
const FILTER_KEYS = ['category', 'brand', 'language', 'format', 'minPrice', 'maxPrice', 'q'];

const categoryButton = (active) =>
  `w-full cursor-pointer border-none px-3 py-1.5 text-left text-xs ${
    active ? 'bg-accent font-medium text-white' : 'bg-transparent text-[#e0e0e0] hover:bg-surface-2'
  }`;

function Select({ label, value, onChange, children }) {
  return (
    <label className="gap-0.5 !text-[10px]">
      {label}
      <select className="cursor-pointer !text-[0.8125rem]" value={value} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
    </label>
  );
}

export default function CataloguePage() {
  const [params, setParams] = useSearchParams();
  const [categories, setCategories] = useState([]);
  const [brands, setBrands] = useState([]);
  const [books, setBooks] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [searchText, setSearchText] = useState(params.get('q') ?? '');
  const searchTimer = useRef(null);
  const { user } = useAuth();
  const { addToCart } = useCart();
  const navigate = useNavigate();

  const filters = {
    category: params.get('category') ?? '',
    brand: params.get('brand') ?? '',
    language: params.get('language') ?? '',
    format: params.get('format') ?? '',
    minPrice: params.get('minPrice') ?? '',
    maxPrice: params.get('maxPrice') ?? '',
    q: params.get('q') ?? '',
    sort: params.get('sort') ?? 'relevance',
  };
  const priceLabel =
    PRICE_RANGES.find((r) => r.min === filters.minPrice && r.max === filters.maxPrice)?.label ?? '';

  useEffect(() => {
    Promise.all([api.categories(), api.brands()])
      .then(([c, b]) => {
        setCategories(c.categories);
        setBrands(b.brands);
      })
      .catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    let active = true;
    api.books(filters)
      .then((data) => active && setBooks(data.books))
      .catch((e) => active && setError(e.message));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const update = (changes) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next);
  };

  // Search as you type, like the reference toolbar.
  const handleSearch = (value) => {
    setSearchText(value);
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => update({ q: value.trim() }), 300);
  };

  const handlePrice = (label) => {
    const range = PRICE_RANGES.find((r) => r.label === label);
    update({ minPrice: range?.min ?? '', maxPrice: range?.max ?? '' });
  };

  const isFiltering = FILTER_KEYS.some((k) => filters[k]);
  const resetAll = () => {
    clearTimeout(searchTimer.current);
    setSearchText('');
    setParams({});
  };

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
    <div className="grid gap-6 md:grid-cols-[11rem_1fr]">
      <aside className="self-start md:sticky md:top-20" aria-label="Book categories">
        <ul className="m-0 flex list-none gap-1 overflow-x-auto p-0 md:block md:space-y-px">
          <li className="shrink-0">
            <button type="button" className={categoryButton(!filters.category)} onClick={() => update({ category: '' })}>
              All
            </button>
          </li>
          {categories.map((c) => (
            <li key={c.id} className="shrink-0">
              <button
                type="button"
                className={categoryButton(String(c.id) === filters.category)}
                aria-current={String(c.id) === filters.category ? 'true' : undefined}
                onClick={() => update({ category: String(c.id) })}
              >
                {c.name}
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <section className="min-w-0">
        <form
          className="mb-4 grid grid-cols-2 items-end gap-2 lg:grid-cols-[2fr_repeat(5,1fr)]"
          role="search"
          onSubmit={(e) => e.preventDefault()}
        >
          <label className="col-span-2 gap-0.5 !text-[10px] lg:col-span-1">
            Search you want to read here
            <input
              type="search"
              placeholder="Search"
              autoComplete="off"
              value={searchText}
              onChange={(e) => handleSearch(e.target.value)}
            />
          </label>
          <Select label="Language" value={filters.language} onChange={(v) => update({ language: v })}>
            <option value="">All</option>
            {LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
          </Select>
          <Select label="Format (Paperback, eBook etc)" value={filters.format} onChange={(v) => update({ format: v })}>
            <option value="">All</option>
            {FORMATS.map((f) => <option key={f} value={f}>{f}</option>)}
          </Select>
          <Select label="Price Range" value={priceLabel} onChange={handlePrice}>
            <option value="">All Prices</option>
            {PRICE_RANGES.map((r) => <option key={r.label} value={r.label}>{r.label}</option>)}
          </Select>
          <Select label="Brand (Publisher)" value={filters.brand} onChange={(v) => update({ brand: v })}>
            <option value="">All</option>
            {brands.map((b) => <option key={b.id} value={String(b.id)}>{b.name}</option>)}
          </Select>
          <Select label="Sort by" value={filters.sort} onChange={(v) => update({ sort: v === 'relevance' ? '' : v })}>
            {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </Select>
        </form>

        {isFiltering && books && (
          <div className="mb-3 flex items-center justify-between text-xs text-[#c6c6c6]">
            <span>{books.length} {books.length === 1 ? 'book' : 'books'} found</span>
            <button type="button" className="link-button" onClick={resetAll}>Reset all filters</button>
          </div>
        )}

        {error && <p role="alert" className="my-3 border-l-4 border-danger bg-surface px-4 py-3">{error}</p>}
        {message && <p role="status" className="my-3 border-l-4 border-success bg-surface px-4 py-3">{message}</p>}
        {!books && !error && <p className="text-muted">Loading books…</p>}
        {books && books.length === 0 && (
          <div className="bg-surface p-8 text-center text-muted">
            <p>No books match your search and filters.</p>
            <button type="button" className="btn btn-primary mt-3" onClick={resetAll}>Clear filters</button>
          </div>
        )}
        {books && (
          <div className="grid grid-cols-1 gap-x-5 gap-y-6 sm:grid-cols-2 xl:grid-cols-3">
            {books.map((book) => (
              <BookCard key={book.id} book={book} onAdd={handleAdd} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
