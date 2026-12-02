// Friends: send a request by username; once the other player accepts, you see each other's
// online status and table, and (step 12) only friends can join your table.
import type { PublicUser } from './models';
import type { TableGame } from './tables';

/** Usernames are 1 to 30 characters (the users table checks the same). */
export const USERNAME_MAX = 30;

/** Where a player is right now. Only their friends are told. */
export interface FriendPresence {
  /** Has the site open, so there's a live connection to the server. */
  online: boolean;
  /**
   * The table they sit at, the game being played there (null = picking a game), and whether
   * its other seat is free, so you could join them.
   */
  table: { code: string; game: TableGame | null; open: boolean } | null;
}

export interface Friend extends FriendPresence {
  user: PublicUser;
  /** When you became friends (ISO time). */
  since: string;
}

export interface FriendRequest {
  user: PublicUser;
  /** When it was sent (ISO time). */
  sentAt: string;
}

/** Everything the Friends page shows. Sent again whenever any of it changes. */
export interface FriendsView {
  /** Online friends first, then by name. */
  friends: Friend[];
  /** Requests other players sent you, newest first. */
  incoming: FriendRequest[];
  /** Requests you sent that haven't been answered yet, newest first. */
  outgoing: FriendRequest[];
}
