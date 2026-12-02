import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { TABLE_GAMES, type PublicUser, type TableSummary } from '@group22/shared';
import { socket } from '../socket';
import { api, toastError } from './api';
import ConnectionPanel from './ConnectionPanel';
import GameCard from '../components/GameCard';
import { GAMES } from '../games/catalog';
import { Invitations } from './Invitations';
import { Toasts } from './toasts';
import './play.css';

/** Who is logged in (from the session cookie). */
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

function describeTable(table: TableSummary): string {
  switch (table.status) {
    case 'waiting':
      return 'open seat';
    case 'choosing':
      return 'picking a game';
    case 'playing':
      return table.game ? `playing ${TABLE_GAMES[table.game].name}` : 'playing';
    case 'ended':
      return 'series over';
  }
}

/** /play — host a table, join one by code, or pick one from the live list. */
export default function LobbyPage() {
  const navigate = useNavigate();
  const me = useMe();
  const [tables, setTables] = useState<TableSummary[] | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  // The server pushes the list (lobby:tables) whenever a table opens, fills up or closes.
  useEffect(() => {
    let active = true;
    const watch = async () => {
      const reply = await api.watchLobby();
      if (active && reply.ok) setTables(reply.data);
    };
    const onTables = (list: TableSummary[]) => setTables(list);

    socket.on('lobby:tables', onTables);
    socket.on('connect', watch);
    if (socket.connected) void watch();
    return () => {
      active = false;
      socket.off('lobby:tables', onTables);
      socket.off('connect', watch);
      if (socket.connected) socket.emit('lobby:unwatch');
    };
  }, []);

  async function host() {
    setBusy(true);
    const reply = await api.host();
    setBusy(false);
    toastError(reply);
    if (reply.ok) navigate(`/play/${reply.data.code}`);
  }

  function join(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const wanted = code.trim().toUpperCase();
    if (wanted.length === 4) navigate(`/play/${wanted}`);
  }

  const mine = me ? tables?.find((t) => t.players.some((p) => p.id === me.id)) : undefined;

  return (
    <div className="page play lobby">
      <div className="page-head">
        <h1>
          Play <span>together</span>
        </h1>
        <p className="muted">
          Sit down with a friend on this server: another window, or another device on the same
          Wi-Fi. Win games for series points. Tables are for friends only unless the host opens them
          up.
        </p>
      </div>

      <div className="game-grid">
        {GAMES.map((game) => (
          <GameCard key={game.key} game={game} />
        ))}
      </div>

      <Invitations />

      {mine && (
        <div className="banner incoming">
          You're sitting at table <strong>{mine.code}</strong>.{' '}
          <Link to={`/play/${mine.code}`}>Go back to it</Link>
        </div>
      )}

      <div className="lobby-actions">
        <div className="card">
          <h2>Host a table</h2>
          <p className="muted">You get a 4-character code to give your friend.</p>
          <button type="button" className="gold" disabled={busy} onClick={host}>
            Host a table
          </button>
        </div>

        <form className="card" onSubmit={join}>
          <h2>Join a table</h2>
          <input
            aria-label="Table code"
            placeholder="Code, e.g. K7QD"
            value={code}
            maxLength={4}
            onChange={(event) => setCode(event.target.value.toUpperCase())}
          />
          <button type="submit" disabled={code.trim().length !== 4}>
            Join
          </button>
        </form>
      </div>

      <section className="card tables">
        <h2>Tables on this server</h2>
        {tables === null ? (
          <p className="muted">Loading...</p>
        ) : tables.length === 0 ? (
          <p className="muted">No tables yet. Host one!</p>
        ) : (
          <ul>
            {tables.map((table) => {
              const isMine = mine?.code === table.code;
              return (
                <li key={table.code}>
                  <span className="code">{table.code}</span>
                  <span className="who">
                    {table.players.map((p) => p.username).join(' vs ')}
                    {table.friendsOnly && <span className="badge">friends only</span>}
                  </span>
                  <span className={`state ${table.status}`}>{describeTable(table)}</span>
                  {isMine ? (
                    <Link to={`/play/${table.code}`}>Return</Link>
                  ) : table.status === 'waiting' ? (
                    <Link to={`/play/${table.code}`}>Join</Link>
                  ) : (
                    <span className="muted">full</span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <ConnectionPanel />
      <Toasts />
    </div>
  );
}
