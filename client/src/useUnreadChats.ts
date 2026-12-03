import { useSyncExternalStore } from 'react';
import type { ChatRoomSummary } from '@group22/shared';
import { socket } from './socket';

// How many chats have messages you haven't read, for the dot on Chat in the top bar. Reloaded
// whenever a message arrives or the server says your chats changed (a chat was read, made, left).
let unreadChats = 0;
const listeners = new Set<() => void>();
let pending: AbortController | undefined;

async function load() {
  pending?.abort();
  const request = new AbortController();
  pending = request;
  try {
    const response = await fetch('/api/rooms', { signal: request.signal });
    const rooms: ChatRoomSummary[] = response.ok ? await response.json() : [];
    if (request.signal.aborted) return;
    const count = rooms.filter((room) => room.unread > 0).length;
    if (count === unreadChats) return;
    unreadChats = count;
    listeners.forEach((listener) => listener());
  } catch {
    // Offline: keep the last count. (Logged out answers 401, so the count drops to 0.)
  }
}

socket.on('connect', () => void load());
socket.on('chat:message', () => void load());
socket.on('chat:rooms-changed', () => void load());

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) void load();
  return () => listeners.delete(listener);
}

/** Number of chats with unread messages. */
export function useUnreadChats() {
  return useSyncExternalStore(subscribe, () => unreadChats);
}
