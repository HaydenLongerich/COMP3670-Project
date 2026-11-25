import type { Seat } from '../tables';

/** Wrong guesses allowed before you're out (the six parts of the drawing). */
export const HANGMAN_LIVES = 6;

export type HangmanStatus = 'guessing' | 'solved' | 'out';

/**
 * Hangman race: both players guess the same secret word at the same time.
 * You only ever see your own letters; the word itself stays on the server until the end.
 */
export interface HangmanView {
  category: string;
  /** The word as you've found it so far: a letter, or null where you haven't found it. */
  word: (string | null)[];
  /** Letters you've tried, in order. */
  guessed: string[];
  mistakes: number;
  status: HangmanStatus;
  /** How the other player is doing, without giving their letters away. */
  opponent: {
    seat: Seat;
    /** Letters of the word they've uncovered (counting repeats). */
    found: number;
    mistakes: number;
    status: HangmanStatus;
  };
  /** The secret word, sent to both players only once the game is over. */
  answer: string | null;
}

/** Guess one letter, A-Z. */
export interface HangmanMove {
  letter: string;
}
