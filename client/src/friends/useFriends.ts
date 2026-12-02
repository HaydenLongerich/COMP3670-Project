import { useEffect, useState } from 'react';
import type { FriendsView, Notice, UserId } from '@group22/shared';
import { socket } from '../socket';
import { call } from '../play/api';
import { toast } from '../play/toasts';

/** The friends requests. Each reply has a status code, like the table requests. */
export const friendsApi = {
  list: () => call('friends:list', () => socket.emitWithAck('friends:list')),
  request: (username: string) =>
    call('friends:request', () => socket.emitWithAck('friends:request', username)),
  respond: (userId: UserId, accept: boolean) =>
    call('friends:respond', () => socket.emitWithAck('friends:respond', { userId, accept })),
  cancel: (userId: UserId) =>
    call('friends:cancel', () => socket.emitWithAck('friends:cancel', userId)),
  remove: (userId: UserId) =>
    call('friends:remove', () => socket.emitWithAck('friends:remove', userId)),
};

/**
 * Your friends and requests, kept up to date. The server pushes a fresh list (friends:update)
 * whenever anything in it changes, so this just shows the latest one. Pushes and replies come
 * over the same TCP connection, in order, so an older list never replaces a newer one.
 */
export function useFriends() {
  const [view, setView] = useState<FriendsView | null>(null);

  useEffect(() => {
    let active = true;
    // Load on open, and again after a reconnect (anything may have changed meanwhile).
    const load = async () => {
      const reply = await friendsApi.list();
      if (active && reply.ok) setView(reply.data);
    };
    const onUpdate = (next: FriendsView) => setView(next);
    const onNotice = (notice: Notice) => toast(notice.text, notice.tone);

    socket.on('friends:update', onUpdate);
    socket.on('friends:notice', onNotice);
    socket.on('connect', load);
    if (socket.connected) void load();
    return () => {
      active = false;
      socket.off('friends:update', onUpdate);
      socket.off('friends:notice', onNotice);
      socket.off('connect', load);
    };
  }, []);

  return { view, setView };
}
