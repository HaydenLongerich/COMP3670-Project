import { TABLE_GAMES, type TableGame } from '@group22/shared';

// The five games as shown on Home and the Play page's game shelf. Names, points and
// blurbs come from the server's game list (TABLE_GAMES), so they always match what a
// live table plays. Every game is played at a live table, so every card leads to /play.
export interface GameInfo {
  key: TableGame;
  name: string;
  icon: string;
  players: string;
  description: string;
  points: number;
  /** Pale card background, and a deeper shade of the same palette colour for text on it. */
  tint: string;
  ink: string;
}

// One palette colour per game: Peony, Carnation, Cotton Candy, Caramel, Mustard.
const LOOK: Record<TableGame, Pick<GameInfo, 'icon' | 'players' | 'tint' | 'ink'>> = {
  tictactoe: { icon: '❌', players: '2 players', tint: '#ffe8fb', ink: '#c4129f' },
  connect4: { icon: '🔴', players: '2 players', tint: '#ffeaf4', ink: '#c2337f' },
  hangman: { icon: '🔤', players: '2 players', tint: '#ffeded', ink: '#c2334f' },
  battleship: { icon: '🚢', players: '2 players', tint: '#fff1e3', ink: '#a75807' },
  trivia: { icon: '❓', players: '2 players', tint: '#fff7d9', ink: '#8a6a00' },
};

export const GAMES: GameInfo[] = (Object.keys(LOOK) as TableGame[]).map((key) => ({
  key,
  name: TABLE_GAMES[key].name,
  description: TABLE_GAMES[key].blurb,
  points: TABLE_GAMES[key].points,
  ...LOOK[key],
}));

export const pointsLabel = (points: number) =>
  `Winner earns +${points} series point${points === 1 ? '' : 's'}`;
