import type { Seat } from '@group22/shared';

export interface EngineContext {
  now: number;
  random: () => number;
}

export interface ViewContext extends EngineContext {
  over: boolean;
}

export interface MoveError {
  status: 400 | 403 | 409;
  error: string;
}

export const notYourTurn = (): MoveError => ({ status: 403, error: 'Not your turn.' });
export const conflict = (error: string): MoveError => ({ status: 409, error });
export const badMove = (error: string): MoveError => ({ status: 400, error });

//Game engine
export interface GameEngine<S, M, V> {
  create(ctx: EngineContext, options?: unknown, players?: number): S;
  parseOptions?(raw: unknown): unknown;
  parseMove(raw: unknown): M | null;
  move(state: S, seat: Seat, move: M, ctx: EngineContext): MoveError | null;
  view(state: S, seat: Seat, ctx: ViewContext): V;
  outcome(state: S): { winner: Seat | null } | null;
  nextDeadline?(state: S): number | null;
  onDeadline?(state: S, ctx: EngineContext): void;
  drop?(state: S, seat: Seat, ctx: EngineContext): void;
}

export const otherSeat = (seat: Seat): Seat => (seat === 0 ? 1 : 0);

export const randomSeat = (random: () => number): Seat => (random() < 0.5 ? 0 : 1);

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isIntIn(value: unknown, min: number, max: number): value is number {
  return Number.isInteger(value) && (value as number) >= min && (value as number) <= max;
}
