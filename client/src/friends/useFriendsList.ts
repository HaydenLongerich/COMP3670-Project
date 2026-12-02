import { useEffect, useState } from 'react';
import type { FriendsView } from '@group22/shared';
import { socket } from '../socket';
import { friendsApi } from './useFriends';

/**
 * The friends list, live. The server pushes a fresh list (friends:update) whenever a friend
 * comes online, goes offline or sits down at a table. Unlike useFriends(), this doesn't show
 * the friend notices as toasts, so they don't appear twice on the Friends page.
 */
export function useFriendsList() {
  const [view, setView] = useState<FriendsView | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const reply = await friendsApi.list();
      if (active && reply.ok) setView(reply.data);
    };
    socket.on('friends:update', setView);
    socket.on('connect', load);
    if (socket.connected) void load();
    return () => {
      active = false;
      socket.off('friends:update', setView);
      socket.off('connect', load);
    };
  }, []);

  return view;
}
