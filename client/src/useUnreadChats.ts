import { useSyncExternalStore } from 'react';
import type { ChatRoomSummary } from '@group22/shared';
import { socket } from './socket';

let unreadChats = 0;
const listeners = new Set<() => void>();
let pending: AbortController | undefined;

//unread count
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
    return;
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

export function useUnreadChats() {
  return useSyncExternalStore(subscribe, () => unreadChats);
}
