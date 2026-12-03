import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router';
import type { PublicUser } from '@group22/shared';
import { useFriends } from '../friends/useFriends';
import TableReminder from './TableReminder';
import ThemeToggle from './ThemeToggle';
import { useUnreadChats } from '../useUnreadChats';
import { initials } from '../initials';
import SoundToggle from './SoundToggle';

/** Who is logged in (from the session cookie). Checked again whenever sign-in changes. */
function useMe(signedIn: boolean): PublicUser | null {
  const [me, setMe] = useState<PublicUser | null>(null);
  useEffect(() => {
    let active = true;
    fetch('/api/me')
      .then((response) => (response.ok ? (response.json() as Promise<PublicUser>) : null))
      .then((user) => {
        if (active) setMe(user);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [signedIn]);
  return signedIn ? me : null;
}

/** Bell with a count of friend requests; opens a small panel listing them. */
function NotificationsBell() {
  const { view } = useFriends();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const requests = view?.incoming ?? [];

  useEffect(() => {
    if (!open) return;
    const onClick = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="bell" ref={ref}>
      <button
        type="button"
        className="icon-button"
        aria-label={`Notifications${requests.length ? ` (${requests.length})` : ''}`}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        {requests.length > 0 && <span className="bell-count">{requests.length}</span>}
      </button>
      {open && (
        <div className="bell-panel" role="menu">
          <strong>Notifications</strong>
          {requests.length === 0 ? (
            <p className="muted">You're all caught up. Game invites pop up as they arrive.</p>
          ) : (
            <ul>
              {requests.map((r) => (
                <li key={r.user.id}>
                  <b>{r.user.username}</b> wants to be your friend
                </li>
              ))}
            </ul>
          )}
          <Link to="/friends" className="bell-link" onClick={() => setOpen(false)}>
            Open Friends →
          </Link>
        </div>
      )}
    </div>
  );
}

// Page frame: one light top bar, no sidebar. Logo = Home; Play, Chat and Friends as
// plain links; notifications and your profile on the right.
export default function LoungeLayout({ signedIn }: { signedIn: boolean }) {
  const me = useMe(signedIn);
  const unreadChats = useUnreadChats();

  return (
    <>
      <header className="topbar">
        <div className="topbar-left">
          <Link to="/" className="wordmark" aria-label="Handshake home">
            <span className="wordmark-dot" aria-hidden="true" />
            Handshake
          </Link>
          <nav aria-label="Main">
            <NavLink to="/play">Play</NavLink>
            <NavLink to="/chats">
              Chat
              {signedIn && unreadChats > 0 && (
                <span className="unread-dot" aria-label={`${unreadChats} unread`} />
              )}
            </NavLink>
            <NavLink to="/friends">Friends</NavLink>
            <NavLink to="/connection">Connection</NavLink>
          </nav>
        </div>

        <div className="topbar-right">
          <SoundToggle />
          <ThemeToggle />
          {signedIn && <NotificationsBell />}
          {me ? (
            <NavLink to="/profile" className="me" aria-label="Your profile">
              <span className="avatar">{initials(me.username)}</span>
              <span className="me-name">{me.username}</span>
            </NavLink>
          ) : (
            <Link to="/profile" className="pill dark">
              Log in
            </Link>
          )}
        </div>
      </header>

      <TableReminder signedIn={signedIn} />

      <main className="content">
        <Outlet />
      </main>

      <footer className="site-footer">
        <div className="footer-inner">
          <div className="footer-brand">
            <Link to="/" className="wordmark">
              <span className="wordmark-dot" aria-hidden="true" />
              Handshake
            </Link>
            <p>Chat, challenge friends, and play a series. COMP-3670 · Group 22</p>
          </div>
          <nav className="footer-links" aria-label="Footer">
            <Link to="/play">Play</Link>
            <Link to="/chats">Chat</Link>
            <Link to="/friends">Friends</Link>
            <Link to="/connection">Connection</Link>
            <Link to="/profile">Profile</Link>
          </nav>
        </div>
      </footer>
    </>
  );
}
