import type { Seat } from '../tables';

export const CONNECT4_ROWS = 6;
export const CONNECT4_COLS = 7;

/** What both players see of a Connect 4 game (nothing is hidden in Connect 4). */
export interface Connect4View {
  /** 6 rows x 7 columns, row 0 at the top. null = empty, otherwise whose disc it is. */
  grid: (Seat | null)[][];
  /** The seat playing red. Red moves first. */
  red: Seat;
  turn: Seat;
  /** The winning cells as [row, col], once someone has connected four. */
  winLine: [number, number][] | null;
  /** The most recent disc, so the board can highlight it. */
  last: { row: number; col: number } | null;
}

/** Drop a disc into a column (0-6). It falls to the lowest empty row. */
export interface Connect4Move {
  column: number;
}
