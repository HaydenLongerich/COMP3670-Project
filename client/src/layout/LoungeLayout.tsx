import { Link, NavLink, Outlet, useLocation } from 'react-router';
import PageBackground, { backgroundFor } from './PageBackground';
import SocialsSidebar from './SocialsSidebar';

// Page frame from the GameDesign mockups: top bar with the main sections,
// friends (online and offline) on the left, and the current page in the middle.
// The games are on the Games page and in the top bar.
export default function LoungeLayout({ signedIn }: { signedIn: boolean }) {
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
        <SocialsSidebar signedIn={signedIn} />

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
