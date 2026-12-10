import type { ChatGroupInfo, ChatGroupUpdate, GroupRole, RoomId, UserId } from '@group22/shared';
import { areFriends } from '../friends/store';
import { db, toId, transaction } from './connection';

export class GroupChatError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

//group info
export function getChatGroup(id: RoomId, viewerId: UserId): ChatGroupInfo {
  const group = db
    .prepare(
      `SELECT r.name, r.created_at
     FROM chat_rooms r JOIN room_members m ON m.room_id = r.room_id
     WHERE r.room_id = ? AND r.type = 'group' AND m.user_id = ?`,
    )
    .get(Number(id), Number(viewerId)) as { name: string; created_at: string } | undefined;

  if (!group) throw new GroupChatError(404, 'Group chat unavailable.');

  const members = db
    .prepare(
      `SELECT u.user_id, u.username, m.role
     FROM room_members m JOIN users u ON u.user_id = m.user_id
     WHERE m.room_id = ?
     ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, u.username`,
    )
    .all(Number(id)) as { user_id: number; username: string; role: GroupRole }[];

  return {
    name: group.name,
    createdAt: group.created_at,
    viewerId,
    members: members.map((m) => ({ id: toId(m.user_id), username: m.username, role: m.role })),
  };
}

//Group changes
export function changeChatGroup(
  id: RoomId,
  viewerId: UserId,
  update: ChatGroupUpdate | { action: 'delete' },
): UserId[] {
  return transaction(() => {
    const { members } = getChatGroup(id, viewerId);
    const role = members.find((member) => member.id === viewerId)?.role ?? 'member';
    const affected = members.map((member) => member.id);
    const target =
      'userId' in update ? members.find((member) => member.id === update.userId) : undefined;
    const roomId = Number(id);

    switch (update.action) {
      case 'delete':
        if (role !== 'owner') throw new GroupChatError(403, 'Only the owner can delete the group.');
        db.prepare('DELETE FROM chat_rooms WHERE room_id = ?').run(roomId);
        break;
      case 'rename':
        if (role === 'member')
          throw new GroupChatError(403, 'Only the owner and admins can rename the group.');
        db.prepare('UPDATE chat_rooms SET name = ? WHERE room_id = ?').run(update.name, roomId);
        break;
      case 'add':
        if (role === 'member')
          throw new GroupChatError(403, 'Only the owner and admins can add members.');
        if (target) break;
        if (members.length >= 10)
          throw new GroupChatError(409, 'This group already has 10 members.');
        if (!areFriends(viewerId, update.userId))
          throw new GroupChatError(403, 'Choose one of your accepted friends.');
        db.prepare('INSERT INTO room_members (room_id, user_id) VALUES (?, ?)').run(
          roomId,
          Number(update.userId),
        );
        affected.push(update.userId);
        break;
      case 'role':
        if (role !== 'owner')
          throw new GroupChatError(403, 'Only the owner can appoint or remove admins.');
        if (!target) throw new GroupChatError(404, 'That person is no longer a member.');
        if (target.role === 'owner')
          throw new GroupChatError(403, 'The owner role cannot be changed.');
        db.prepare('UPDATE room_members SET role = ? WHERE room_id = ? AND user_id = ?').run(
          update.role,
          roomId,
          Number(target.id),
        );
        break;
      case 'remove': {
        const leaving = update.userId === viewerId;
        if (
          target?.role === 'owner' ||
          (!leaving && role !== 'owner' && !(role === 'admin' && target?.role === 'member'))
        ) {
          throw new GroupChatError(403, 'You cannot remove this member.');
        }
        if (target)
          db.prepare('DELETE FROM room_members WHERE room_id = ? AND user_id = ?').run(
            roomId,
            Number(target.id),
          );
        break;
      }
    }

    return affected;
  });
}
