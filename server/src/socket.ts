import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import {
  SOCKET_NOT_LOGGED_IN,
  type ClientToServerEvents,
  type InterServerEvents,
  type ServerToClientEvents,
  type SocketData,
} from '@group22/shared';
import { config } from './config';
import { getSessionUser, isRoomMember, listRoomMemberIds, markRead, saveMessage } from './db';
import { registerTableHandlers } from './tables/handlers';
import { createTablesAndFriends, registerFriendsHandlers } from './friends/handlers';

export type IO = Server<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>;
export type AppSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

/** Socket.IO room every socket of one login session joins (used to kick them on logout). */
const sessionRoom = (sessionId: string) => `session:${sessionId}`;
/** Socket.IO room every socket of one user joins (all their tabs/devices). Useful for invites. */
export const userRoom = (userId: string) => `user:${userId}`;

/** Read one cookie from a raw Cookie header ("a=1; sessionID=abc"). */
function readCookie(header: string | undefined, name: string): string | undefined {
  for (const part of header?.split(';') ?? []) {
    const eq = part.indexOf('=');
    if (eq !== -1 && part.slice(0, eq).trim() === name) {
      return decodeURIComponent(part.slice(eq + 1).trim());
    }
  }
  return undefined;
}

export function createSocketServer(httpServer: HttpServer): IO {
  const io: IO = new Server(httpServer, {
    cors: config.isProd ? undefined : { origin: config.clientOrigin, credentials: true },
  });

  // Local multiplayer tables (src/tables): one referee for the whole server.
  const { tables, friends } = createTablesAndFriends(io, userRoom);

  // Login check. The WebSocket handshake is an HTTP request, so the browser sends the same
  // sessionID cookie as for /api calls. Unknown or expired session = connection refused.
  io.use((socket, next) => {
    const sessionId = readCookie(socket.handshake.headers.cookie, 'sessionID');
    const user = sessionId ? getSessionUser(sessionId) : undefined;

    if (!sessionId || !user) {
      next(new Error(SOCKET_NOT_LOGGED_IN));
      return;
    }

    socket.data.user = user;
    socket.data.sessionId = sessionId;
    next();
  });

  io.on('connection', (socket) => {
    const { user, sessionId } = socket.data;
    console.log(
      `[socket] ${user.username} connected (${socket.id}) via ${socket.conn.transport.name}`,
    );

    void socket.join([sessionRoom(sessionId), userRoom(user.id)]);

    socket.conn.on('upgrade', (transport) => {
      console.log(`[socket] ${socket.id} upgraded to ${transport.name}`);
    });

    // Re-check the session before every event, so a session that expires (or is
    // logged out from another tab) stops working immediately, not just on reconnect.
    socket.use((_event, next) => {
      if (getSessionUser(sessionId)) {
        next();
      } else {
        socket.emit('system:error', 'Your login has expired. Please log in again.');
        socket.disconnect(true);
      }
    });

    socket.on('system:ping', (_clientSentAt, ack) => {
      ack(Date.now());
    });

    registerTableHandlers(socket, tables);
    registerFriendsHandlers(socket, friends);

    socket.on('room:leave', (roomId) => {
      if (typeof roomId !== 'string') return;
      void socket.leave(`chat:${roomId}`);
    });

    socket.on('room:join', async (roomId, ack) => {
      if (typeof ack !== 'function') return;

      if (typeof roomId !== 'string' || !isRoomMember(roomId, user.id)) {
        ack({ ok: false, error: 'You are not a member of this room' });
        return;
      }

      await socket.join(`chat:${roomId}`);
      ack({ ok: true, data: undefined });
    });

    socket.on('disconnect', (reason) => {
      console.log(`[socket] ${user.username} disconnected (${socket.id}, ${reason})`);
    });

    socket.on('chat:read', (rawRoomId) => {
      if (typeof rawRoomId !== 'string') return;
      const roomId = Number(rawRoomId).toString();
      if (!isRoomMember(roomId, user.id)) return;
      markRead(roomId, user.id);
      // Every tab of yours reloads its chat list, so the dots clear everywhere.
      io.to(userRoom(user.id)).emit('chat:rooms-changed');
    });

    socket.on('chat:send', (payload, ack) => {
      if (typeof ack !== 'function') return;

      if (!payload || typeof payload.roomId !== 'string' || typeof payload.body !== 'string') {
        ack({ ok: false, error: 'A room ID and message are required' });
        return;
      }

      const roomId = Number(payload.roomId).toString();
      const body = payload.body.trim();

      if (body === '') {
        ack({ ok: false, error: 'Message cannot be empty' });
        return;
      }

      if (!isRoomMember(roomId, user.id)) {
        ack({ ok: false, error: 'You are not a member of this room' });
        return;
      }

      const message = saveMessage(roomId, user.id, body);
      io.to(listRoomMemberIds(roomId).map(userRoom)).emit('chat:message', message);
      ack({ ok: true, data: message });
    });
  });

  return io;
}

/** Close every live socket that belongs to a login session (called on logout). */
export function disconnectSession(io: IO, sessionId: string): void {
  io.in(sessionRoom(sessionId)).disconnectSockets(true);
}
