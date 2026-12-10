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

export function backgroundFor(path: string): BackgroundName {
  const [section = '', sub] = path.split('/').filter(Boolean);
  if (section === 'games')
    return sub && GAME_PAGES.includes(sub) ? (sub as BackgroundName) : 'games';
  if (section === 'play') return sub ? 'table' : 'play';
  if (section === 'chats' || section === 'chat') return 'chat';
  if (section === 'friends' || section === 'profile') return section;
  return 'home';
}
