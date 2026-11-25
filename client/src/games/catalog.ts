// The games shown in the sidebar, on Home and on the Games page.
// Pages are visual mockups only for now: no game logic or server calls yet.
// Descriptions and series points come from the neon "Main menu" design.
export interface GameInfo {
  path: string;
  name: string;
  icon: string;
  players: string;
  description: string;
  points: number;
}

export const GAMES: GameInfo[] = [
  {
    path: '/games/tic-tac-toe',
    name: 'Tic Tac Toe',
    icon: '❌',
    players: '2 players',
    description: 'Get three in a row before your opponent.',
    points: 1,
  },
  {
    path: '/games/connect-4',
    name: 'Connect 4',
    icon: '🔴',
    players: '2 players',
    description: 'Connect four pieces in a row to win.',
    points: 3,
  },
  {
    path: '/games/hangman',
    name: 'Hangman',
    icon: '🔤',
    players: '1+ players',
    description: 'Guess the hidden word before you run out of attempts.',
    points: 2,
  },
  {
    path: '/games/battleship',
    name: 'Battleship',
    icon: '🚢',
    players: '2 players',
    description: 'Find and destroy all enemy ships.',
    points: 3,
  },
  {
    path: '/games/trivia-royale',
    name: 'Trivia Royale',
    icon: '❓',
    players: '2 players',
    description: 'Answer trivia questions and beat your opponent.',
    points: 5,
  },
];

export const pointsLabel = (points: number) =>
  `Winner earns +${points} series point${points === 1 ? '' : 's'}`;
