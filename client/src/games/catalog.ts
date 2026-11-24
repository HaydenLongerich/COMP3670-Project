// The games shown in the sidebar and on the Games page.
// Pages are visual mockups only for now: no game logic or server calls yet.
export interface GameInfo {
  path: string;
  name: string;
  icon: string;
  players: string;
  reward?: string;
}

export const GAMES: GameInfo[] = [
  { path: '/games/tic-tac-toe', name: 'Tic Tac Toe', icon: '❌', players: '2 players' },
  { path: '/games/connect-4', name: 'Connect 4', icon: '🔴', players: '2 players' },
  {
    path: '/games/hangman',
    name: 'Hangman',
    icon: '🔤',
    players: '1+ players',
    reward: '+2 series points',
  },
  {
    path: '/games/battleship',
    name: 'Battleship',
    icon: '🚢',
    players: '2 players',
    reward: '+3 series points',
  },
  {
    path: '/games/trivia-royale',
    name: 'Trivia Royale',
    icon: '❓',
    players: '2 players',
    reward: '+5 series points',
  },
];
