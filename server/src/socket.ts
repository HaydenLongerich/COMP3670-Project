import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import type {
  ClientToServerEvents,
  InterServerEvents,
  ServerToClientEvents,
  SocketData,
} from '@group22/shared';
import { config } from './config';

export type IO = Server<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>;

export function createSocketServer(httpServer: HttpServer): IO {
  const io: IO = new Server(httpServer, {
    cors: config.isProd ? undefined : { origin: config.clientOrigin },
  });

  // TODO(auth): add io.use(...) middleware here to verify the login token
  // and set socket.data.user before the connection is accepted.

  io.on('connection', (socket) => {
    console.log(`[socket] connected ${socket.id} via ${socket.conn.transport.name}`);

    socket.conn.on('upgrade', (transport) => {
      console.log(`[socket] ${socket.id} upgraded to ${transport.name}`);
    });

    socket.on('system:ping', (_clientSentAt, ack) => {
      ack(Date.now());
    });

    // TODO: register chat / room / game handlers here, one file per feature,
    // e.g. registerChatHandlers(io, socket).

    socket.on('disconnect', (reason) => {
      console.log(`[socket] disconnected ${socket.id} (${reason})`);
    });
  });

  return io;
}
