import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@group22/shared';

export type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

// Same origin in dev (via Vite proxy) and prod (served by Node), so no URL needed.
// autoConnect is off: the server only accepts logged-in sockets, so login.tsx calls
// socket.connect() once we know who the user is, and socket.disconnect() on logout.
export const socket: AppSocket = io({ autoConnect: false });
