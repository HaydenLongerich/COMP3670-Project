// The Profile page's stats and game history (GET /api/profile), read from the saved matches.
import type { GameType, PublicUser } from './models';
import type { TableGame } from './tables';

/** One saved game, from the viewing player's side. */
export interface ProfileGame {
  matchId: string;
  game: GameType;
  /** Who they played (null if that account was deleted). */
  opponent: PublicUser | null;
  /** abandoned = End Series stopped it before anyone won. */
  result: 'win' | 'loss' | 'draw' | 'abandoned';
  /** Won or lost because someone gave up, left or didn't come back. */
  byForfeit: boolean;
  /** When it ended (ISO time). */
  endedAt: string | null;
}

/** A player's record in one table game. */
export interface GameRecord {
  game: TableGame;
  wins: number;
  losses: number;
  draws: number;
}

export interface ProfileStats {
  /** When the account was made (ISO time). */
  memberSince: string;
  /** Finished games (wins + losses + draws); abandoned ones don't count. */
  gamesPlayed: number;
  wins: number;
  losses: number;
  draws: number;
  /** Series points from every win, all time (Tic Tac Toe 1, Hangman 2, ..., Trivia 5). */
  points: number;
  /** Every table game, in menu order, including ones not played yet (all zeros). */
  byGame: GameRecord[];
  /** The most recent games, newest first. */
  recent: ProfileGame[];
}
