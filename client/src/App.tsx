import { Link, Navigate, Outlet, Route, Routes, useParams } from 'react-router';
import Login from './login';
import RoomHistory from './RoomHistory';
import Rooms from './Rooms';
import LoungeLayout from './layout/LoungeLayout';
import HomePage from './pages/HomePage';
import GamesPage from './pages/GamesPage';
import FriendsPage from './friends/FriendsPage';
import ProfilePage from './pages/ProfilePage';
import LoginRequired from './pages/LoginRequired';
import TicTacToe from './games/TicTacToe';
import Connect4 from './games/Connect4';
import Hangman from './games/Hangman';
import Battleship from './games/Battleship';
import TriviaRoyale from './games/TriviaRoyale';
import LobbyPage from './play/LobbyPage';
import TablePage from './play/TablePage';

// Every page shares the Game Lounge frame (header + games sidebar).
// The server sends index.html for any non-API path, so these URLs work on refresh too.
export default function App() {
  return (
    <Login>
      {(signedIn, loginPanel, username) => (
        <Routes>
          <Route element={<LoungeLayout signedIn={signedIn} />}>
            <Route index element={<HomePage signedIn={signedIn} username={username} />} />
            <Route path="games" element={<GamesPage />} />
            <Route path="games/tic-tac-toe" element={<TicTacToe />} />
            <Route path="games/connect-4" element={<Connect4 />} />
            <Route path="games/hangman" element={<Hangman />} />
            <Route path="games/battleship" element={<Battleship />} />
            <Route path="games/trivia-royale" element={<TriviaRoyale />} />
            <Route path="chat" element={<Navigate to="/chats" replace />} />
            {/* Logging in happens on Profile; these pages point there while logged out. */}
            <Route element={signedIn ? <Outlet /> : <LoginRequired />}>
              <Route path="chats" element={<Rooms />} />
              <Route path="chats/:roomId" element={<ChatPage />} />
              <Route path="play" element={<LobbyPage />} />
              <Route path="play/:code" element={<TablePage />} />
              <Route path="friends" element={<FriendsPage />} />
            </Route>
            <Route
              path="profile"
              element={
                <ProfilePage signedIn={signedIn} loginPanel={loginPanel} username={username} />
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      )}
    </Login>
  );
}

function ChatPage() {
  const { roomId } = useParams();

  if (!roomId) return <p>Room ID is missing.</p>;

  return (
    <section>
      <div className="chat-room-heading">
        <Link to="/chats" className="chat-back"> ← Back to chats  </Link>
        <h2>Room #{roomId}</h2>
        <RoomHistory key={roomId} roomId={roomId} />
      </div>
    </section>
  );
}
