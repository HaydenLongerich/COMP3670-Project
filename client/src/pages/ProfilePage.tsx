import { useEffect, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { TABLE_GAMES, type GameRecord, type ProfileGame } from '@group22/shared';
import { useProfileStats } from './useProfileStats';

// Profile: where you log in, create an account and log out.
// Logged out, it shows the login form. Logged in: your name and Log out, your totals, your
// record in each game, and your recent games, all from the saved matches (GET /api/profile).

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

/** "5 min ago", "3 h ago", "yesterday", or the date. */
function timeAgo(iso: string | null): string {
  if (!iso) return '';
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  if (hours < 48) return 'yesterday';
  return new Date(iso).toLocaleDateString();
}

const percent = (part: number, whole: number) =>
  whole === 0 ? 0 : Math.round((part / whole) * 100);

function Stat({ label, value, tone }: { label: string; value: ReactNode; tone: string }) {
  return (
    <div className={`profile-stat ${tone}`}>
      <span className="value">{value}</span>
      <span className="label">{label}</span>
    </div>
  );
}

/** One game's record, with a bar split into wins, draws and losses. */
function GameRow({ record }: { record: GameRecord }) {
  const played = record.wins + record.losses + record.draws;
  return (
    <li className="record-row">
      <div className="record-top">
        <span className="record-game">{TABLE_GAMES[record.game].name}</span>
        <span className="record-numbers">
          {played === 0 ? (
            <span className="muted">Not played yet</span>
          ) : (
            <>
              <b className="w">{record.wins}W</b> <b className="d">{record.draws}D</b>{' '}
              <b className="l">{record.losses}L</b>
            </>
          )}
        </span>
      </div>
      <div className="record-bar" aria-hidden="true">
        {played > 0 && (
          <>
            <span className="w" style={{ width: `${percent(record.wins, played)}%` }} />
            <span className="d" style={{ width: `${percent(record.draws, played)}%` }} />
            <span className="l" style={{ width: `${percent(record.losses, played)}%` }} />
          </>
        )}
      </div>
    </li>
  );
}

function HistoryRow({ game }: { game: ProfileGame }) {
  return (
    <li className={`history-row ${game.result}`}>
      <span className="history-result">{RESULT_TEXT[game.result]}</span>
      <span className="history-what">
        <span className="history-game">{gameName(game.game)}</span>
        <span className="muted">
          vs {game.opponent?.username ?? 'a deleted player'}
          {game.byForfeit && ' · forfeit'}
        </span>
      </span>
      <span className="history-when">{timeAgo(game.endedAt)}</span>
    </li>
  );
}

export default function ProfilePage({
  signedIn,
  loginPanel,
  username,
}: {
  signedIn: boolean;
  /** The login form, or the Log out button once logged in (from login.tsx). */
  loginPanel: ReactNode;
  username: string | null;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  // Sent here from Chat, Play or Friends? Go back there once logged in.
  const from = (location.state as { from?: string } | null)?.from;
  const { stats, error } = useProfileStats(signedIn);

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

  /** A number, or a dash while loading (or if it couldn't be loaded). */
  const show = (n: number | undefined) => (n === undefined ? '–' : n);
  const since = stats?.memberSince
    ? new Date(stats.memberSince).toLocaleDateString(undefined, {
        month: 'long',
        year: 'numeric',
      })
    : null;

  return (
    <div className="profile">
      <section className="profile-header">
        <div className="profile-avatar" aria-hidden="true">
          {username?.charAt(0).toUpperCase()}
        </div>
        <div className="profile-name">
          <h1>{username}</h1>
          <p className="muted">{since ? `Playing since ${since}` : ' '}</p>
        </div>
        <div className="profile-actions">{loginPanel}</div>
      </section>

      {error && <p className="profile-error">Couldn't load your stats. Try refreshing.</p>}

      <section className="profile-stats">
        <Stat label="Series points" value={show(stats?.points)} tone="blue" />
        <Stat label="Wins" value={show(stats?.wins)} tone="green" />
        <Stat label="Games played" value={show(stats?.gamesPlayed)} tone="purple" />
        <Stat
          label="Win rate"
          value={stats ? `${percent(stats.wins, stats.gamesPlayed)}%` : '–'}
          tone="pink"
        />
      </section>

      <div className="profile-columns">
        <section className="profile-panel">
          <h2>Record by game</h2>
          {stats ? (
            <ul className="record-list">
              {stats.byGame.map((record) => (
                <GameRow key={record.game} record={record} />
              ))}
            </ul>
          ) : (
            <p className="muted">{error ? '–' : 'Loading...'}</p>
          )}
        </section>

        <section className="profile-panel">
          <h2>Recent games</h2>
          {!stats ? (
            <p className="muted">{error ? '–' : 'Loading...'}</p>
          ) : stats.recent.length === 0 ? (
            <p className="muted empty">
              No games yet. <Link to="/play">Find a table</Link> and play a friend.
            </p>
          ) : (
            <ul className="history-list">
              {stats.recent.map((game) => (
                <HistoryRow key={game.matchId} game={game} />
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
