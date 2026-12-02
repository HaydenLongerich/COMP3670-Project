// Socket.IO glue for friends (see service.ts for the rules). Each request gets one reply with
// an HTTP-style status code, like the table events.
import type { AppSocket, IO } from '../socket';
import { reply } from '../replies';
import { FriendsService, type Presence } from './service';

/** The one FriendsService for this server. Updates go to every tab a player has open. */
export function createFriendsService(
  io: IO,
  roomOfUser: (userId: string) => string,
  where: Presence,
): FriendsService {
  return new FriendsService(where, {
    update: (userId, view) => io.to(roomOfUser(userId)).emit('friends:update', view),
    notice: (userId, notice) => io.to(roomOfUser(userId)).emit('friends:notice', notice),
  });
}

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
