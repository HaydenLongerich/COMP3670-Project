import type { Seat } from '../tables';

export type HangmanRounds = 1 | 3 | 5;
export type HangmanOrder = 'alternate' | 'random';

export interface HangmanOptions {
  rounds: HangmanRounds;
  order: HangmanOrder;
  first: Seat;
}

export const HANGMAN_ROUNDS: readonly HangmanRounds[] = [1, 3, 5];

export const DEFAULT_HANGMAN_OPTIONS: HangmanOptions = { rounds: 1, order: 'alternate', first: 0 };

export const HANGMAN_MIN_LETTERS = 3;
export const HANGMAN_MAX_LETTERS = 12;

//word rules
export function hangmanLives(length: number): number {
  if (length <= 4) return 8;
  if (length <= 6) return 7;
  if (length <= 8) return 6;
  return 5;
}

export function hangmanWordProblem(word: string): string | null {
  if (!/^[A-Za-z]+$/.test(word)) return 'Letters only, no spaces or symbols.';
  if (word.length < HANGMAN_MIN_LETTERS) return `At least ${HANGMAN_MIN_LETTERS} letters.`;
  if (word.length > HANGMAN_MAX_LETTERS) return `At most ${HANGMAN_MAX_LETTERS} letters.`;
  return null;
}

export function parseHangmanOptions(raw: unknown): HangmanOptions | null {
  if (raw === undefined) return { ...DEFAULT_HANGMAN_OPTIONS };
  if (typeof raw !== 'object' || raw === null) return null;
  const { rounds, order, first } = raw as Record<string, unknown>;
  if (!(HANGMAN_ROUNDS as readonly unknown[]).includes(rounds)) return null;
  if (order !== 'alternate' && order !== 'random') return null;
  if (first !== 0 && first !== 1) return null;
  return { rounds: rounds as HangmanRounds, order, first };
}

export function describeHangmanOptions(
  options: HangmanOptions,
  name: (seat: Seat) => string,
): string {
  const length = options.rounds === 1 ? '1 round' : `best of ${options.rounds}`;
  if (options.order === 'random') return `${length}, random word picker`;
  if (options.rounds === 1) return `${length}, ${name(options.first)} picks the word`;
  return `${length}, taking turns, ${name(options.first)} picks first`;
}

export type HangmanStatus = 'guessing' | 'solved' | 'out';

export interface HangmanRoundResult {
  round: number;
  picker: Seat;
  word: string;
  solved: boolean;
}

export interface HangmanView {
  options: HangmanOptions;
  round: number;
  score: [number, number];
  picker: Seat;
  phase: 'picking' | 'guessing' | 'reveal';
  ready: [boolean, boolean];
  word: (string | null)[];
  secret: string | null;
  guessed: string[];
  mistakes: number;
  lives: number;
  status: HangmanStatus;
  last: HangmanRoundResult | null;
}

export type HangmanMove =
  { type: 'pick'; word: string } | { type: 'guess'; letter: string } | { type: 'next' };
