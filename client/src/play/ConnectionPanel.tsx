import { useEffect, useState } from 'react';
import type { ConnectionInfo } from '@group22/shared';
import { socket } from '../socket';
import { useRequestLog } from './api';
import { useRtt } from './rtt';

const ms = (value: number | null) => (value === null ? '-' : `${value.toFixed(1)} ms`);

/** "Your connection": the lecture concepts, live for this player. */
export default function ConnectionPanel() {
  const rtt = useRtt();
  const requests = useRequestLog();
  const [info, setInfo] = useState<ConnectionInfo | null>(null);

  useEffect(() => {
    let active = true;
    const load = () => {
      if (!socket.connected) return;
      socket.emit('net:info', (next) => {
        if (active) setInfo(next);
      });
    };
    // Ask again now and then: after the polling -> WebSocket upgrade, or a reconnect,
    // the connection (and so the 4-tuple) is a new one.
    const timer = setInterval(load, 5000);
    socket.on('connect', load);
    load();
    return () => {
      active = false;
      clearInterval(timer);
      socket.off('connect', load);
    };
  }, []);

  return (
    <section className="card net">
      <h2>Your connection</h2>
      <dl>
        <dt>TCP 4-tuple</dt>
        <dd>
          {info
            ? `${info.client.address}:${info.client.port} → ${info.server.address}:${info.server.port}`
            : '-'}
          <small>
            Client IP:port → server IP:port. TCP uses all four to find your socket (Lecture 4).
          </small>
        </dd>

        <dt>Transport</dt>
        <dd>
          {info ? `${info.transport} over TCP` : '-'}
          <small>Moves must arrive, and in order, so the game uses TCP, not UDP.</small>
        </dd>

        <dt>Round-trip time</dt>
        <dd>
          SampleRTT {ms(rtt.sample)} · EstimatedRTT {ms(rtt.estimated)} · DevRTT {ms(rtt.deviation)}
          <small>
            EstimatedRTT = 0.875·EstimatedRTT + 0.125·SampleRTT and TimeoutInterval = EstimatedRTT +
            4·DevRTT = {ms(rtt.timeout)} (Lecture 4). A request with no reply after TimeoutInterval
            (at least 1 s) shows a "still waiting" message.
          </small>
        </dd>

        <dt>Server on the LAN</dt>
        <dd>
          {info && info.lanAddresses.length > 0
            ? info.lanAddresses.map((ip) => `${ip}:${info.serverPort}`).join(', ')
            : '-'}
          <small>
            Private addresses like 192.168.x.x only work inside the same network: NAT hides them
            from the internet (Lecture 5).
          </small>
        </dd>
      </dl>

      {info?.viaProxy && (
        <p className="muted small">
          You're on <code>npm run dev</code>: the browser talks to the Vite dev server on port 5173,
          which forwards to the game server on {info.serverPort}. The 4-tuple above is that
          forwarded connection.
        </p>
      )}

      <h3>Recent requests</h3>
      {requests.length === 0 ? (
        <p className="muted small">None yet.</p>
      ) : (
        <ul className="requests">
          {requests.map((request) => (
            <li key={request.id} className={request.status === 200 ? 'ok' : 'err'}>
              <code>{request.event}</code> → {request.status}
              {request.error ? ` ${request.error}` : ''} <span>({request.ms} ms)</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
