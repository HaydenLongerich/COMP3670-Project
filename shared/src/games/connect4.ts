import type { Seat } from '../tables';

export const CONNECT4_ROWS = 6;
export const CONNECT4_COLS = 7;

export interface Connect4View {
  grid: (Seat | null)[][];
  red: Seat;
  turn: Seat;
  winLine: [number, number][] | null;
  last: { row: number; col: number } | null;
}

export interface Connect4Move {
  column: number;
}
