import type { Seat } from '../tables';

export interface TicTacToeView {
  board: (Seat | null)[];
  x: Seat;
  turn: Seat;
  winLine: number[] | null;
}

export interface TicTacToeMove {
  square: number;
}
