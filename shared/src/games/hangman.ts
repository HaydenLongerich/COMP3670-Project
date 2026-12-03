import type { Seat } from '../tables';

// Hangman, one player against the other: one player picks a secret word (it must be in the
// dictionary), the other guesses it letter by letter. A match is 1, 3 or 5 rounds, and who
// picks the word either alternates or is drawn at random each round. Win a round by guessing
// the word, or, as the picker, by your word not being found. Most rounds won takes the match.

export type HangmanRounds = 1 | 3 | 5;
export type HangmanOrder = 'alternate' | 'random';

/** The choices made when the game is proposed. Both players see them before accepting. */
export interface HangmanOptions {
  rounds: HangmanRounds;
  order: HangmanOrder;
  /** Who picks the first word when the order alternates. Ignored for 'random'. */
  first: Seat;
}

export const HANGMAN_ROUNDS: readonly HangmanRounds[] = [1, 3, 5];

export const DEFAULT_HANGMAN_OPTIONS: HangmanOptions = { rounds: 1, order: 'alternate', first: 0 };

/** Word length limits for a picked word. */
export const HANGMAN_MIN_LETTERS = 3;
export const HANGMAN_MAX_LETTERS = 12;

/**
 * Wrong guesses allowed for a word of this length. Short words are harder to guess (fewer
 * letters to find, so fewer hits), so they get more misses; long words get fewer.
 */
export function hangmanLives(length: number): number {
  if (length <= 4) return 8;
  if (length <= 6) return 7;
  if (length <= 8) return 6;
  return 5;
}

/** Why a picked word can't be used (shape only; the server also checks the dictionary). */
export function hangmanWordProblem(word: string): string | null {
  if (!/^[A-Za-z]+$/.test(word)) return 'Letters only, no spaces or symbols.';
  if (word.length < HANGMAN_MIN_LETTERS) return `At least ${HANGMAN_MIN_LETTERS} letters.`;
  if (word.length > HANGMAN_MAX_LETTERS) return `At most ${HANGMAN_MAX_LETTERS} letters.`;
  return null;
}

/** Check options from the network. null if they don't make sense. */
export function parseHangmanOptions(raw: unknown): HangmanOptions | null {
  if (raw === undefined) return { ...DEFAULT_HANGMAN_OPTIONS };
  if (typeof raw !== 'object' || raw === null) return null;
  const { rounds, order, first } = raw as Record<string, unknown>;
  if (!(HANGMAN_ROUNDS as readonly unknown[]).includes(rounds)) return null;
  if (order !== 'alternate' && order !== 'random') return null;
  if (first !== 0 && first !== 1) return null;
  return { rounds: rounds as HangmanRounds, order, first };
}

/** "best of 3, taking turns, mimi picks first": `name` turns a seat into a player's name. */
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

/** How a finished round went. */
export interface HangmanRoundResult {
  round: number;
  picker: Seat;
  word: string;
  /** true = the guesser found it (they win the round); false = the picker wins it. */
  solved: boolean;
}

export interface HangmanView {
  options: HangmanOptions;
  /** 1-based. */
  round: number;
  /** Rounds won, by seat. */
  score: [number, number];
  /** Who picks the word this round; the other player guesses. */
  picker: Seat;
  /**
   * 'picking' until the picker has chosen a word, then 'guessing'. When a round ends (and the
   * match goes on) it is 'reveal': the word is shown to both until both press Next round.
   */
  phase: 'picking' | 'guessing' | 'reveal';
  /** In 'reveal': who has pressed Next round, by seat. */
  ready: [boolean, boolean];
  /** The word as the guesser has found it: a letter, or null. Empty while picking. */
  word: (string | null)[];
  /** The whole word: only for the picker (it's their word), or for both once it's over. */
  secret: string | null;
  /** Letters the guesser has tried, in order. */
  guessed: string[];
  mistakes: number;
  /** Wrong guesses allowed for this word (it depends on the word's length). */
  lives: number;
  status: HangmanStatus;
  /** The round before this one, so both players see how it ended. */
  last: HangmanRoundResult | null;
}

export type HangmanMove =
  | { type: 'pick'; word: string } // the picker chooses the word
  | { type: 'guess'; letter: string } // the guesser tries a letter, A-Z
  | { type: 'next' }; // after a round: ready for the next one (it starts once both are)
