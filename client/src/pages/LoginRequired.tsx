import { Link, useLocation } from 'react-router';

// Shown instead of Chat, Play and Friends while logged out. Logging in happens on the
// Profile page; it remembers this page (`from`) and comes back here afterwards.
export default function LoginRequired() {
  const { pathname } = useLocation();
  return (
    <div className="card account">
      <h2>Log in to continue</h2>
      <p className="muted">Chat, Play and Friends need an account.</p>
      <Link to="/profile" state={{ from: pathname }} className="button-link">
        Log in or create an account
      </Link>
    </div>
  );
}
