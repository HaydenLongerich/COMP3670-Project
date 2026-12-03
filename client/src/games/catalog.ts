import { TABLE_GAMES, TABLE_GAME_ORDER, type TableGame } from '@group22/shared';

// The games as shown on Home and the Play page's game shelf. Names, points and
// blurbs come from the server's game list (TABLE_GAMES), so they always match what a
// live table plays. Every game is played at a live table, so every card leads to /play.
export interface GameInfo {
  key: TableGame;
  name: string;
  players: string;
  description: string;
  points: number;
  /** Pale card background, and a deeper shade of the same palette colour for text on it. */
  tint: string;
  ink: string;
  /** The deeper corner colour of the card's frosted tile. */
  deep: string;
  /** Two palette colours for the wallpaper behind the game's icon. */
  wall: [string, string];
}

type Look = Pick<GameInfo, 'players' | 'tint' | 'ink' | 'deep' | 'wall'>;

// One palette colour per game (Peony, Carnation, Cotton Candy, Caramel, Mustard), with the
// next one along for its wallpaper. Logos are drawn by components/GameIcon.tsx (no emojis).
const LOOK: Record<TableGame, Look> = {
  tictactoe: {
    players: '2 players',
    tint: '#fdf0fb',
    deep: '#f6d0ef',
    ink: '#c4129f',
    wall: ['#ff69eb', '#ff86c8'],
  },
  connect4: {
    players: '2 players',
    tint: '#fdf2f7',
    deep: '#f6d4e5',
    ink: '#c2337f',
    wall: ['#ff86c8', '#ffa3a5'],
  },
  hangman: {
    players: '2 players',
    tint: '#fdf3f3',
    deep: '#f5d6d7',
    ink: '#c2334f',
    wall: ['#ffa3a5', '#ffbf81'],
  },
  battleship: {
    players: '2 players',
    tint: '#fef6ee',
    deep: '#f5ddc4',
    ink: '#a75807',
    wall: ['#ffbf81', '#ffdc5e'],
  },
  trivia: {
    players: '2 players',
    tint: '#fefaea',
    deep: '#f3e5ad',
    ink: '#8a6a00',
    wall: ['#ffdc5e', '#ff69eb'],
  },
  sos: {
    players: '2 players',
    tint: '#fdf0fb',
    deep: '#f6d0ef',
    ink: '#c4129f',
    wall: ['#ff69eb', '#ff86c8'],
  },
};

/** In order of points, like everywhere else (TABLE_GAME_ORDER). */
export const GAMES: GameInfo[] = TABLE_GAME_ORDER.map((key) => ({
  key,
  name: TABLE_GAMES[key].name,
  description: TABLE_GAMES[key].blurb,
  points: TABLE_GAMES[key].points,
  ...LOOK[key],
}));

export const pointsLabel = (points: number) =>
  `Winner earns +${points} series point${points === 1 ? '' : 's'}`;
