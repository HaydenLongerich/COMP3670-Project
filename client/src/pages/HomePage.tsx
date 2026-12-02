import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  TABLE_GAMES,
  type ChatMessage,
  type Friend,
  type PublicUser,
  type TableSummary,
} from '@group22/shared';
import { GAMES } from '../games/catalog';
import GameIcon from '../components/GameIcon';
import { socket } from '../socket';
import { useFriends } from '../friends/useFriends';
import { api, toastError } from '../play/api';
import { Toasts } from '../play/toasts';
import { useProfileStats } from './useProfileStats';

// Home, without boxes: everything sits straight on the page, split by space and thin lines.
//   1. The sunset sky: a greeting, the five games as round buttons (tap one to open a table),
//      and a "got a code?" box.
//   2. Your friends as ringed bubbles, online first, with Join or Invite under online ones.
//   3. Two plain lists side by side: open tables you can join, and your rooms + recent games.
// Signed out: the games in the sky lead to Profile to log in, then three short steps.

type RoomSummary = { id: string; name: string | null; latestMessage: ChatMessage | null };

const RESULT_TEXT = { win: 'Won', loss: 'Lost', draw: 'Draw', abandoned: 'Stopped' } as const;

/** The pastel sunset sky at the top of Home: gradient sky, a soft sun, rolling hills. */
function SunsetSky({ children }: { children: ReactNode }) {
  return (
    <section className="hero">
      <span className="hero-sun" aria-hidden="true" />
      <svg
        className="hero-hills"
        viewBox="0 0 1440 300"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M0 170 C 220 90 420 120 640 160 S 1100 80 1440 140 V300 H0Z"
          fill="#ffd3ee"
          opacity="0.75"
        />
        <path
          d="M0 210 C 260 150 520 190 760 205 S 1180 150 1440 195 V300 H0Z"
          fill="#ffc9d6"
          opacity="0.8"
        />
        <path
          d="M0 250 C 300 215 600 245 900 240 S 1260 225 1440 245 V300 H0Z"
          fill="#ffe2c4"
          opacity="0.9"
        />
      </svg>
      {children}
    </section>
  );
}

/** Who is logged in, with their id (the tables list identifies players by id). */
function useMe(): PublicUser | null {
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
  }, []);
  return me;
}

/** The lobby's list of tables, live (the server pushes lobby:tables when it changes). */
function useTables(): TableSummary[] | null {
  const [tables, setTables] = useState<TableSummary[] | null>(null);
  useEffect(() => {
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
  }, []);
  return tables;
}

/** Your chat rooms, each with its latest message. */
function useRooms(): RoomSummary[] | null {
  const [rooms, setRooms] = useState<RoomSummary[] | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/rooms', { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : []))
      .then((data: RoomSummary[]) => setRooms(data))
      .catch(() => {});
    return () => controller.abort();
  }, []);
  return rooms;
}

/** One game as a round button in the sky: its drawn logo, name and points. */
function GameOrb({ game, onPick }: { game: (typeof GAMES)[number]; onPick?: () => void }) {
  const inside = (
    <>
      <span className="orb" style={{ color: game.ink }}>
        <GameIcon game={game.key} size={30} />
      </span>
      <span className="orb-name">{game.name}</span>
      <span className="orb-points">
        +{game.points} {game.points === 1 ? 'pt' : 'pts'}
      </span>
    </>
  );
  return onPick ? (
    <button
      type="button"
      className="game-orb"
      onClick={onPick}
      aria-label={`Open a table to play ${game.name}`}
    >
      {inside}
    </button>
  ) : (
    <Link to="/profile" className="game-orb" aria-label={`Log in to play ${game.name}`}>
      {inside}
    </Link>
  );
}

/** Signed in: tap a game to open a table, or type a friend's code to sit at theirs. */
function SkyPlay() {
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  async function host() {
    if (busy) return;
    setBusy(true);
    const reply = await api.host();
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
      <div className="orb-row">
        {GAMES.map((game) => (
          <GameOrb key={game.key} game={game} onPick={host} />
        ))}
      </div>
      <form className="quick-join" onSubmit={join}>
        <span className="quick-join-label">or join with a code</span>
        <input
          aria-label="Table code"
          placeholder="K7QD"
          value={code}
          maxLength={4}
          onChange={(event) => setCode(event.target.value.toUpperCase())}
        />
        <button type="submit" className="pill dark" disabled={code.trim().length !== 4}>
          Join
        </button>
      </form>
    </>
  );
}

/** What a friend is doing, in a few words. */
function friendStatus(friend: Friend): string {
  if (!friend.online) return 'Offline';
  if (friend.table?.game) return TABLE_GAMES[friend.table.game].name;
  if (friend.table) return friend.table.open ? 'Seat free' : 'At a table';
  return 'Online';
}

