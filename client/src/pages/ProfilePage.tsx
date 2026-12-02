import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { TABLE_GAMES, type GameRecord, type ProfileGame, type PublicUser } from '@group22/shared';
import { socket } from '../socket';
import { useProfileStats } from './useProfileStats';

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

/** One game's record, with a bar split into wins, draws and losses. */
function GameRow({ record }: { record: GameRecord }) {
  const played = record.wins + record.losses + record.draws;
  return (
    <li className="record-row">
      <div className="record-top">
        <span>{TABLE_GAMES[record.game].name}</span>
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
        <span>{gameName(game.game)}</span>
        <span className="muted">
          vs {game.opponent?.username ?? 'a deleted player'}
          {game.byForfeit && ' · forfeit'}
        </span>
      </span>
      <span className="history-when">{timeAgo(game.endedAt)}</span>
    </li>
  );
}

/** Live-connection details: handy for testing and for the networking report. */
function ConnectionStatus() {
  const [connected, setConnected] = useState(socket.connected);
  const [transport, setTransport] = useState('-');
  const [rttMs, setRttMs] = useState<number | null>(null);
  const [health, setHealth] = useState('checking...');

  useEffect(() => {
    const onUpgrade = (t: { name: string }) => setTransport(t.name);
    const onConnect = () => {
      setConnected(true);
      setTransport(socket.io.engine.transport.name);
      socket.io.engine.on('upgrade', onUpgrade);
    };
    const onDisconnect = () => setConnected(false);

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    if (socket.connected) onConnect();

    // Application-level round-trip time over the socket, every 2 s.
    const timer = setInterval(() => {
      if (!socket.connected) return;
      const sent = Date.now();
      socket.emit('system:ping', sent, () => setRttMs(Date.now() - sent));
    }, 2000);

    fetch('/api/health')
      .then((r) => r.json())
      .then((d: { ok: boolean }) => setHealth(d.ok ? 'ok' : 'error'))
      .catch(() => setHealth('unreachable'));

    return () => {
      clearInterval(timer);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.io.engine?.off('upgrade', onUpgrade);
    };
  }, []);

  return (
    <table className="status-table">
      <tbody>
        <tr>
          <th>Server</th>
          <td>{health}</td>
        </tr>
        <tr>
          <th>Live connection</th>
          <td>{connected ? 'connected' : 'disconnected'}</td>
        </tr>
        <tr>
          <th>Transport</th>
          <td>{transport}</td>
        </tr>
        <tr>
          <th>Round-trip time</th>
          <td>{rttMs === null ? '-' : `${rttMs} ms`}</td>
        </tr>
      </tbody>
    </table>
  );
}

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

// Profile: who you are, your numbers, and connection details. Stats, record by game and
// recent games come from the saved matches (GET /api/profile). Signed out, it's the login page.
export default function ProfilePage({
  signedIn,
  loginPanel,
}: {
  signedIn: boolean;
  loginPanel: ReactNode;
}) {
  const me = useMe(signedIn);
  const navigate = useNavigate();
  const location = useLocation();
  // Sent here from Play, Chat or Friends? Go back there once logged in.
  const from = (location.state as { from?: string } | null)?.from;
  useEffect(() => {
    if (me && from) void navigate(from, { replace: true });
  }, [me, from, navigate]);
  const { stats, error } = useProfileStats(me !== null);
  /** A number, or a dash while loading (or if it couldn't be loaded). */
  const show = (n: number | undefined) => (n === undefined ? '–' : n);
  const since = stats?.memberSince
    ? new Date(stats.memberSince).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
    : null;

  if (!me) {
    return (
      <div className="page narrow">
        <div className="panel login-panel">{loginPanel}</div>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="profile-hero">
        <span className="avatar">{me.username[0].toUpperCase()}</span>
        <div>
          <h1>{me.username}</h1>
          <p className="muted">
            {since ? `Member of Game Lounge since ${since}` : 'Member of Game Lounge'}
          </p>
        </div>
      </div>

      <div className="stats">
        <div className="stat" style={{ background: '#ffe8fb' }}>
          <span>Series points</span>
          <strong>{show(stats?.points)}</strong>
        </div>
        <div className="stat" style={{ background: '#ffeded' }}>
          <span>Wins</span>
          <strong>{show(stats?.wins)}</strong>
          {stats && stats.gamesPlayed > 0 && (
            <small>{percent(stats.wins, stats.gamesPlayed)}% win rate</small>
          )}
        </div>
        <div className="stat" style={{ background: '#fff7d9' }}>
          <span>Games played</span>
          <strong>{show(stats?.gamesPlayed)}</strong>
          {stats && stats.gamesPlayed > 0 && (
            <small>
              {stats.wins} W · {stats.losses} L · {stats.draws} D
            </small>
          )}
        </div>
      </div>

      {error && <p className="profile-error">Couldn't load your stats. Try refreshing.</p>}

      <div className="two-col section profile-panels" style={{ marginTop: 40 }}>
        <section className="panel">
          <h2>Game history</h2>
          {!stats ? (
            <p className="muted">{error ? '–' : 'Loading...'}</p>
          ) : stats.recent.length === 0 ? (
            <p className="muted">
              No games yet. <Link to="/play">Host a table</Link> and play a friend.
            </p>
          ) : (
            <ul className="history-list">
              {stats.recent.map((game) => (
                <HistoryRow key={game.matchId} game={game} />
              ))}
            </ul>
          )}
        </section>
        <section className="panel">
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
      </div>

      <section className="panel" style={{ marginTop: 16 }}>
        <h2>Connection</h2>
        <ConnectionStatus />
      </section>

      <div className="panel login-panel" style={{ marginTop: 16 }}>
        {loginPanel}
      </div>
    </div>
  );
}
