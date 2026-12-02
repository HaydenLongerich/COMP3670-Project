import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { GAMES } from '../games/catalog';
import PageBackground, { backgroundFor } from './PageBackground';

// Page frame from the GameDesign mockups: top bar with the main sections,
// games list on the left, and the current page in the middle.
export default function LoungeLayout() {
  const { pathname } = useLocation();
  return (
    <>
      <PageBackground name={backgroundFor(pathname)} />
      <header>
        <h2>
          <Link to="/">🎮 GAME LOUNGE</Link>
        </h2>
        <nav>
          <NavLink to="/" end>
            Home
          </NavLink>
          <NavLink to="/games">Games</NavLink>
          <NavLink to="/play">Play</NavLink>
          <NavLink to="/chats">Chat</NavLink>
          <NavLink to="/friends">Friends</NavLink>
          <NavLink to="/profile">Profile</NavLink>
        </nav>
      </header>

      <aside className="sidebar">
        <h3>Games</h3>
        {GAMES.map((game) => (
          <NavLink key={game.path} to={game.path}>
            {game.name}
          </NavLink>
        ))}

        <div className="sidebar-bottom">
          {/* Visual only for now: series logic isn't built yet. */}
          <button type="button" className="end-btn">
            End Series
          </button>
        </div>
      </aside>

      <main>
        <Outlet />
      </main>
    </>
  );
}
