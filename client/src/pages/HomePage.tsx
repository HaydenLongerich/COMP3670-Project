import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  TABLE_GAME_ORDER,
  TABLE_GAMES,
  type Friend,
  type PublicUser,
  type TableSummary,
} from '@group22/shared';
import { socket } from '../socket';
import { api, toastError } from '../play/api';
import { Invitations } from '../play/Invitations';
import { Toasts } from '../play/toasts';
import { useFriendsList } from '../friends/useFriendsList';
import { useProfileStats } from './useProfileStats';
import '../play/play.css';

// Home: the quickest way into a game.
// Logged in: host a table in one click, join one by code, invite an online friend (which opens
// a table for you), jump into a friend's open table, and see your totals at a glance.
// Logged out: what the site is, and a button to log in on Profile.
// The live-connection status (transport, round-trip time) stays at the bottom for the demo.

const GAME_ICONS: Record<(typeof TABLE_GAME_ORDER)[number], string> = {
  tictactoe: '❌',
  connect4: '🔴',
  hangman: '🔤',
  battleship: '🚢',
  trivia: '❓',
};

/** The lobby's list of tables, live (the server pushes lobby:tables when it changes). */
function useTables(signedIn: boolean) {
  const [tables, setTables] = useState<TableSummary[] | null>(null);

  useEffect(() => {
    if (!signedIn) return;
    let active = true;
    const watch = async () => {
      const reply = await api.watchLobby();
      if (active && reply.ok) setTables(reply.data);
    };
    socket.on('lobby:tables', setTables);
    socket.on('connect', watch);
    if (socket.connected) void watch();
    return () => {
      active = false;
      socket.off('lobby:tables', setTables);
      socket.off('connect', watch);
      if (socket.connected) socket.emit('lobby:unwatch');
    };
  }, [signedIn]);

  return tables;
}

