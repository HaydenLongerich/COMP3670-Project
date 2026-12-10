import type { GameType, PublicUser } from './models';
import type { TableGame } from './tables';

export interface ProfileGame {
  matchId: string;
  game: GameType;
  opponent: PublicUser | null;
  result: 'win' | 'loss' | 'draw' | 'abandoned';
  byForfeit: boolean;
  endedAt: string | null;
}

export interface GameRecord {
  game: TableGame;
  wins: number;
  losses: number;
  draws: number;
}

export interface ProfileStats {
  memberSince: string;
  gamesPlayed: number;
  wins: number;
  losses: number;
  draws: number;
  points: number;
  byGame: GameRecord[];
  recent: ProfileGame[];
}
