import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import LoungeLayout from './layout/LoungeLayout';
import HomePage from './pages/HomePage';
import GamesPage from './pages/GamesPage';
import PlaceholderPage from './pages/PlaceholderPage';
import TicTacToe from './games/TicTacToe';
import Connect4 from './games/Connect4';
import Hangman from './games/Hangman';
import Battleship from './games/Battleship';
import TriviaRoyale from './games/TriviaRoyale';

// Every page shares the Game Lounge frame (header + games sidebar).
// The server sends index.html for any non-API path, so these URLs work on refresh too.
export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<LoungeLayout />}>
          <Route index element={<HomePage />} />
          <Route path="games" element={<GamesPage />} />
          <Route path="games/tic-tac-toe" element={<TicTacToe />} />
          <Route path="games/connect-4" element={<Connect4 />} />
          <Route path="games/hangman" element={<Hangman />} />
          <Route path="games/battleship" element={<Battleship />} />
          <Route path="games/trivia-royale" element={<TriviaRoyale />} />
          <Route path="chat" element={<PlaceholderPage title="CHAT" accent="ROOMS" />} />
          <Route path="friends" element={<PlaceholderPage title="YOUR" accent="FRIENDS" />} />
          <Route path="profile" element={<PlaceholderPage title="YOUR" accent="PROFILE" />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
