import type { Seat } from '../tables';

export type SosSize = 'small' | 'medium' | 'large';
export type SosMode = 'most' | 'first';
export type SosLetter = 'S' | 'O';

export interface SosOptions {
  size: SosSize;
  mode: SosMode;
  bonus: boolean;
}

export const SOS_SIZES: readonly SosSize[] = ['small', 'medium', 'large'];

export const SOS_SIZE_RULES: Record<SosSize, { squares: number; label: string }> = {
  small: { squares: 5, label: 'Small' },
  medium: { squares: 7, label: 'Medium' },
  large: { squares: 9, label: 'Large' },
};

export const DEFAULT_SOS_OPTIONS: SosOptions = { size: 'medium', mode: 'most', bonus: true };

export function parseSosOptions(raw: unknown): SosOptions | null {
  if (raw === undefined) return { ...DEFAULT_SOS_OPTIONS };
  if (typeof raw !== 'object' || raw === null) return null;
  const { size, mode, bonus } = raw as Record<string, unknown>;
  if (!(SOS_SIZES as readonly unknown[]).includes(size)) return null;
  if (mode !== 'most' && mode !== 'first') return null;
  if (typeof bonus !== 'boolean') return null;
  return { size: size as SosSize, mode, bonus };
}

export function describeSosOptions(options: SosOptions): string {
  const n = SOS_SIZE_RULES[options.size].squares;
  if (options.mode === 'first') return `${n}x${n}, first SOS wins`;
  return `${n}x${n}, most SOSs wins, ${options.bonus ? 'extra turn' : 'no extra turn'} for an SOS`;
}

export interface SosLine {
  cells: [number, number, number];
  seat: Seat;
}

export interface SosView {
  options: SosOptions;
  squares: number;
  board: (SosLetter | null)[];
  writer: (Seat | null)[];
  lines: SosLine[];
  score: [number, number];
  turn: Seat;
  first: Seat;
  last: number | null;
}

export interface SosMove {
  square: number;
  letter: SosLetter;
}

//find SOS lines
export function sosLinesThrough(
  board: readonly (SosLetter | null)[],
  squares: number,
  square: number,
): [number, number, number][] {
  const row = Math.floor(square / squares);
  const col = square % squares;
  const found: [number, number, number][] = [];
  for (const [dr, dc] of [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ]) {
    for (let k = 0; k < 3; k++) {
      const r0 = row - k * dr;
      const c0 = col - k * dc;
      const r2 = r0 + 2 * dr;
      const c2 = c0 + 2 * dc;
      if ([r0, r2].some((r) => r < 0 || r >= squares)) continue;
      if ([c0, c2].some((c) => c < 0 || c >= squares)) continue;
      const cells: [number, number, number] = [
        r0 * squares + c0,
        (r0 + dr) * squares + (c0 + dc),
        r2 * squares + c2,
      ];
      const [a, b, c] = cells.map((i) => board[i]);
      if (a === 'S' && b === 'O' && c === 'S') found.push(cells);
    }
  }
  return found;
}
