// Socket.IO glue for local multiplayer tables (see manager.ts for the rules).
//
// Same shape as the TCP server in Lect3 slides 35-38: the server listens on one port, every
// player gets their own connection socket (io.on('connection') in socket.ts), and each request
// read from that socket gets a reply. Here every reply carries an HTTP-style status code.
import type { AppSocket, IO } from '../socket';
import { reply } from '../replies';
import { TableError, TableManager, type TableOptions } from './manager';
import { connectionInfo } from './network';
import { isRoomMember, listRoomMemberIds } from '../db/chat';

/**
 * The one TableManager for this server. Everything goes to `user:<id>` rooms, so every tab a
 * player has open sees the same table, and each player gets only the lobby list they may see.
 */
export function createTableManager(
  io: IO,
  roomOfUser: (userId: string) => string,
  options: TableOptions = {},
) {
  const to = (userId: string) => io.to(roomOfUser(userId));
  return new TableManager(
    {
      state: (userId, view) => to(userId).emit('table:state', view),
      notice: (userId, notice) => to(userId).emit('table:notice', notice),
      lobby: (userId, tables) => to(userId).emit('lobby:tables', tables),
      invite: (userId, invite) => to(userId).emit('table:invited', invite),
    },
    options,
  );
}

export function registerTableHandlers(socket: AppSocket, tables: TableManager): void {
  const { user } = socket.data;

  const handle = <T>(event: string, ack: unknown, work: () => T) => reply(user, event, ack, work);

  // Whether this socket (tab) is looking at the lobby, so it can be counted out again.
  let watching = false;
  const unwatch = () => {
    if (!watching) return;
    watching = false;
    tables.unwatchLobby(user);
  };

  tables.connected(user);
  socket.on('disconnect', () => {
    unwatch();
    tables.disconnected(user);
  });

  socket.on('lobby:watch', (ack) =>
    handle('lobby:watch', ack, () => {
      if (watching) return tables.summaries(user.id);
      watching = true;
      return tables.watchLobby(user);
    }),
  );
  socket.on('lobby:unwatch', unwatch);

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
  socket.on('table:privacy', (friendsOnly, ack) =>
    handle('table:privacy', ack, () => tables.setFriendsOnly(user, friendsOnly)),
  );
  socket.on('table:mine', (ack) => handle('table:mine', ack, () => tables.presence(user.id).table));
  socket.on('table:invite', (userId, ack) =>
    handle('table:invite', ack, () => tables.invite(user, userId)),
  );

  socket.on('table:inviteChat', (rawRoomId, ack) =>
    handle('table:inviteChat', ack, () => {
      const roomId = typeof rawRoomId === 'string' ? Number(rawRoomId).toString() : '';
      if (!roomId || !isRoomMember(roomId, user.id)) {
        throw new TableError(403, 'You are not in that chat.');
      }
      return tables.inviteAll(user, listRoomMemberIds(roomId));
    }),
  );

  socket.on('net:info', (ack) => {
    if (typeof ack === 'function') ack(connectionInfo(socket));
  });
}
