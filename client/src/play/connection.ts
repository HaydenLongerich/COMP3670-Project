import { useEffect, useState } from 'react';
import type { ConnectionInfo } from '@group22/shared';
import { socket } from '../socket';

/**
 * This connection as the server sees it (the 4-tuple), plus the server's LAN addresses.
 * Asked again every few seconds: after the polling -> WebSocket upgrade, or a reconnect,
 * the connection (and so the 4-tuple) is a new one.
 */
export function useConnectionInfo(): ConnectionInfo | null {
  const [info, setInfo] = useState<ConnectionInfo | null>(null);

  useEffect(() => {
    let active = true;
    const load = () => {
      if (!socket.connected) return;
      socket.emit('net:info', (next) => {
        if (active) setInfo(next);
      });
    };
    const timer = setInterval(load, 5000);
    socket.on('connect', load);
    load();
    return () => {
      active = false;
      clearInterval(timer);
      socket.off('connect', load);
    };
  }, []);

  return info;
}

/** True when this page was opened as localhost, which only ever means "this computer". */
export const onThisComputer = () =>
  ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
