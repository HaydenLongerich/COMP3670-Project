// SOS rules (see shared/src/games/sos.ts). Who goes first is random each game.
import {
  DEFAULT_SOS_OPTIONS,
  SOS_SIZE_RULES,
  parseSosOptions,
  sosLinesThrough,
  type Seat,
  type SosLetter,
  type SosLine,
  type SosMove,
  type SosOptions,
  type SosView,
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

export interface SosState {
  options: SosOptions;
  squares: number;
  board: (SosLetter | null)[];
  writer: (Seat | null)[];
  lines: SosLine[];
  score: [number, number];
  turn: Seat;
  first: Seat;
  last: number | null;
  /** Set once the game is over: the winner, or null for a draw. */
  result: { winner: Seat | null } | null;
}

export const sos: GameEngine<SosState, SosMove, SosView> = {
  parseOptions(raw) {
    return parseSosOptions(raw);
  },

  create(ctx, options?: unknown) {
    const chosen = (options as SosOptions | undefined) ?? DEFAULT_SOS_OPTIONS;
    const squares = SOS_SIZE_RULES[chosen.size].squares;
    const first = randomSeat(ctx.random);
    return {
      options: { ...chosen },
      squares,
      board: Array<SosLetter | null>(squares * squares).fill(null),
      writer: Array<Seat | null>(squares * squares).fill(null),
      lines: [],
      score: [0, 0],
      turn: first,
      first,
      last: null,
      result: null,
    };
  },

  parseMove(raw) {
    // The board size isn't known here, so the square is range-checked in move().
    if (!isRecord(raw) || !isIntIn(raw.square, 0, 80)) return null;
    if (raw.letter !== 'S' && raw.letter !== 'O') return null;
    return { square: raw.square, letter: raw.letter };
  },

  move(state, seat, { square, letter }) {
    if (state.result) return conflict('The game is over.');
    if (seat !== state.turn) return notYourTurn();
    if (square >= state.board.length) return conflict('That square is off the board.');
    if (state.board[square] !== null) return conflict('That square is taken.');

    state.board[square] = letter;
    state.writer[square] = seat;
    state.last = square;
    const made = sosLinesThrough(state.board, state.squares, square);
    for (const cells of made) state.lines.push({ cells, seat });
    state.score[seat] += made.length;

    if (made.length > 0 && state.options.mode === 'first') {
      state.result = { winner: seat };
    } else if (state.board.every((cell) => cell !== null)) {
      const [a, b] = state.score;
      state.result = { winner: a === b ? null : a > b ? 0 : 1 };
    } else if (made.length === 0 || !state.options.bonus) {
      state.turn = otherSeat(seat);
    }
    return null;
  },

  view(state) {
    return {
      options: { ...state.options },
      squares: state.squares,
      board: [...state.board],
      writer: [...state.writer],
      lines: state.lines.map((line) => ({ cells: [...line.cells], seat: line.seat })),
      score: [state.score[0], state.score[1]],
      turn: state.turn,
      first: state.first,
      last: state.last,
    };
  },

  outcome(state) {
    return state.result;
  },
};
