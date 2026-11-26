// Chat helpers, ready for the 'chat:send' and 'room:join' socket handlers.
// They return the same shapes as shared/src/models.ts.
import type { ChatMessage, RoomId, UserId } from '@group22/shared';
import { db, fromId, toId, transaction } from './connection';

export interface RoomSummary {
  id: RoomId;
  type: 'dm' | 'group';
  name: string | null;
  latestMessage: ChatMessage | null;
}

/**
 * Create a DM or group and add its members. The creator becomes the owner.
 * Throws 'room is full' if there are more than 10 members (2 for a DM).
 */
export function createRoom(opts: {
  type: 'dm' | 'group';
  name?: string;
  createdBy: UserId;
  memberIds: UserId[];
}): RoomId {
  return transaction(() => {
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
  });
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
export function listRoomsForUser(userId: UserId): RoomSummary[] {
  const rows = db
    .prepare(
      `SELECT r.room_id, r.type, r.name
       FROM room_members m JOIN chat_rooms r ON r.room_id = m.room_id
       WHERE m.user_id = ?
       ORDER BY r.type, r.name`,
    )
    .all(Number(userId)) as { room_id: number; type: 'dm' | 'group'; name: string | null}[];

  return rows.map((r) => ({ id: toId(r.room_id), type: r.type, name: r.name, latestMessage: getRecentMessages(toId(r.room_id), 1)[0] ?? null }));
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
