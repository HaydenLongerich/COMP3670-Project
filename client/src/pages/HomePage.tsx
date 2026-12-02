import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { TABLE_GAMES, type ChatMessage } from '@group22/shared';
import { GAMES } from '../games/catalog';
import GameCard from '../components/GameCard';
import { useFriends } from '../friends/useFriends';

type RoomSummary = { id: string; name: string | null; latestMessage: ChatMessage | null };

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

/** Friends row, a "join your friend" banner, and your rooms (needs a login). */
function SignedInSections() {
  const { view } = useFriends();
  const [rooms, setRooms] = useState<RoomSummary[] | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/rooms', { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : []))
      .then((data: RoomSummary[]) => setRooms(data))
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const friends = view?.friends ?? [];
  const joinable = friends.find((f) => f.online && f.table?.open);

  return (
    <>
      {joinable?.table && (
        <div className="continue">
          <span>
            <strong>{joinable.user.username}</strong> has a free seat at table{' '}
            <strong>{joinable.table.code}</strong>
            {joinable.table.game ? ` (${TABLE_GAMES[joinable.table.game].name})` : ''}.
          </span>
          <Link to={`/play/${joinable.table.code}`} className="pill dark">
            Join them
          </Link>
        </div>
      )}

      <section className="section">
        <div className="section-head">
          <div>
            <h2 className="duo">
              Your friends <span>are around</span>
            </h2>
            <p className="muted">See who's online and jump into their table.</p>
          </div>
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
            <Link key={f.user.id} to="/friends" className="friend-chip">
              <span className="ring">
                {f.user.username[0].toUpperCase()}
                {f.online && <span className="online" aria-label="online" />}
              </span>
              {f.user.username}
              <small>
                {f.table?.game ? TABLE_GAMES[f.table.game].name : f.online ? 'Online' : 'Offline'}
              </small>
            </Link>
          ))}
        </div>
      </section>

      <GamesSection />

      <section className="section">
        <div className="section-head">
          <div>
            <h2 className="duo">
              Your rooms <span>double as lobbies</span>
            </h2>
            <p className="muted">Chat with your group, then start a game right from the room.</p>
          </div>
          <Link to="/chats" className="see-all">
            All rooms →
          </Link>
        </div>
        {rooms === null ? (
          <p className="muted">Loading rooms...</p>
        ) : rooms.length === 0 ? (
          <div className="empty">
            No rooms yet. <Link to="/chats">Create one</Link> and invite your group.
          </div>
        ) : (
          <div className="room-grid">
            {rooms.slice(0, 6).map((room) => (
              <Link key={room.id} to={`/chats/${room.id}`} className="room-card">
                <strong>{room.name ?? `Room #${room.id}`}</strong>
                <span>
                  {room.latestMessage
                    ? `${room.latestMessage.sender.username}: ${room.latestMessage.body}`
                    : 'No messages yet'}
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

function GamesSection() {
  return (
    <section className="section">
      <div className="section-head">
        <div>
          <h2 className="duo">
            Five games, <span>one series</span>
          </h2>
          <p className="muted">Every win adds series points. Pick a game and host a table.</p>
        </div>
        <Link to="/play" className="see-all">
          Go to Play →
        </Link>
      </div>
      <div className="game-grid">
        {GAMES.map((game) => (
          <GameCard key={game.key} game={game} />
        ))}
      </div>
    </section>
  );
}

// Home: a sunset-sky hero, then friends, games and rooms. Signed-out visitors get the
// login card over the bottom of the sky and a short "how it works".
export default function HomePage({
  signedIn,
  loginPanel,
}: {
  signedIn: boolean;
  loginPanel: ReactNode;
}) {
  return (
    <>
      <SunsetSky>
        <h1>
          Game night, <em>anywhere</em> you are
        </h1>
        <p>
          Chat with your group, challenge friends, and rack up series points across five quick
          games.
        </p>
        {signedIn && (
          <div className="hero-actions">
            <Link to="/play" className="pill light">
              Start playing
            </Link>
            <Link to="/chats" className="pill ghost">
              Open your rooms
            </Link>
          </div>
        )}
      </SunsetSky>

      <div className="page" style={{ paddingTop: signedIn ? 24 : 0 }}>
        {signedIn ? (
          <SignedInSections />
        ) : (
          <>
            <div className="panel login-panel home-login">{loginPanel}</div>

            <section className="section">
              <h2 className="duo" style={{ textAlign: 'center' }}>
                Three steps <span>to game night</span>
              </h2>
              <div className="stats" style={{ marginTop: 28 }}>
                <div className="panel">
                  <h2>1. Make an account</h2>
                  <p className="muted">Pick a username. That's all it takes.</p>
                </div>
                <div className="panel">
                  <h2>2. Find your group</h2>
                  <p className="muted">Add friends and open a chat room together.</p>
                </div>
                <div className="panel">
                  <h2>3. Play a series</h2>
                  <p className="muted">Start a game from the room. Wins earn series points.</p>
                </div>
              </div>
            </section>

            <GamesSection />
          </>
        )}
      </div>
    </>
  );
}
