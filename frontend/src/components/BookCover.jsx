// Generates a book cover as inline SVG from the book's cover style, so the project
// ships without binary image assets. Ported from the reference Angular bw-book-cover.
// Aspect ratio is fixed at 2:3 by the viewBox.

const TITLE_LINE_LIMIT = 13;
const TITLE_MAX_LINES = 4;

function wrapTitle(title) {
  const lines = [];
  let line = '';
  for (const word of title.toUpperCase().split(' ')) {
    const candidate = `${line} ${word}`.trim();
    if (candidate.length > TITLE_LINE_LIMIT && line) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, TITLE_MAX_LINES);
}

function Motif({ motif, bg, fg, accent }) {
  switch (motif) {
    case 'sun':
      return (
        <>
          <circle cx="100" cy="125" r="22" fill={accent} />
          <path d="M60 205v-35a40 40 0 0 1 80 0v35h-22v-35a18 18 0 0 0-36 0v35z" fill={accent} />
        </>
      );
    case 'target':
      return (
        <>
          <circle cx="100" cy="120" r="48" fill={accent} opacity=".9" />
          <circle cx="100" cy="120" r="33" fill="#fff" />
          <circle cx="100" cy="120" r="19" fill={accent} />
          <circle cx="100" cy="120" r="7" fill="#fff" />
        </>
      );
    case 'bulb':
      return (
        <>
          <circle cx="100" cy="115" r="38" fill={accent} />
          <rect x="86" y="150" width="28" height="22" rx="4" fill={fg} opacity=".85" />
          <path d="M100 85v30M88 100l12 15 12-15" stroke={bg} strokeWidth="5" fill="none" strokeLinecap="round" />
        </>
      );
    case 'arrow':
      return (
        <>
          <path d="M40 235l55-70 28 22 45-80" stroke={accent} strokeWidth="16" fill="none" strokeLinejoin="round" />
          <path d="M150 90h-34l34 34z" fill={accent} />
          <path d="M20 270c40-20 120-20 160 0v30H20z" fill="#000" opacity=".25" />
        </>
      );
    case 'rocket':
      return (
        <>
          <path d="M100 55c26 22 30 70 22 105H78c-8-35-4-83 22-105z" fill={fg} />
          <circle cx="100" cy="105" r="11" fill={accent} />
          <path d="M78 140l-20 30 24-6zM122 140l20 30-24-6z" fill={accent} />
          <path d="M90 165h20l-10 30z" fill={accent} />
        </>
      );
    case 'moon':
      return (
        <>
          <circle cx="100" cy="115" r="42" fill={accent} />
          <circle cx="118" cy="104" r="38" fill={bg} />
          <path d="M20 235h160v65H20z" fill="#000" opacity=".3" />
          <path d="M40 235v-28h14v28M70 235v-45h18v45M104 235v-34h14v34M134 235v-52h20v52" fill="#000" opacity=".45" />
        </>
      );
    case 'house':
      return (
        <>
          <path d="M55 180v-45l45-35 45 35v45z" fill={accent} opacity=".85" />
          <rect x="90" y="150" width="20" height="30" fill={bg} />
          <path d="M0 215c40-18 120 8 200-6v90H0z" fill={accent} opacity=".25" />
        </>
      );
    case 'cat':
      return (
        <>
          <path d="M65 170l-6-52 28 20h26l28-20-6 52c0 22-18 38-35 38s-35-16-35-38z" fill={fg} />
          <circle cx="88" cy="160" r="5" fill={bg} />
          <circle cx="114" cy="160" r="5" fill={bg} />
          <path d="M97 172h8l-4 5z" fill={bg} />
        </>
      );
    case 'crown':
      return (
        <>
          <path d="M55 170l-8-62 38 30 15-42 15 42 38-30-8 62z" fill={accent} />
          <rect x="55" y="174" width="90" height="14" fill={accent} />
        </>
      );
    case 'waves':
      return (
        <path
          d="M20 130c20-18 40 18 60 0s40 18 60 0 40 18 60 0M20 160c20-18 40 18 60 0s40 18 60 0 40 18 60 0M20 190c20-18 40 18 60 0s40 18 60 0 40 18 60 0"
          stroke={accent}
          strokeWidth="8"
          fill="none"
          strokeLinecap="round"
        />
      );
    case 'leaf':
      return (
        <>
          <path d="M100 205c-48-10-62-60-48-98 44 0 76 28 80 70-10 14-22 24-32 28z" fill={accent} />
          <path d="M100 205c0-40 8-70 30-95" stroke={bg} strokeWidth="4" fill="none" />
        </>
      );
    case 'heart':
      return <path d="M100 195s-52-30-52-72a30 30 0 0 1 52-18 30 30 0 0 1 52 18c0 42-52 72-52 72z" fill={accent} />;
    case 'stars':
      return (
        <>
          <circle cx="60" cy="90" r="3" fill={accent} />
          <circle cx="150" cy="70" r="2.5" fill={accent} />
          <circle cx="130" cy="130" r="3.5" fill={accent} />
          <circle cx="75" cy="160" r="2.5" fill={accent} />
          <circle cx="165" cy="175" r="3" fill={accent} />
          <path d="M100 80l7 20 21 1-17 13 6 20-17-12-17 12 6-20-17-13 21-1z" fill={accent} />
        </>
      );
    case 'book':
      return (
        <>
          <path d="M45 190V95c24-8 42-4 55 10 13-14 31-18 55-10v95c-24-8-42-4-55 10-13-14-31-18-55-10z" fill={accent} opacity=".9" />
          <path d="M100 105v95" stroke={bg} strokeWidth="3" />
        </>
      );
    case 'globe':
      return (
        <>
          <circle cx="100" cy="125" r="46" fill="none" stroke={accent} strokeWidth="6" />
          <ellipse cx="100" cy="125" rx="20" ry="46" fill="none" stroke={accent} strokeWidth="4" />
          <path d="M54 125h92M62 100h76M62 150h76" stroke={accent} strokeWidth="4" />
        </>
      );
    default:
      return null;
  }
}

export default function BookCover({ book, className = '' }) {
  const { bg, fg, accent, motif } = book.cover;
  const titleLines = wrapTitle(book.title);
  return (
    <svg
      viewBox="0 0 200 300"
      className={`block h-full w-full ${className}`}
      role="img"
      aria-label={`Cover of ${book.title}`}
    >
      <rect width="200" height="300" fill={bg} />
      <Motif motif={motif} bg={bg} fg={fg} accent={accent} />
      <text
        x="100"
        y="40"
        textAnchor="middle"
        fill={fg}
        fontWeight="700"
        fontSize="17"
        letterSpacing=".5"
        fontFamily="IBM Plex Sans, Segoe UI, sans-serif"
      >
        {titleLines.map((line, i) => (
          <tspan key={i} x="100" dy={i === 0 ? 0 : 20}>
            {line}
          </tspan>
        ))}
      </text>
      <text
        x="100"
        y="282"
        textAnchor="middle"
        fill={fg}
        fontSize="10.5"
        letterSpacing="2"
        fontFamily="IBM Plex Sans, Segoe UI, sans-serif"
        opacity=".9"
      >
        {book.author.toUpperCase()}
      </text>
    </svg>
  );
}
