import { Navigate, Outlet, Route, Routes } from 'react-router';
import Login from './login';
import Rooms from './Rooms';
import LoungeLayout from './layout/LoungeLayout';
import HomePage from './pages/HomePage';
import ChatRoomPage from './pages/ChatRoomPage';
import FriendsPage from './friends/FriendsPage';
import ProfilePage from './pages/ProfilePage';
import LobbyPage from './play/LobbyPage';
import TablePage from './play/TablePage';

// Five sections, all sharing the top bar (no sidebar):
//   Home /        Play /play -> live table /play/:code
//   Chat /chats -> room /chats/:id        Friends /friends        Profile /profile
// The old visual-only /games pages are folded into Play; their links redirect there.
// The server sends index.html for any non-API path, so these URLs work on refresh too.
export default function App() {
  return (
    <Login>
      {(signedIn, loginPanel) => (
        <Routes>
          <Route element={<LoungeLayout signedIn={signedIn} />}>
            <Route index element={<HomePage signedIn={signedIn} loginPanel={loginPanel} />} />
            <Route path="profile" element={<ProfilePage loginPanel={loginPanel} />} />

            {/* Everything live needs a login (the socket only accepts signed-in users). */}
            <Route
              element={
                signedIn ? (
                  <Outlet />
                ) : (
                  <div className="page narrow">
                    <div className="panel login-panel">{loginPanel}</div>
                  </div>
                )
              }
            >
              <Route path="play" element={<LobbyPage />} />
              <Route path="play/:code" element={<TablePage />} />
              <Route path="chats" element={<Rooms />} />
              <Route path="chats/:roomId" element={<ChatRoomPage />} />
              <Route path="friends" element={<FriendsPage />} />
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
