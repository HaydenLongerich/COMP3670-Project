import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { socket } from '../socket';
import { GAMES, pointsLabel, type GameInfo } from '../games/catalog';

// Home: the series lobby from the neon "Main menu" design (pick a game, see its
// points, start it), plus the live-connection status underneath. Logging in is on Profile.
// The series scores and Next Game are visual only for now.
export default function HomePage() {
  const navigate = useNavigate();
  const [selected, setSelected] = useState<GameInfo | null>(null);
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
    <>
      <h1>
        GAME <span>LOUNGE</span>
      </h1>
      <p className="subtitle">Choose a game and challenge your opponent.</p>

      <div className="game-layout lobby">
        <div className="game-panel">
          <p className="panel-label">GAME AREA</p>

          <h2>{selected ? selected.name : 'Choose a Game'}</h2>

          <p className="game-description">
            {selected ? selected.description : 'Pick a game below to begin.'}
          </p>

          <div className="game-picker">
            {GAMES.map((game) => (
              <button
                key={game.path}
                type="button"
                className={selected?.path === game.path ? 'selected' : undefined}
                onClick={() => setSelected(game)}
              >
                {game.name}
              </button>
            ))}
          </div>

          <div className="points-label">{selected && pointsLabel(selected.points)}</div>

          <button
            type="button"
            className="start-game"
            disabled={!selected}
            onClick={() => selected && navigate(selected.path)}
          >
            Start Game
          </button>
        </div>

        <div className="score-area">
          <div className="player-card player-one">
            <p>PLAYER 1</p>
            <h2>Player 1</h2>
            <div className="score">0</div>
            <span>Series Points</span>
          </div>

          <div className="player-card player-two">
            <p>PLAYER 2</p>
            <h2>Player 2</h2>
            <div className="score">0</div>
            <span>Series Points</span>
          </div>

          <button type="button" className="next-btn">
            Next Game
          </button>
        </div>
      </div>

      <div className="bottom-info">
        <p>Select any game to start your series.</p>
      </div>

      <div className="card home">
        <table className="status-table">
          <tbody>
            <tr>
              <th>Server</th>
              <td>{health}</td>
            </tr>
            <tr>
              <th>Live connection</th>
              <td>
                {connected ? (
                  'connected'
                ) : (
                  <>
                    disconnected (<Link to="/profile">log in</Link> to connect)
                  </>
                )}
              </td>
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
      </div>
    </>
  );
}
