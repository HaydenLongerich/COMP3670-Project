import { useSyncExternalStore } from 'react';
import type { GameMove, Proposal, TableReply, UserId } from '@group22/shared';
import { socket } from '../socket';
import { slowReplyAfterMs } from './rtt';
import { toast } from './toasts';

// Every table and friends request goes through call(): send it, wait for the reply (status
// code + data or error), and keep a short log of recent requests for the connection panel,
// a bit like the packet list in Wireshark.

export interface LoggedRequest {
  id: number;
  event: string;
  status: number;
  ms: number;
  error: string | null;
}

let log: LoggedRequest[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

export async function call<T>(
  event: string,
  send: () => Promise<TableReply<T>>,
): Promise<TableReply<T>> {
  const started = performance.now();
  // No reply within TCP's TimeoutInterval (Lect4 slide 34)? Say so, but keep waiting:
  // Socket.IO runs over TCP, so the request isn't lost, just slow.
  const slow = setTimeout(
    () => toast(`Still waiting for the server to answer ${event}...`, 'bad'),
    slowReplyAfterMs(),
  );
  try {
    const reply = await send();
    const entry: LoggedRequest = {
      id: nextId++,
      event,
      status: reply.status,
      ms: Math.round(performance.now() - started),
      error: reply.ok ? null : reply.error,
    };
    log = [entry, ...log].slice(0, 8);
    listeners.forEach((listener) => listener());
    return reply;
  } finally {
    clearTimeout(slow);
  }
}

export const api = {
  watchLobby: () => call('lobby:watch', () => socket.emitWithAck('lobby:watch')),
  host: () => call('table:host', () => socket.emitWithAck('table:host')),
  join: (code: string) => call('table:join', () => socket.emitWithAck('table:join', code)),
  leave: () => call('table:leave', () => socket.emitWithAck('table:leave')),
  propose: (proposal: Proposal) =>
    call('table:propose', () => socket.emitWithAck('table:propose', proposal)),
  respond: (accept: boolean) =>
    call('table:respond', () => socket.emitWithAck('table:respond', accept)),
  cancel: () => call('table:cancel', () => socket.emitWithAck('table:cancel')),
  move: (move: GameMove) => call('table:move', () => socket.emitWithAck('table:move', move)),
  forfeit: () => call('table:forfeit', () => socket.emitWithAck('table:forfeit')),
  privacy: (friendsOnly: boolean) =>
    call('table:privacy', () => socket.emitWithAck('table:privacy', friendsOnly)),
  mine: () => call('table:mine', () => socket.emitWithAck('table:mine')),
  invite: (userId: UserId) =>
    call('table:invite', () => socket.emitWithAck('table:invite', userId)),
  inviteChat: (roomId: string) =>
    call('table:inviteChat', () => socket.emitWithAck('table:inviteChat', roomId)),
};

/** Show a refused request as a toast, e.g. "403 · Not your turn." */
export function toastError(reply: TableReply<unknown>) {
  if (!reply.ok) toast(`${reply.status} · ${reply.error}`, 'bad');
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useRequestLog(): LoggedRequest[] {
  return useSyncExternalStore(subscribe, () => log);
}
