import type { TableGame } from '@group22/shared';

// Full-screen art behind every page. The images live in src/assets/backgrounds/
// and are picked in index.css by the data-bg name.
export type BackgroundName =
  | 'home'
  | 'games'
  | 'play'
  | 'table'
  | 'chat'
  | 'friends'
  | 'profile'
  | 'tic-tac-toe'
  | 'connect-4'
  | 'hangman'
  | 'battleship'
  | 'trivia-royale';

const GAME_PAGES = ['tic-tac-toe', 'connect-4', 'hangman', 'battleship', 'trivia-royale'];

/** The background for a URL path. */
export function backgroundFor(path: string): BackgroundName {
  const [section = '', sub] = path.split('/').filter(Boolean);
  if (section === 'games')
    return sub && GAME_PAGES.includes(sub) ? (sub as BackgroundName) : 'games';
  if (section === 'play') return sub ? 'table' : 'play';
  if (section === 'chats' || section === 'chat') return 'chat';
  if (section === 'friends' || section === 'profile') return section;
  return 'home';
}

/** The background for a game being played at a live table. */
export const TABLE_GAME_BACKGROUNDS: Record<TableGame, BackgroundName> = {
  tictactoe: 'tic-tac-toe',
  connect4: 'connect-4',
  hangman: 'hangman',
  battleship: 'battleship',
  trivia: 'trivia-royale',
  sos: 'table',
};

/** Later backgrounds cover earlier ones, so a page can swap in its own. */
export default function PageBackground({ name }: { name: BackgroundName }) {
  return <div className="page-bg" data-bg={name} aria-hidden="true" />;
}
