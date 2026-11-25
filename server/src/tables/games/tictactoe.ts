// Tic Tac Toe rules. X moves first; who gets X is random each game.
import type { Seat, TicTacToeMove, TicTacToeView } from '@group22/shared';
import {
  conflict,
  isIntIn,
  isRecord,
  notYourTurn,
  otherSeat,
  randomSeat,
  type GameEngine,
} from '../engine';

/** Every way to get three in a row: rows, columns, diagonals. */
export const LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export interface TicTacToeState {
  board: (Seat | null)[];
  x: Seat;
  turn: Seat;
  winner: Seat | null;
  draw: boolean;
  winLine: number[] | null;
}

export const ticTacToe: GameEngine<TicTacToeState, TicTacToeMove, TicTacToeView> = {
  create(ctx) {
    const x = randomSeat(ctx.random);
    return {
      board: Array<Seat | null>(9).fill(null),
      x,
      turn: x,
      winner: null,
      draw: false,
      winLine: null,
    };
  },

  parseMove(raw) {
    return isRecord(raw) && isIntIn(raw.square, 0, 8) ? { square: raw.square } : null;
  },

  move(state, seat, { square }) {
    if (seat !== state.turn) return notYourTurn();
    if (state.board[square] !== null) return conflict('That square is taken.');

    state.board[square] = seat;
    const line = LINES.find((l) => l.every((i) => state.board[i] === seat));
    if (line) {
      state.winner = seat;
      state.winLine = line;
    } else if (state.board.every((cell) => cell !== null)) {
      state.draw = true;
    } else {
      state.turn = otherSeat(seat);
    }
    return null;
  },

  view(state) {
    return {
      board: [...state.board],
      x: state.x,
      turn: state.turn,
      winLine: state.winLine ? [...state.winLine] : null,
    };
  },

  outcome(state) {
    if (state.winner !== null) return { winner: state.winner };
    return state.draw ? { winner: null } : null;
  },
};
