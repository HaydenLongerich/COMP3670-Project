import type { Seat } from '@group22/shared';

/** Time and randomness are passed in, so tests can control them. */
export interface EngineContext {
  now: number;
  random: () => number;
}

/** For view(): over is true once the game has ended, however it ended (even a forfeit). */
export interface ViewContext extends EngineContext {
  over: boolean;
}

/** Why a move was refused. The status codes follow HTTP (Lect2 slide 23). */
export interface MoveError {
  status: 400 | 403 | 409;
  error: string;
}

export const notYourTurn = (): MoveError => ({ status: 403, error: 'Not your turn.' });
export const conflict = (error: string): MoveError => ({ status: 409, error });
export const badMove = (error: string): MoveError => ({ status: 400, error });

/**
 * One game's rules. The server owns the real state; each player only ever gets
 * view(state, seat), so hidden information (ships, answers, the secret word) never leaves
 * the server and can't be sniffed off the network.
 *
 * Written as methods (not arrow properties) so a GameEngine<Connect4State, ...> can be
 * stored in the registry as a GameEngine<unknown, ...>.
 */
export interface GameEngine<S, M, V> {
  /**
   * `options` = the setup from the proposal, already checked by parseOptions. `players` = how
   * many are playing, in seats 0 to players - 1 (2 unless the game takes more).
   */
  create(ctx: EngineContext, options?: unknown, players?: number): S;
  /**
   * Games with setup choices (Battleship's board size): check untrusted options from a
   * proposal. Return null if they are malformed; a missing value means the defaults.
   */
  parseOptions?(raw: unknown): unknown;
  /** Check an untrusted move from the network. Return null if it is malformed. */
  parseMove(raw: unknown): M | null;
  /** Apply a move, or say why it was refused. */
  move(state: S, seat: Seat, move: M, ctx: EngineContext): MoveError | null;
  /** What `seat` is allowed to see. Hidden things (ships, the word) can be shown once over. */
  view(state: S, seat: Seat, ctx: ViewContext): V;
  /** null while the game is running; otherwise the winner (null = draw). */
  outcome(state: S): { winner: Seat | null } | null;
  /** Timed games only: when the state next changes on its own (ms timestamp). */
  nextDeadline?(state: S): number | null;
  /** Called once that deadline has passed. */
  onDeadline?(state: S, ctx: EngineContext): void;
  /**
   * Games for more than two: `seat` gave up or left, and the game goes on without them. Only
   * called while two or more others are still playing. Two-player games leave it out: there
   * the other player simply wins.
   */
  drop?(state: S, seat: Seat, ctx: EngineContext): void;
}

export const otherSeat = (seat: Seat): Seat => (seat === 0 ? 1 : 0);

export const randomSeat = (random: () => number): Seat => (random() < 0.5 ? 0 : 1);

/** Narrow an unknown value to a plain object, for parseMove. */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A whole number in [min, max]. */
export function isIntIn(value: unknown, min: number, max: number): value is number {
  return Number.isInteger(value) && (value as number) >= min && (value as number) <= max;
}
