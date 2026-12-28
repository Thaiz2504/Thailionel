import { useId } from 'react';

// The page and the inset illustration share a horizon, but use separate SVG IDs.
export default function TideScene({ backdrop = false }: { backdrop?: boolean }) {
  const id = useId();
  return (
    <div className={backdrop ? 'tide-scene tide-backdrop' : 'tide-scene'} aria-hidden="true">
      <div className="tide-night" />
      <div className="tide-stars">
        {Array.from({ length: 43 }, (_, i) => (
          <i
            key={i}
            style={{
              left: ((i * 37.3 + 6) % 99) + '%',
              top: ((i * i * 3.7 + 4) % 51) + '%',
            }}
          />
        ))}
      </div>
      {!backdrop && (
        <>
          <div className="tide-sun" />
          <div className="tide-moon" />
        </>
      )}
      <svg viewBox="0 0 600 600" preserveAspectRatio="none" className="tide-land">
        <defs>
          <linearGradient id={id + 'ridge'} x2="0" y2="1">
            <stop stopColor="#ffffff" stopOpacity=".85" />
            <stop offset="1" stopColor="#94c5d6" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={id + 'sea'} x2="0" y2="1">
            <stop stopColor="var(--horizon)" />
            <stop offset="1" stopColor="var(--deep)" />
          </linearGradient>
          <path
            id={id + 'pine'}
            d="M0 0 -9 26 -5 24 -16 45 -9 42 -23 67 -14 63 -29 90 -3 87 -3 100 3 100 3 87 29 90 14 63 23 67 9 42 16 45 5 24 9 26Z"
          />
        </defs>
        <path
          fill="var(--far)"
          d="M0 284 85 202 122 229 228 118 312 210 345 186 398 227 474 162 600 270V389H0Z"
        />
        <g fill={`url(#${id}ridge)`} opacity=".72">
          <path d="M122 229 228 118 312 210 260 177 245 184 230 158 215 177 203 172Z" />
          <path d="M398 227 474 162 551 228 480 191 464 200 457 192Z" />
        </g>
        <path fill="var(--mid)" d="M0 237 64 286 143 227 213 282 326 204 426 279 535 213 600 251V376H0Z" />
        <path fill="var(--near)" d="M0 282 118 330 250 274 331 329 448 276 555 309 600 282V365H0Z" />
        <path fill={`url(#${id}sea)`} d="M0 349H600V600H0Z" />
        <g fill="var(--deep)">
          <path d="M0 307Q58 308 116 342L212 363 0 372ZM600 299Q527 306 486 333L400 359 600 372Z" />
          {[
            [12, 203, 1.25],
            [55, 252, 0.86],
            [85, 278, 0.66],
            [120, 302, 0.48],
            [590, 212, 1.2],
            [552, 253, 0.83],
            [530, 280, 0.58],
            [505, 289, 0.5],
          ].map(([x, y, k]) => (
            <use key={x} href={'#' + id + 'pine'} transform={`translate(${x} ${y}) scale(${k})`} />
          ))}
        </g>
        <g stroke="white" opacity=".34" strokeWidth="2" strokeLinecap="round">
          <path d="M103 386h105m-35 9h67m166-16h94m-69 13h27M20 422h151m86-15h98m131 26h94M40 462h162m172-18h111M222 473h55" />
        </g>
      </svg>
      {!backdrop && (
        <svg className="tide-sail" viewBox="0 0 72 84" fill="white">
          <path d="M36 3v63H5Q27 38 36 3" />
          <path d="M40 18v48h25Z" opacity=".72" />
          <path d="M0 70h72l-12 9H13Z" fill="var(--deep)" />
        </svg>
      )}
    </div>
  );
}
