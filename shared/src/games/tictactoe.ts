import type { Seat } from '../tables';

/** What both players see of a Tic Tac Toe game (nothing is hidden). */
export interface TicTacToeView {
  /** 9 squares, left to right, top to bottom. null = empty, otherwise who played there. */
  board: (Seat | null)[];
  /** The seat playing X. X moves first. */
  x: Seat;
  turn: Seat;
  /** The three winning squares, once someone has three in a row. */
  winLine: number[] | null;
}

/** Put your mark on a square (0-8). */
export interface TicTacToeMove {
  square: number;
}
