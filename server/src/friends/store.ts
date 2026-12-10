import type { PublicUser, UserId } from '@group22/shared';
import { db, toId } from '../db';

export type FriendshipStatus = 'pending' | 'accepted' | 'blocked';

export interface Friendship {
  status: FriendshipStatus;
  requestedBy: UserId;
  at: string;
}

export interface FriendshipRow extends Friendship {
  other: PublicUser;
}

function pair(a: UserId, b: UserId): [number, number] {
  const x = Number(a);
  const y = Number(b);
  return x < y ? [x, y] : [y, x];
}

//Friend queries
export function findUserByName(username: string): PublicUser | undefined {
  const row = db.prepare('SELECT user_id, username FROM users WHERE username = ?').get(username) as
    { user_id: number; username: string } | undefined;
  return row && { id: toId(row.user_id), username: row.username };
}

export function getFriendship(a: UserId, b: UserId): Friendship | undefined {
  const row = db
    .prepare(
      `SELECT status, requested_by, created_at FROM friendships
       WHERE user_id_1 = ? AND user_id_2 = ?`,
    )
    .get(...pair(a, b)) as
    { status: FriendshipStatus; requested_by: number; created_at: string } | undefined;
  return row && { status: row.status, requestedBy: toId(row.requested_by), at: row.created_at };
}

export function addRequest(from: UserId, to: UserId): void {
  db.prepare('INSERT INTO friendships (user_id_1, user_id_2, requested_by) VALUES (?, ?, ?)').run(
    ...pair(from, to),
    Number(from),
  );
}

export function acceptRequest(a: UserId, b: UserId): void {
  db.prepare(
    `UPDATE friendships SET status = 'accepted', created_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
     WHERE user_id_1 = ? AND user_id_2 = ?`,
  ).run(...pair(a, b));
}

export function deleteFriendship(a: UserId, b: UserId): void {
  db.prepare('DELETE FROM friendships WHERE user_id_1 = ? AND user_id_2 = ?').run(...pair(a, b));
}

export function friendshipsOf(userId: UserId): FriendshipRow[] {
  const me = Number(userId);
  const rows = db
    .prepare(
      `SELECT u.user_id, u.username, f.status, f.requested_by, f.created_at
       FROM friendships f
       JOIN users u ON u.user_id = CASE WHEN f.user_id_1 = ? THEN f.user_id_2 ELSE f.user_id_1 END
       WHERE f.user_id_1 = ? OR f.user_id_2 = ?`,
    )
    .all(me, me, me) as {
    user_id: number;
    username: string;
    status: FriendshipStatus;
    requested_by: number;
    created_at: string;
  }[];
  return rows.map((row) => ({
    other: { id: toId(row.user_id), username: row.username },
    status: row.status,
    requestedBy: toId(row.requested_by),
    at: row.created_at,
  }));
}

export function friendIdsOf(userId: UserId): UserId[] {
  const rows = db
    .prepare('SELECT friend_id FROM v_friends WHERE user_id = ?')
    .all(Number(userId)) as { friend_id: number }[];
  return rows.map((row) => toId(row.friend_id));
}

export function areFriends(a: UserId, b: UserId): boolean {
  return getFriendship(a, b)?.status === 'accepted';
}
