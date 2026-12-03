import { Navigate, Outlet, Route, Routes } from 'react-router';
import Login from './login';
import Rooms from './Rooms';
import LoungeLayout from './layout/LoungeLayout';
import HomePage from './pages/HomePage';
import FriendsPage from './friends/FriendsPage';
import ProfilePage from './pages/ProfilePage';
import LoginRequired from './pages/LoginRequired';
import LobbyPage from './play/LobbyPage';
import ConnectionPage from './pages/ConnectionPage';
import TablePage from './play/TablePage';

// Five sections, all sharing the top bar (no sidebar):
//   Home /        Play /play -> live table /play/:code
//   Chat /chats -> room /chats/:id        Friends /friends        Profile /profile
//   Connection /connection (live network details, linked from the footer and Profile)
// The old visual-only /games pages are folded into Play; their links redirect there.
// The server sends index.html for any non-API path, so these URLs work on refresh too.
export default function App() {
  return (
    <Login>
      {(signedIn, loginPanel, username) => (
        <Routes>
          <Route element={<LoungeLayout signedIn={signedIn} />}>
            <Route index element={<HomePage signedIn={signedIn} username={username} />} />
            <Route
              path="profile"
              element={<ProfilePage signedIn={signedIn} loginPanel={loginPanel} />}
            />

            {/* Everything live needs a login (the socket only accepts signed-in users).
                Logging in happens on Profile; these pages point there while logged out. */}
            <Route element={signedIn ? <Outlet /> : <LoginRequired />}>
              <Route path="play" element={<LobbyPage />} />
              <Route path="play/:code" element={<TablePage />} />
              <Route path="chats/:roomId?" element={<Rooms username={username} />} />
              <Route path="friends" element={<FriendsPage />} />
              <Route path="connection" element={<ConnectionPage />} />
            </Route>

            <Route path="games/*" element={<Navigate to="/play" replace />} />
            <Route path="chat" element={<Navigate to="/chats" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      )}
    </Login>
  );
}
