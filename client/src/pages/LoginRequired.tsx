import { Link, useLocation } from 'react-router';

// Shown instead of Play, Chat and Friends while logged out. Logging in happens on the
// Profile page; it remembers this page (`from`) and comes back here afterwards.
export default function LoginRequired() {
  const { pathname } = useLocation();
  return (
    <div className="page narrow">
      <div className="panel home-cta">
        <h2>Log in to continue</h2>
        <p className="muted">Play, Chat and Friends need an account.</p>
        <Link to="/profile" state={{ from: pathname }} className="pill dark">
          Log in or create an account
        </Link>
      </div>
    </div>
  );
}
