// Connect 4 rules. Red moves first; who gets red is random each game.
import {
  CONNECT4_COLS as COLS,
  CONNECT4_ROWS as ROWS,
  type Connect4Move,
  type Connect4View,
  type Seat,
} from '@group22/shared';
import {
  conflict,
  isIntIn,
  isRecord,
  notYourTurn,
  otherSeat,
  randomSeat,
  type GameEngine,
} from '../engine';

export interface Connect4State {
  /** Row 0 is the top. */
  grid: (Seat | null)[][];
  red: Seat;
  turn: Seat;
  winner: Seat | null;
  full: boolean;
  winLine: [number, number][] | null;
  last: { row: number; col: number } | null;
}

/** The line of 4 or more through (row, col), in any of the 4 directions, or null. */
export function winningLine(
  grid: (Seat | null)[][],
  row: number,
  col: number,
): [number, number][] | null {
  const who = grid[row][col];
  if (who === null) return null;
  const directions = [
    [0, 1], // horizontal
    [1, 0], // vertical
    [1, 1], // diagonal \
    [1, -1], // diagonal /
  ];
  for (const [dr, dc] of directions) {
    const cells: [number, number][] = [[row, col]];
    for (const step of [1, -1]) {
      let r = row + dr * step;
      let c = col + dc * step;
      while (r >= 0 && r < ROWS && c >= 0 && c < COLS && grid[r][c] === who) {
        cells.push([r, c]);
        r += dr * step;
        c += dc * step;
      }
    }
    if (cells.length >= 4) return cells;
  }
  return null;
}

export const connect4: GameEngine<Connect4State, Connect4Move, Connect4View> = {
  create(ctx) {
    const red = randomSeat(ctx.random);
    return {
      grid: Array.from({ length: ROWS }, () => Array<Seat | null>(COLS).fill(null)),
      red,
      turn: red,
      winner: null,
      full: false,
      winLine: null,
      last: null,
    };
  },

  parseMove(raw) {
    return isRecord(raw) && isIntIn(raw.column, 0, COLS - 1) ? { column: raw.column } : null;
  },

  move(state, seat, { column }) {
    if (seat !== state.turn) return notYourTurn();

    // The disc falls to the lowest empty row in that column.
    let row = -1;
    for (let r = ROWS - 1; r >= 0; r--) {
      if (state.grid[r][column] === null) {
        row = r;
        break;
      }
    }
    if (row === -1) return conflict('That column is full.');

    state.grid[row][column] = seat;
    state.last = { row, col: column };
    const line = winningLine(state.grid, row, column);
    if (line) {
      state.winner = seat;
      state.winLine = line;
    } else if (state.grid[0].every((cell) => cell !== null)) {
      state.full = true; // top row full = board full = draw
    } else {
      state.turn = otherSeat(seat);
    }
    return null;
  },

  view(state) {
    return {
      grid: state.grid.map((row) => [...row]),
      red: state.red,
      turn: state.turn,
      winLine: state.winLine,
      last: state.last,
    };
  },

  outcome(state) {
    if (state.winner !== null) return { winner: state.winner };
    return state.full ? { winner: null } : null;
  },
};
