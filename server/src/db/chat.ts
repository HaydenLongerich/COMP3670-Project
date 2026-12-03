// Chat helpers, ready for the 'chat:send' and 'room:join' socket handlers.
// They return the same shapes as shared/src/models.ts.
import type { ChatMessage, ChatRoomSummary, RoomId, UserId } from '@group22/shared';
import { db, fromId, toId, transaction } from './connection';

interface NewRoom {
  type: 'dm' | 'group';
  name?: string;
  createdBy: UserId;
  memberIds: UserId[];
}

function insertRoom(opts: NewRoom): RoomId {
  const { lastInsertRowid } = db
    .prepare('INSERT INTO chat_rooms (name, type, created_by) VALUES (?, ?, ?)')
    .run(opts.name ?? null, opts.type, Number(opts.createdBy));
  const roomId = Number(lastInsertRowid);
  const add = db.prepare('INSERT INTO room_members (room_id, user_id, role) VALUES (?, ?, ?)');
  add.run(roomId, Number(opts.createdBy), 'owner');
  for (const id of new Set(opts.memberIds)) {
    if (id !== opts.createdBy) add.run(roomId, Number(id), 'member');
  }
  return toId(roomId);
}

/**
 * Create a DM or group and add its members. The creator becomes the owner.
 * Throws 'room is full' if there are more than 10 members (2 for a DM).
 */
export function createRoom(opts: NewRoom): RoomId {
  return transaction(() => insertRoom(opts));
}

export function openDirectRoom(userId: UserId, peerId: UserId): RoomId {
  return transaction(() => {
    const existing = db
      .prepare(
        `SELECT r.room_id
         FROM room_members mine
         JOIN room_members peer ON peer.room_id = mine.room_id AND peer.user_id = ?
         JOIN chat_rooms r ON r.room_id = mine.room_id AND r.type = 'dm'
         WHERE mine.user_id = ?
         ORDER BY r.room_id
         LIMIT 1`,
      )
      .get(Number(peerId), Number(userId)) as { room_id: number } | undefined;
    return existing
      ? toId(existing.room_id)
      : insertRoom({ type: 'dm', createdBy: userId, memberIds: [peerId] });
  });
}

export function listRoomMemberIds(roomId: RoomId): UserId[] {
  const rows = db
    .prepare('SELECT user_id FROM room_members WHERE room_id = ?')
    .all(Number(roomId)) as { user_id: number }[];
  return rows.map((row) => toId(row.user_id));
}

export function isRoomMember(roomId: RoomId, userId: UserId): boolean {
  const room = fromId(roomId);
  if (room === undefined) return false;
  return (
    db
      .prepare('SELECT 1 FROM room_members WHERE room_id = ? AND user_id = ?')
      .get(room, Number(userId)) !== undefined
  );
}

/** Rooms a user belongs to, for the chat sidebar. */
export function listRoomsForUser(userId: UserId): ChatRoomSummary[] {
  const rows = db
    .prepare(
      `SELECT r.room_id, r.type, r.name, u.user_id AS peer_id, u.username AS peer_name,
         (SELECT COUNT(*) FROM messages x
          WHERE x.room_id = r.room_id AND x.message_type = 'text' AND x.is_deleted = 0
            AND x.sender_id <> m.user_id
            AND x.message_id > COALESCE(
              (SELECT last_read_id FROM chat_reads cr
               WHERE cr.room_id = r.room_id AND cr.user_id = m.user_id), 0)) AS unread
       FROM room_members m JOIN chat_rooms r ON r.room_id = m.room_id
       LEFT JOIN room_members peer
         ON r.type = 'dm' AND peer.room_id = r.room_id AND peer.user_id <> m.user_id
       LEFT JOIN users u ON u.user_id = peer.user_id
       WHERE m.user_id = ?
       ORDER BY r.type, r.name`,
    )
    .all(Number(userId)) as {
    room_id: number;
    type: 'dm' | 'group';
    name: string | null;
    peer_id: number | null;
    peer_name: string | null;
    unread: number;
  }[];

  return rows.map((row) => {
    const id = toId(row.room_id);
    return {
      id,
      type: row.type,
      name: row.name,
      peer:
        row.peer_id !== null && row.peer_name !== null
          ? { id: toId(row.peer_id), username: row.peer_name }
          : null,
      latestMessage: getRecentMessages(id, 1)[0] ?? null,
      unread: Number(row.unread),
    };
  });
}

/** Mark everything in a room as read for this member (up to `messageId`, or the newest). */
export function markRead(roomId: RoomId, userId: UserId, messageId?: string): void {
  const room = fromId(roomId);
  if (room === undefined) return;
  db.prepare(
    `INSERT INTO chat_reads (room_id, user_id, last_read_id)
     SELECT ?, ?, COALESCE(?, (SELECT MAX(message_id) FROM messages WHERE room_id = ?), 0)
     WHERE EXISTS (SELECT 1 FROM room_members WHERE room_id = ? AND user_id = ?)
     ON CONFLICT (room_id, user_id)
       DO UPDATE SET last_read_id = MAX(last_read_id, excluded.last_read_id)`,
  ).run(room, Number(userId), messageId ? Number(messageId) : null, room, room, Number(userId));
}

/** Save a chat message and return it as a ChatMessage, ready to broadcast. */
export function saveMessage(roomId: RoomId, senderId: UserId, body: string): ChatMessage {
  const row = db
    .prepare(
      `INSERT INTO messages (room_id, sender_id, body) VALUES (?, ?, ?)
       RETURNING message_id, sent_at`,
    )
    .get(fromId(roomId) ?? null, Number(senderId), body) as { message_id: number; sent_at: string };

  const sender = db
    .prepare('SELECT username FROM users WHERE user_id = ?')
    .get(Number(senderId)) as {
    username: string;
  };

  // Your own message never shows up as unread for you.
  markRead(roomId, senderId, toId(row.message_id));

  return {
    id: toId(row.message_id),
    roomId,
    sender: { id: senderId, username: sender.username },
    body,
    sentAt: row.sent_at,
  };
}

/**
 * Recent messages in a room, oldest first. Pass `beforeId` to load the page before it
 * (for scrolling up). Deleted and system messages are left out, since ChatMessage
 * has no field for them yet.
 */
export function getRecentMessages(roomId: RoomId, limit = 50, beforeId?: string): ChatMessage[] {
  const rows = db
    .prepare(
      `SELECT m.message_id, m.body, m.sent_at, u.user_id, u.username
       FROM messages m JOIN users u ON u.user_id = m.sender_id
       WHERE m.room_id = ? AND m.message_type = 'text' AND m.is_deleted = 0
         AND (? IS NULL OR m.message_id < ?)
       ORDER BY m.message_id DESC
       LIMIT ?`,
    )
    .all(fromId(roomId) ?? null, beforeId ?? null, beforeId ? Number(beforeId) : null, limit) as {
    message_id: number;
    body: string;
    sent_at: string;
    user_id: number;
    username: string;
  }[];

  return rows.reverse().map((r) => ({
    id: toId(r.message_id),
    roomId,
    sender: { id: toId(r.user_id), username: r.username },
    body: r.body,
    sentAt: r.sent_at,
  }));
}
