import type { AppSocket, IO } from '../socket';
import { saveGameResult } from '../db';
import { reply } from '../replies';
import { createTableManager } from '../tables/handlers';
import type { TableManager } from '../tables/manager';
import { FriendsService } from './service';
import { areFriends } from './store';

export function createTablesAndFriends(
  io: IO,
  roomOfUser: (userId: string) => string,
): { tables: TableManager; friends: FriendsService } {
  const tables = createTableManager(io, roomOfUser, {
    onActivity: (userId) => friends.activityChanged(userId),
    friends: { areFriends },
    onGameFinished: saveGameResult,
  });
  const friends = new FriendsService(
    tables,
    {
      update: (userId, view) => io.to(roomOfUser(userId)).emit('friends:update', view),
      notice: (userId, notice) => io.to(roomOfUser(userId)).emit('friends:notice', notice),
    },
    (a, b) => tables.refreshLobby([a, b]),
  );
  return { tables, friends };
}

//friend events
export function registerFriendsHandlers(socket: AppSocket, friends: FriendsService): void {
  const { user } = socket.data;
  const handle = <T>(event: string, ack: unknown, work: () => T) => reply(user, event, ack, work);

  socket.on('friends:list', (ack) => handle('friends:list', ack, () => friends.list(user)));
  socket.on('friends:request', (username, ack) =>
    handle('friends:request', ack, () => friends.request(user, username)),
  );
  socket.on('friends:respond', (answer, ack) =>
    handle('friends:respond', ack, () => friends.respond(user, answer)),
  );
  socket.on('friends:cancel', (userId, ack) =>
    handle('friends:cancel', ack, () => friends.cancel(user, userId)),
  );
  socket.on('friends:remove', (userId, ack) =>
    handle('friends:remove', ack, () => friends.remove(user, userId)),
  );
}
