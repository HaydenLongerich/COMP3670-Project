// Friends: ask a player by username, they accept, and from then on you see each other's online
// status and table. Step 12 builds friends-only tables and invites on top of this.
//
// Networking ideas:
// - The server checks every request; the browser is never trusted (client-server, Lect2
//   slide 4; a modified client could send anything, security-I slide 6).
// - Every reply has an HTTP status code (Lect2 slide 23): 400 bad input, 403 not allowed,
//   404 no such player or request, 409 clashes with what's already there.
// - Changes are pushed to both players over their open WebSocket the moment they happen.
//   Plain HTTP can only answer a request the browser makes (Lect2 slides 16-22); the
//   persistent connection lets the server speak first.
import {
  USERNAME_MAX,
  type Friend,
  type FriendPresence,
  type FriendRequest,
  type FriendsView,
  type Notice,
  type PublicUser,
  type UserId,
} from '@group22/shared';
import { fromId } from '../db';
import { RequestError } from '../replies';
import { isRecord } from '../tables/engine';
import * as store from './store';

export class FriendsError extends RequestError {}

/** Where players are right now (the table manager knows). */
export interface Presence {
  presence(userId: UserId): FriendPresence;
}

/** How the service reaches players: every open tab of theirs. */
export interface FriendsOutbox {
  update(userId: UserId, view: FriendsView): void;
  notice(userId: UserId, notice: Notice): void;
}

/** A user id sent by the browser: a whole number as a string. */
function parseUserId(raw: unknown): UserId {
  if (typeof raw !== 'string' || fromId(raw) === undefined) {
    throw new FriendsError(400, 'That is not a player id.');
  }
  return raw;
}

export class FriendsService {
  constructor(
    private readonly where: Presence,
    private readonly out: FriendsOutbox,
    /** Two players became friends or stopped being friends (the lobby lists depend on it). */
    private readonly onChanged: (a: UserId, b: UserId) => void = () => {},
  ) {}

  list(user: PublicUser): FriendsView {
    return this.viewOf(user.id);
  }

  /** Ask a player to be friends. If they already asked you, this accepts their request. */
  request(user: PublicUser, rawName: unknown): FriendsView {
    if (typeof rawName !== 'string') throw new FriendsError(400, 'Type a username.');
    const name = rawName.trim();
    if (name.length === 0 || name.length > USERNAME_MAX) {
      throw new FriendsError(400, `Usernames are 1 to ${USERNAME_MAX} characters.`);
    }
    const other = store.findUserByName(name);
    if (!other) throw new FriendsError(404, `There's no player called ${name}.`);
    if (other.id === user.id) throw new FriendsError(400, "That's you!");

    const existing = store.getFriendship(user.id, other.id);
    if (existing?.status === 'accepted') {
      throw new FriendsError(409, `You're already friends with ${other.username}.`);
    }
    if (existing?.status === 'blocked') {
      throw new FriendsError(409, `You can't send ${other.username} a request.`);
    }
    if (existing && existing.requestedBy === user.id) {
      throw new FriendsError(409, `You already asked ${other.username}. Wait for an answer.`);
    }

    if (existing) {
      // They asked you first, so asking them back is a yes.
      store.acceptRequest(user.id, other.id);
      this.tell(other.id, `${user.username} accepted your friend request.`, 'good');
    } else {
      store.addRequest(user.id, other.id);
      this.tell(other.id, `${user.username} sent you a friend request.`, 'info');
    }
    this.changed(user.id, other.id);
    return this.viewOf(user.id);
  }

  /** Accept or decline a request someone sent you. */
  respond(user: PublicUser, raw: unknown): FriendsView {
    if (!isRecord(raw)) throw new FriendsError(400, 'Answer yes or no.');
    const otherId = parseUserId(raw.userId);
    if (typeof raw.accept !== 'boolean') throw new FriendsError(400, 'Answer yes or no.');

    const request = store.getFriendship(user.id, otherId);
    if (!request || request.status !== 'pending') {
      throw new FriendsError(404, 'That request is gone. They may have taken it back.');
    }
    if (request.requestedBy === user.id) {
      throw new FriendsError(403, 'Wait for them to answer your request.');
    }

    if (raw.accept) {
      store.acceptRequest(user.id, otherId);
      this.tell(otherId, `${user.username} accepted your friend request.`, 'good');
    } else {
      // Declining is quiet: the request just disappears from their list.
      store.deleteFriendship(user.id, otherId);
    }
    this.changed(user.id, otherId);
    return this.viewOf(user.id);
  }

  /** Take back a request you sent. */
  cancel(user: PublicUser, rawId: unknown): FriendsView {
    const otherId = parseUserId(rawId);
    const request = store.getFriendship(user.id, otherId);
    if (!request || request.status !== 'pending' || request.requestedBy !== user.id) {
      throw new FriendsError(404, 'There is no request of yours to take back.');
    }
    store.deleteFriendship(user.id, otherId);
    this.changed(user.id, otherId);
    return this.viewOf(user.id);
  }

  /** Stop being friends. */
  remove(user: PublicUser, rawId: unknown): FriendsView {
    const otherId = parseUserId(rawId);
    if (!store.areFriends(user.id, otherId)) {
      throw new FriendsError(404, "You're not friends with that player.");
    }
    store.deleteFriendship(user.id, otherId);
    this.changed(user.id, otherId);
    return this.viewOf(user.id);
  }

  /**
   * A player came online, went offline, sat down, left a table, or a game there started or
   * ended: their friends' lists show that, so send those friends a fresh list.
   */
  activityChanged(userId: UserId): void {
    for (const friendId of store.friendIdsOf(userId)) {
      if (this.where.presence(friendId).online) this.out.update(friendId, this.viewOf(friendId));
    }
  }

  // ---- internals -------------------------------------------------------------------------

  /** Both players' lists changed: send each of them the new one. */
  private changed(a: UserId, b: UserId) {
    this.out.update(a, this.viewOf(a));
    this.out.update(b, this.viewOf(b));
    this.onChanged(a, b);
  }

  private tell(userId: UserId, text: string, tone: Notice['tone']) {
    this.out.notice(userId, { text, tone });
  }

  private viewOf(userId: UserId): FriendsView {
    const friends: Friend[] = [];
    const incoming: FriendRequest[] = [];
    const outgoing: FriendRequest[] = [];
    for (const row of store.friendshipsOf(userId)) {
      if (row.status === 'accepted') {
        friends.push({ user: row.other, since: row.at, ...this.where.presence(row.other.id) });
      } else if (row.status === 'pending') {
        (row.requestedBy === userId ? outgoing : incoming).push({
          user: row.other,
          sentAt: row.at,
        });
      }
    }
    const byName = (a: PublicUser, b: PublicUser) =>
      a.username.localeCompare(b.username, undefined, { sensitivity: 'base' });
    friends.sort((a, b) => Number(b.online) - Number(a.online) || byName(a.user, b.user));
    const newestFirst = (a: FriendRequest, b: FriendRequest) => b.sentAt.localeCompare(a.sentAt);
    incoming.sort(newestFirst);
    outgoing.sort(newestFirst);
    return { friends, incoming, outgoing };
  }
}
