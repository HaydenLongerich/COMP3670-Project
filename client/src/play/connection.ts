import { useEffect, useState } from 'react';
import type { ConnectionInfo } from '@group22/shared';
import { socket } from '../socket';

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

export const onThisComputer = () =>
  ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
