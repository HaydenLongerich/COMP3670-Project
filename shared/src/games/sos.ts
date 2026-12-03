import type { Seat } from '../tables';

// SOS: players take turns writing an S or an O in an empty square. Completing S-O-S in a
// straight line (across, down or diagonally) through the letter you just wrote scores a point
// for each line made. Options, chosen when the game is proposed:
//   - Grid size: small (5x5), medium (7x7) or large (9x9).
//   - Mode: most SOSs when the grid is full wins (classic), or the first SOS wins.
//   - Extra turn: making an SOS lets you go again (classic) or the turn passes anyway.

export type SosSize = 'small' | 'medium' | 'large';
export type SosMode = 'most' | 'first';
export type SosLetter = 'S' | 'O';

export interface SosOptions {
  size: SosSize;
  mode: SosMode;
  /** Making an SOS gives you another turn. Only matters in 'most' mode. */
  bonus: boolean;
}

export const SOS_SIZES: readonly SosSize[] = ['small', 'medium', 'large'];

export const SOS_SIZE_RULES: Record<SosSize, { squares: number; label: string }> = {
  small: { squares: 5, label: 'Small' },
  medium: { squares: 7, label: 'Medium' },
  large: { squares: 9, label: 'Large' },
};

export const DEFAULT_SOS_OPTIONS: SosOptions = { size: 'medium', mode: 'most', bonus: true };

/** Check options from the network. null if they don't make sense; undefined = defaults. */
export function parseSosOptions(raw: unknown): SosOptions | null {
  if (raw === undefined) return { ...DEFAULT_SOS_OPTIONS };
  if (typeof raw !== 'object' || raw === null) return null;
  const { size, mode, bonus } = raw as Record<string, unknown>;
  if (!(SOS_SIZES as readonly unknown[]).includes(size)) return null;
  if (mode !== 'most' && mode !== 'first') return null;
  if (typeof bonus !== 'boolean') return null;
  return { size: size as SosSize, mode, bonus };
}

/** "7x7, most SOSs wins, extra turn" / "5x5, first SOS wins". */
export function describeSosOptions(options: SosOptions): string {
  const n = SOS_SIZE_RULES[options.size].squares;
  if (options.mode === 'first') return `${n}x${n}, first SOS wins`;
  return `${n}x${n}, most SOSs wins, ${options.bonus ? 'extra turn' : 'no extra turn'} for an SOS`;
}

/** One completed S-O-S: its three squares (index = row * squares + col), and who made it. */
export interface SosLine {
  cells: [number, number, number];
  seat: Seat;
}

/** What both players see (nothing is hidden). */
export interface SosView {
  options: SosOptions;
  /** Squares per side. */
  squares: number;
  /** Row by row. null = empty. */
  board: (SosLetter | null)[];
  /** Who wrote each letter. */
  writer: (Seat | null)[];
  lines: SosLine[];
  /** SOSs made, by seat. */
  score: [number, number];
  turn: Seat;
  /** Who went first (picked at random). */
  first: Seat;
  /** The last square written, to highlight it. */
  last: number | null;
}

/** Write a letter in an empty square. */
export interface SosMove {
  square: number;
  letter: SosLetter;
}

/** The SOS lines that writing at `square` completes, given a board that already has it. */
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
    // The new letter can be the first, middle or last of the three.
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
