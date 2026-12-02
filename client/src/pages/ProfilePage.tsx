import { useEffect, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { TABLE_GAMES, type ProfileGame, type ProfileStats } from '@group22/shared';

// Profile: where you log in, create an account and log out.
// Logged out, it shows the login form. Logged in, it shows your name, a Log out button, and
// your stats and game history from the saved matches (GET /api/profile). The Save Name,
// Friends and Best Partners parts are still visual only from the neon "Main menu" design.

/** The game's display name (chess isn't a table game, so it has no entry there). */
function gameName(game: ProfileGame['game']): string {
  return game in TABLE_GAMES ? TABLE_GAMES[game as keyof typeof TABLE_GAMES].name : game;
}

const RESULT_TEXT: Record<ProfileGame['result'], string> = {
  win: 'Won',
  loss: 'Lost',
  draw: 'Draw',
  abandoned: 'Stopped',
};

/** Your stats from the server, loaded when the page opens. null until they arrive. */
function useProfileStats(signedIn: boolean) {
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!signedIn) return;
    let active = true;
    fetch('/api/profile')
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json() as Promise<ProfileStats>;
      })
      .then((data) => {
        if (active) setStats(data);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [signedIn]);

  return { stats, error };
}

function HistoryRow({ game }: { game: ProfileGame }) {
  const when = game.endedAt ? new Date(game.endedAt).toLocaleString() : '';
  return (
    <li className={`history-row ${game.result}`}>
      <span className="history-result">{RESULT_TEXT[game.result]}</span>
      <span className="history-what">
        {gameName(game.game)} vs {game.opponent?.username ?? 'a deleted player'}
        {game.byForfeit && ' (forfeit)'}
      </span>
      <span className="history-when">{when}</span>
    </li>
  );
}

export default function ProfilePage({
  signedIn,
  loginPanel,
  username,
}: {
  signedIn: boolean;
  /** The login form, or "Welcome" + Log out once logged in (from login.tsx). */
  loginPanel: ReactNode;
  username: string | null;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  // Sent here from Chat, Play or Friends? Go back there once logged in.
  const from = (location.state as { from?: string } | null)?.from;
  const { stats, error } = useProfileStats(signedIn);
  /** A stat's number, or a dash while loading (or if it couldn't be loaded). */
  const show = (n: number | undefined) => (n === undefined ? '-' : n);

  useEffect(() => {
    if (signedIn && from) void navigate(from, { replace: true });
  }, [signedIn, from, navigate]);

  if (!signedIn) {
    return (
      <>
        <h1>
          YOUR <span>PROFILE</span>
        </h1>
        <p className="subtitle">Log in or create an account to play, chat and add friends.</p>
        <div className="card account">{loginPanel}</div>
      </>
    );
  }

  return (
    <>
      <h1>
        YOUR <span>PROFILE</span>
      </h1>
      <p className="subtitle">Your scores, friends and game history.</p>

      <div className="profile-card">
        <div className="avatar">👤</div>
        <h2>{username}</h2>
        <div className="account">{loginPanel}</div>

        <div className="name-edit">
          <input placeholder="Enter new username" aria-label="New username" />
          <button type="button">Save Name</button>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card cyan">
          <p>All-Time Score</p>
          <h2>{show(stats?.points)}</h2>
        </div>

        <div className="stat-card pink">
          <p>Total Wins</p>
          <h2>{show(stats?.wins)}</h2>
        </div>

        <div className="stat-card purple">
          <p>Games Played</p>
          <h2>{show(stats?.gamesPlayed)}</h2>
          {stats && stats.gamesPlayed > 0 && (
            <p className="stat-detail">
              {stats.wins} W · {stats.losses} L · {stats.draws} D
            </p>
          )}
        </div>
      </div>
      {error && <p className="muted center">Couldn't load your stats. Try refreshing.</p>}

      <div className="profile-details">
        <div className="detail-card">
          <h2>Friends</h2>
          <div className="input-row">
            <input placeholder="Friend's username" aria-label="Friend's username" />
            <button type="button">Add</button>
          </div>
          <p className="muted">No friends added yet.</p>
        </div>

        <div className="detail-card">
          <h2>Best Partners</h2>
          <p className="muted">No partners yet.</p>
        </div>

        <div className="detail-card">
          <h2>Game History</h2>
          {!stats ? (
            <p className="muted">{error ? '-' : 'Loading...'}</p>
          ) : stats.recent.length === 0 ? (
            <p className="muted">No games played yet.</p>
          ) : (
            <ul className="history-list">
              {stats.recent.map((game) => (
                <HistoryRow key={game.matchId} game={game} />
              ))}
            </ul>
          )}
        </div>
      </div>
    </>
  );
}
