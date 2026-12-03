import { useEffect, useState } from 'react';
import { socket } from '../socket';
import ConnectionPanel from '../play/ConnectionPanel';
import '../play/play.css';

// /connection: everything about the live connection in one place. The quick status (server up,
// socket connected, transport, ping) and the detailed panel with the lecture concepts (TCP
// 4-tuple, EstimatedRTT, LAN addresses, recent requests). Used to be spread over Play, every
// room and Profile.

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

export default function ConnectionPage() {
  return (
    <div className="page play connection-page">
      <div className="page-head">
        <h1>
          Your <span>connection</span>
        </h1>
        <p className="muted">
          How your browser is talking to the game server right now, with the networking ideas from
          the lectures shown live.
        </p>
      </div>

      <section className="card status">
        <h2>Status</h2>
        <ConnectionStatus />
      </section>

      <ConnectionPanel />
    </div>
  );
}
