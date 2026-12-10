import type { CSSProperties } from 'react';

const UNIT = 40;
const STEP = UNIT * (1 + 3 / 32);

export const shipColor = (length: number) =>
  ['var(--mustard)', 'var(--caramel)', 'var(--cotton-candy)', 'var(--carnation)', 'var(--peony)'][
    Math.min(Math.max(length, 1), 5) - 1
  ];

function hullPath(width: number) {
  const i = 3;
  const bow = 15;
  return (
    `M${i} ${i + 5} Q${i} ${i} ${i + 5} ${i} L${width - bow} ${i} ` +
    `Q${width - i + 1} ${i} ${width - i} 20 Q${width - i + 1} ${40 - i} ${width - bow} ${40 - i} ` +
    `L${i + 5} ${40 - i} Q${i} ${40 - i} ${i} ${35 - i} Z`
  );
}

function crackPath(width: number) {
  let d = 'M6 20';
  for (let x = 10, n = 0; x < width - 8; x += 9, n++) d += ` L${x} ${n % 2 ? 16 : 24}`;
  return d;
}

export function ToyShip({ length, sunk = false }: { length: number; sunk?: boolean }) {
  const width = UNIT + (length - 1) * STEP;
  const hull = hullPath(width);
  const centers = Array.from({ length }, (_, j) => j * STEP + UNIT / 2);
  const cabins = Array.from({ length: Math.ceil(length / 2) }, (_, k) => {
    const x = k * 2 * STEP + 10;
    const span = Math.min(2 * STEP, width - k * 2 * STEP) - 26;
    return { x, w: Math.max(span, 12) };
  });
  return (
    <svg
      className={`toy-ship ${sunk ? 'sunk' : ''}`}
      viewBox={`0 0 ${width} 40`}
      preserveAspectRatio="none"
      aria-hidden="true"
      style={{ '--hull': shipColor(length) } as CSSProperties}
    >
      <path className="toy-shadow" d={hull} transform="translate(3 3)" />
      <path className="toy-hull" d={hull} />
      {sunk ? (
        <path className="toy-crack" d={crackPath(width)} />
      ) : (
        <>
          {cabins.map((cabin) => (
            <rect
              key={cabin.x}
              className="toy-cabin"
              x={cabin.x}
              y={12}
              width={cabin.w}
              height={16}
              rx={4}
            />
          ))}
          {centers.map((cx) => (
            <circle key={cx} className="toy-porthole" cx={cx} cy={20} r={3} />
          ))}
        </>
      )}
    </svg>
  );
}
