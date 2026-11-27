import { useEffect, useState } from 'react';
import type { Notice, TableView } from '@group22/shared';
import { socket } from '../socket';
import { api } from './api';
import { toast } from './toasts';

export interface TableError {
  status: number;
  message: string;
}

/**
 * Sit at table `code` and keep its state up to date.
 * - Joins (or rejoins) on load and again after every reconnect.
 * - Keeps only the newest state: a view whose seq is lower than one already shown is
 *   ignored, like TCP using sequence numbers to keep data in order (Lect4 slides 29-30).
 */
export function useTable(code: string) {
  const [view, setView] = useState<TableView | null>(null);
  const [error, setError] = useState<TableError | null>(null);
  const [connected, setConnected] = useState(socket.connected);

  useEffect(() => {
    let active = true;
    let newestSeq = -1;

    const accept = (next: TableView) => {
      if (!active || next.code !== code || next.seq < newestSeq) return;
      newestSeq = next.seq;
      setView(next);
      setError(null);
    };

    const join = async () => {
      const reply = await api.join(code);
      if (!active) return;
      if (reply.ok) {
        accept(reply.data);
        return;
      }
      // The table is gone (it closed, or the server restarted and lost it) or the seat is.
      // Stop showing the old state as if the game were still on.
      newestSeq = -1;
      setView(null);
      setError({ status: reply.status, message: reply.error });
    };

    const onConnect = () => {
      setConnected(true);
      void join();
    };
    const onDisconnect = () => setConnected(false);
    const onNotice = (notice: Notice) => toast(notice.text, notice.tone);

    socket.on('table:state', accept);
    socket.on('table:notice', onNotice);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    if (socket.connected) void join();

    return () => {
      active = false;
      socket.off('table:state', accept);
      socket.off('table:notice', onNotice);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
    };
  }, [code]);

  return { view, error, connected };
}