/** Your friends as ringed bubbles (online first), with Join or Invite under the online ones. */
function FriendsRow({ friends }: { friends: Friend[] }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  async function invite(friend: Friend) {
    setBusy(true);
    const reply = await api.invite(friend.user.id);
    setBusy(false);
    toastError(reply);
    if (reply.ok) void navigate(`/play/${reply.data.code}`);
  }

  const online = friends.filter((f) => f.online).length;

  return (
    <section className="home-block">
      <div className="home-block-head">
        <h2 className="duo">
          Your friends <span>are around</span>
        </h2>
        <span className="muted">{online} online</span>
        <Link to="/friends" className="see-all">
          All friends →
        </Link>
      </div>
      <div className="friend-row">
        <Link to="/friends" className="friend-chip add">
          <span className="ring">+</span>
          Add friends
        </Link>
        {friends.map((f) => (
          <div key={f.user.id} className={`friend-chip${f.online ? '' : ' away'}`}>
            <Link to="/friends" className="chip-main">
              <span className="ring">
                {f.user.username[0].toUpperCase()}
                {f.online && <span className="online" aria-label="online" />}
              </span>
              {f.user.username}
              <small>{friendStatus(f)}</small>
            </Link>
            {f.online && f.table?.open ? (
              <Link to={`/play/${f.table.code}`} className="chip-action">
                Join
              </Link>
            ) : f.online && !f.table ? (
              <button
                type="button"
                className="chip-action"
                disabled={busy}
                onClick={() => invite(f)}
              >
                Invite
              </button>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  );
}

function describeTable(table: TableSummary): string {
  const who = table.players.map((p) => p.username).join(' vs ');
  if (table.status === 'waiting') return `${who} · seat free`;
  if (table.status === 'playing' && table.game) return `${who} · ${TABLE_GAMES[table.game].name}`;
  return `${who} · ${table.status === 'ended' ? 'series over' : 'picking a game'}`;
}

/** Open tables, then rooms and recent games: two plain lists side by side. */
function HomeLists() {
  const me = useMe();
  const tables = useTables();
  const rooms = useRooms();
  const { stats } = useProfileStats(true);

  const isMine = (t: TableSummary) => me !== null && t.players.some((p) => p.id === me.id);
  // Your own table first, then ones with a free seat, then the rest.
  const sorted = [...(tables ?? [])].sort(
    (a, b) =>
      Number(!isMine(a)) - Number(!isMine(b)) ||
      Number(a.status !== 'waiting') - Number(b.status !== 'waiting'),
  );

  return (
    <div className="home-lists">
      <section>
        <div className="list-head">
          <h3>Open tables</h3>
          <Link to="/play" className="see-all">
            Go to Play →
          </Link>
        </div>
        {tables === null ? (
          <p className="muted">Loading...</p>
        ) : sorted.length === 0 ? (
          <p className="muted">No tables right now. Tap a game above to open one.</p>
        ) : (
          <ul className="plain-list">
            {sorted.slice(0, 5).map((table) => (
              <li key={table.code}>
                <span className="code">{table.code}</span>
                <span className="grow">{describeTable(table)}</span>
                {isMine(table) ? (
                  <Link to={`/play/${table.code}`}>Your table</Link>
                ) : table.status === 'waiting' ? (
                  <Link to={`/play/${table.code}`}>Join</Link>
                ) : (
                  <span className="muted">full</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <div className="list-head">
          <h3>Rooms and recent games</h3>
          <Link to="/chats" className="see-all">
            All rooms →
          </Link>
        </div>
        <ul className="plain-list">
          {rooms?.slice(0, 3).map((room) => (
            <li key={`room-${room.id}`}>
              <Link to={`/chats/${room.id}`} className="grow row-link">
                <span className="hash">#</span>
                <span className="grow">
                  {room.name ?? `Room #${room.id}`}
                  <span className="muted">
                    {' · '}
                    {room.latestMessage
                      ? `${room.latestMessage.sender.username}: ${room.latestMessage.body}`
                      : 'no messages yet'}
                  </span>
                </span>
              </Link>
            </li>
          ))}
          {stats?.recent.slice(0, 3).map((game) => (
            <li key={`game-${game.matchId}`}>
              <span className={`result ${game.result}`}>{RESULT_TEXT[game.result]}</span>
              <span className="grow">
                {game.game in TABLE_GAMES
                  ? TABLE_GAMES[game.game as keyof typeof TABLE_GAMES].name
                  : game.game}{' '}
                <span className="muted">vs {game.opponent?.username ?? 'a deleted player'}</span>
              </span>
            </li>
          ))}
        </ul>
        {rooms?.length === 0 && stats?.recent.length === 0 && (
          <p className="muted">
            No rooms or games yet. <Link to="/chats">Create a room</Link> for your group.
          </p>
        )}
      </section>
    </div>
  );
}

function SignedInHome() {
  const { view } = useFriends();
  return (
    <>
      <FriendsRow friends={view?.friends ?? []} />
      <HomeLists />
      <Toasts />
    </>
  );
}

function SignedOutHome() {
  return (
    <section className="home-block">
      <h2 className="duo" style={{ textAlign: 'center' }}>
        Three steps <span>to game night</span>
      </h2>
      <ol className="steps">
        <li>
          <strong>Make an account</strong>
          <span className="muted">Pick a username. That's all it takes.</span>
        </li>
        <li>
          <strong>Find your group</strong>
          <span className="muted">Add friends and open a chat room together.</span>
        </li>
        <li>
          <strong>Play a series</strong>
          <span className="muted">Every win adds series points.</span>
        </li>
      </ol>
    </section>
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
    <>
      <SunsetSky>
        {signedIn ? (
          <h1>
            Hey {username}, <em>pick a game</em>
          </h1>
        ) : (
          <h1>
            Game night, <em>anywhere</em> you are
          </h1>
        )}
        <p>
          {signedIn
            ? 'Tap a game to open a table, then invite a friend.'
            : 'Chat with your group, challenge friends, and rack up series points across five quick games.'}
        </p>
        {signedIn ? (
          <SkyPlay />
        ) : (
          <>
            <div className="orb-row">
              {GAMES.map((game) => (
                <GameOrb key={game.key} game={game} />
              ))}
            </div>
            <Link to="/profile" className="pill dark hero-login">
              Log in or create an account
            </Link>
          </>
        )}
      </SunsetSky>

      <div className="page home-page">{signedIn ? <SignedInHome /> : <SignedOutHome />}</div>
    </>
  );
}
