import { useEffect, useState, type ReactNode } from 'react';
import { socket } from '../socket';

// Home: log in / create account, plus the live-connection status check.
export default function HomePage({ loginPanel }: { loginPanel: ReactNode }) {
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
      <p className="muted">Chat with friends and play mini games together.</p>

      <div className="card home">
        {loginPanel}

        <table className="status-table">
          <tbody>
            <tr>
              <th>Server</th>
              <td>{health}</td>
            </tr>
            <tr>
              <th>Live connection</th>
              <td>{connected ? 'connected' : 'disconnected (log in to connect)'}</td>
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
