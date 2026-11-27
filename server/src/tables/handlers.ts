// Socket.IO glue for local multiplayer tables (see manager.ts for the rules).
//
// Same shape as the TCP server in Lect3 slides 35-38: the server listens on one port, every player
// gets their own connection socket (io.on('connection') in socket.ts), and each request
// read from that socket gets a reply. Here every reply carries an HTTP-style status code.
import type { TableAck, TableReply } from '@group22/shared';
import type { AppSocket, IO } from '../socket';
import { TableError, TableManager } from './manager';
import { connectionInfo } from './network';

/** Socket.IO room for everyone looking at the lobby's list of tables. */
export const LOBBY_ROOM = 'tables:lobby';

/**
 * The one TableManager for this server. Updates go to `user:<id>` rooms, so every tab a
 * player has open sees the same table.
 */
export function createTableManager(io: IO, roomOfUser: (userId: string) => string) {
  return new TableManager({
    state: (userId, view) => io.to(roomOfUser(userId)).emit('table:state', view),
    notice: (userId, notice) => io.to(roomOfUser(userId)).emit('table:notice', notice),
    lobby: (tables) => io.to(LOBBY_ROOM).emit('lobby:tables', tables),
  });
}

export function registerTableHandlers(socket: AppSocket, tables: TableManager): void {
  const { user } = socket.data;

  /** Run one request and send the reply: 200 + data, or the error's status code. */
  function handle<T>(event: string, ack: unknown, work: () => T): void {
    let reply: TableReply<T>;
    try {
      reply = { ok: true, status: 200, data: work() };
    } catch (err) {
      if (err instanceof TableError) {
        reply = { ok: false, status: err.status, error: err.message };
      } else {
        console.error(`[tables] ${event} failed:`, err);
        reply = { ok: false, status: 500, error: 'Something went wrong on the server.' };
      }
    }
    // A one-line log per request, like a web server's access log.
    const detail = reply.ok ? '' : ` ${reply.error}`;
    console.log(`[tables] ${user.username} ${event} -> ${reply.status}${detail}`);
    if (typeof ack === 'function') (ack as TableAck<T>)(reply);
  }

  tables.connected(user);
  socket.on('disconnect', () => tables.disconnected(user));

  socket.on('lobby:watch', (ack) => {
    void socket.join(LOBBY_ROOM);
    handle('lobby:watch', ack, () => tables.summaries());
  });
  socket.on('lobby:unwatch', () => {
    void socket.leave(LOBBY_ROOM);
  });

  socket.on('table:host', (ack) => handle('table:host', ack, () => tables.host(user)));
  socket.on('table:join', (code, ack) => handle('table:join', ack, () => tables.join(user, code)));
  socket.on('table:leave', (ack) => handle('table:leave', ack, () => tables.leave(user)));
  socket.on('table:propose', (proposal, ack) =>
    handle('table:propose', ack, () => tables.propose(user, proposal)),
  );
  socket.on('table:respond', (accept, ack) =>
    handle('table:respond', ack, () => tables.respond(user, accept)),
  );
  socket.on('table:cancel', (ack) => handle('table:cancel', ack, () => tables.cancel(user)));
  socket.on('table:move', (move, ack) => handle('table:move', ack, () => tables.move(user, move)));
  socket.on('table:forfeit', (ack) => handle('table:forfeit', ack, () => tables.forfeit(user)));

  socket.on('net:info', (ack) => {
    if (typeof ack === 'function') ack(connectionInfo(socket));
  });
}
