import { useEffect, useState, type ReactNode } from 'react';
import type { PublicUser } from '@group22/shared';
import { socket } from '../socket';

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

// Profile: who you are, your numbers, and connection details. Stats and history aren't
// tracked by the server yet, so they show zeros for now. Signed out, it's the login page.
export default function ProfilePage({ loginPanel }: { loginPanel: ReactNode }) {
  const me = useMe();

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
          <p className="muted">Member of Game Lounge</p>
        </div>
      </div>

      <div className="stats">
        <div className="stat" style={{ background: '#ffe8fb' }}>
          <span>Series points</span>
          <strong>0</strong>
        </div>
        <div className="stat" style={{ background: '#ffeded' }}>
          <span>Wins</span>
          <strong>0</strong>
        </div>
        <div className="stat" style={{ background: '#fff7d9' }}>
          <span>Games played</span>
          <strong>0</strong>
        </div>
      </div>

      <div className="two-col section" style={{ marginTop: 40 }}>
        <section className="panel">
          <h2>Game history</h2>
          <p className="muted">Your finished series will show up here.</p>
        </section>
        <section className="panel">
          <h2>Connection</h2>
          <ConnectionStatus />
        </section>
      </div>

      <div className="panel login-panel" style={{ marginTop: 16 }}>
        {loginPanel}
      </div>
    </div>
  );
}