/** Who is logged in, with their id (the tables list identifies players by id). */
function useMe(signedIn: boolean) {
  const [me, setMe] = useState<PublicUser | null>(null);
  useEffect(() => {
    if (!signedIn) return;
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

function friendActivity(friend: Friend): string {
  if (friend.table?.game) return `Playing ${TABLE_GAMES[friend.table.game].name}`;
  if (friend.table) return friend.table.open ? 'At a table, seat free' : 'At a table';
  return 'Online';
}

/** Server health and the live connection: transport and round-trip time (for the demo). */
function ConnectionStrip() {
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

    // Measure application-level round-trip time over the socket every 2s.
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
    <footer className="connection-strip">
      <span>
        Server <b className={health === 'ok' ? 'good' : 'bad'}>{health}</b>
      </span>
      <span>
        Live connection{' '}
        <b className={connected ? 'good' : 'bad'}>{connected ? 'connected' : 'disconnected'}</b>
      </span>
      <span>
        Transport <b>{transport}</b>
      </span>
      <span>
        Round-trip <b>{rttMs === null ? '-' : `${rttMs} ms`}</b>
      </span>
    </footer>
  );
}

function GamesShowcase() {
  return (
    <section className="home-games">
      <h2>The games</h2>
      <div className="home-games-grid">
        {TABLE_GAME_ORDER.map((game) => (
          <div key={game} className="home-game">
            <span className="icon" aria-hidden="true">
              {GAME_ICONS[game]}
            </span>
            <span className="name">{TABLE_GAMES[game].name}</span>
            <span className="blurb">{TABLE_GAMES[game].blurb}</span>
            <span className="points">
              +{TABLE_GAMES[game].points} {TABLE_GAMES[game].points === 1 ? 'point' : 'points'}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

function LoggedOutHome() {
  return (
    <>
      <section className="home-hero">
        <h1>
          GAME <span>LOUNGE</span>
        </h1>
        <p>Chat with friends and challenge them to quick two-player games.</p>
        <Link to="/profile" className="button-link primary">
          Log in or create an account
        </Link>
      </section>
      <GamesShowcase />
    </>
  );
}

function LoggedInHome({ username }: { username: string | null }) {
  const navigate = useNavigate();
  const me = useMe(true);
  const tables = useTables(true);
  const friends = useFriendsList();
  const { stats } = useProfileStats(true);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  const mine = me ? tables?.find((t) => t.players.some((p) => p.id === me.id)) : undefined;
  const online = friends?.friends.filter((f) => f.online) ?? [];
  // Friends' tables with a free seat that you could sit down at right now.
  const openTables = (tables ?? []).filter((t) => t.status === 'waiting' && t !== mine);

  async function host() {
    setBusy(true);
    const reply = await api.host();
    setBusy(false);
    toastError(reply);
    if (reply.ok) void navigate(`/play/${reply.data.code}`);
  }

  async function invite(friend: Friend) {
    setBusy(true);
    const reply = await api.invite(friend.user.id);
    setBusy(false);
    toastError(reply);
    if (reply.ok) void navigate(`/play/${reply.data.code}`);
  }

  function join(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const wanted = code.trim().toUpperCase();
    if (wanted.length === 4) void navigate(`/play/${wanted}`);
  }

  return (
    <>
      <section className="home-hero compact">
        <h1>
          Hey, <span>{username}</span>
        </h1>
        <p>Ready for a game?</p>
      </section>

      <div className="play">
        <Invitations />
      </div>

      <section className="home-play">
        <div className="home-card primary">
          {mine ? (
            <>
              <h2>You're at table {mine.code}</h2>
              <p className="muted">
                {mine.players.length < 2 ? 'Waiting for someone to sit down.' : 'Your game is on.'}
              </p>
              <Link to={`/play/${mine.code}`} className="button-link primary">
                Go to your table
              </Link>
            </>
          ) : (
            <>
              <h2>Start a game</h2>
              <p className="muted">Host a table and give a friend the 4-letter code.</p>
              <button type="button" className="primary" disabled={busy} onClick={host}>
                Host a table
              </button>
            </>
          )}
          <form className="home-join" onSubmit={join}>
            <input
              aria-label="Table code"
              placeholder="Got a code? e.g. K7QD"
              value={code}
              maxLength={4}
              onChange={(event) => setCode(event.target.value.toUpperCase())}
            />
            <button type="submit" disabled={code.trim().length !== 4}>
              Join
            </button>
          </form>
        </div>

        <div className="home-card">
          <h2>Friends online</h2>
          {!friends ? (
            <p className="muted">Loading...</p>
          ) : online.length === 0 ? (
            <p className="muted">
              {friends.friends.length === 0 ? (
                <>
                  No friends yet. <Link to="/friends">Add some</Link> to invite them here.
                </>
              ) : (
                'None of your friends are online right now.'
              )}
            </p>
          ) : (
            <ul className="home-friends">
              {online.map((friend) => (
                <li key={friend.user.id}>
                  <span className="dot" aria-hidden="true" />
                  <span className="who">
                    <span className="name">{friend.user.username}</span>
                    <span className="muted">{friendActivity(friend)}</span>
                  </span>
                  {friend.table?.open ? (
                    <Link to={`/play/${friend.table.code}`} className="button-link small">
                      Join
                    </Link>
                  ) : friend.table ? null : (
                    <button
                      type="button"
                      className="small"
                      disabled={busy}
                      onClick={() => invite(friend)}
                    >
                      Invite
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {openTables.length > 0 && (
            <p className="muted home-open">
              {openTables.length === 1 ? '1 open table' : `${openTables.length} open tables`} you
              can join. <Link to="/play">See all tables</Link>
            </p>
          )}
        </div>

        <Link to="/profile" className="home-card home-stats">
          <h2>Your stats</h2>
          <div className="home-stats-row">
            <span>
              <b>{stats ? stats.points : '–'}</b>
              points
            </span>
            <span>
              <b>{stats ? stats.wins : '–'}</b>
              wins
            </span>
            <span>
              <b>{stats ? stats.gamesPlayed : '–'}</b>
              played
            </span>
          </div>
          <span className="muted">See your profile →</span>
        </Link>
      </section>

      <GamesShowcase />
      <Toasts />
    </>
  );
}

export default function HomePage({
  signedIn,
  username,
}: {
  signedIn: boolean;
  username: string | null;
}) {
  return (
    <div className="home-page">
      {signedIn ? <LoggedInHome username={username} /> : <LoggedOutHome />}
      <ConnectionStrip />
    </div>
  );
}
