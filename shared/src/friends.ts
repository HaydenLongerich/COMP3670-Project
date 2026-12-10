import type { PublicUser } from './models';
import type { TableGame } from './tables';

export const USERNAME_MAX = 30;

export interface FriendPresence {
  online: boolean;
  table: { code: string; game: TableGame | null; open: boolean } | null;
}

export interface Friend extends FriendPresence {
  user: PublicUser;
  since: string;
}

export interface FriendRequest {
  user: PublicUser;
  sentAt: string;
}

export interface FriendsView {
  friends: Friend[];
  incoming: FriendRequest[];
  outgoing: FriendRequest[];
}
