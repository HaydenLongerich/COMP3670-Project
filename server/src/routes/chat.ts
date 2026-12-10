import { Router, type Response } from 'express';
import type { ChatGroupUpdate, UserId } from '@group22/shared';
import {
  createRoom,
  getRecentMessages,
  getSessionUser,
  isRoomMember,
  listRoomsForUser,
  openDirectRoom,
  userExists,
} from '../db';
import { areFriends } from '../friends/store';
import { changeChatGroup, getChatGroup, GroupChatError } from '../db/chatGroups';

function validUserId(id: unknown): id is UserId {
  return typeof id === 'string' && /^[1-9]\d*$/.test(id) && Number.isSafeInteger(Number(id));
}

function parseGroupUpdate(body: Record<string, unknown> | undefined): ChatGroupUpdate | undefined {
  const { action, name, userId, role } = body ?? {};
  if (action === 'rename' && typeof name === 'string' && name.trim()) {
    return { action, name: name.trim() };
  }
  if (!validUserId(userId)) return;
  if (action === 'add' || action === 'remove') return { action, userId };
  if (action === 'role' && (role === 'admin' || role === 'member')) return { action, userId, role };
}

function handleGroupError(error: unknown, res: Response) {
  if (!(error instanceof GroupChatError)) throw error;
  res.status(error.status).json({ message: error.message });
}

//chat routes
export default function createChatRouter(onRoomsChanged: (members: UserId[]) => void) {
  const router = Router();

  router.use((req, res, next) => {
    const sessionId = req.cookies.sessionID;
    const user = typeof sessionId === 'string' ? getSessionUser(sessionId) : undefined;
    if (!user) {
      res.status(401).json({ message: 'Not logged in' });
      return;
    }
    res.locals.userId = user.id;
    next();
  });

  router.get('/', (_req, res) => {
    res.json(listRoomsForUser(res.locals.userId));
  });

  router.get('/:roomId/group', (req, res) => {
    try {
      res.json(getChatGroup(req.params.roomId, res.locals.userId));
    } catch (error) {
      handleGroupError(error, res);
    }
  });

  function mutateGroup(
    roomId: string,
    res: Response,
    update: ChatGroupUpdate | { action: 'delete' },
  ) {
    try {
      const affected = changeChatGroup(roomId, res.locals.userId, update);
      res.status(204).end();
      onRoomsChanged(affected);
    } catch (error) {
      handleGroupError(error, res);
    }
  }

  router.patch('/:roomId/group', (req, res) => {
    const update = parseGroupUpdate(req.body);
    if (!update) {
      res.status(400).json({ message: 'Enter a group name or choose a valid member action.' });
      return;
    }
    mutateGroup(req.params.roomId, res, update);
  });

  router.delete('/:roomId/group', (req, res) => {
    mutateGroup(req.params.roomId, res, { action: 'delete' });
  });

  router.get('/:roomId/messages', (req, res) => {
    const { roomId } = req.params;
    if (!isRoomMember(roomId, res.locals.userId)) {
      res.status(403).json({ message: 'You are not a member of this room' });
      return;
    }
    res.json(getRecentMessages(roomId));
  });

  router.post('/dm', (req, res) => {
    const userId: UserId = res.locals.userId;
    const { peerId } = req.body ?? {};

    if (!validUserId(peerId) || peerId === userId) {
      res.status(400).json({ message: 'Choose a friend to message' });
      return;
    }
    if (!areFriends(userId, peerId)) {
      res.status(403).json({ message: 'You can start a direct message with an accepted friend' });
      return;
    }

    const id = openDirectRoom(userId, peerId);
    res.json({ id });
    onRoomsChanged([userId, peerId]);
  });

  router.post('/', (req, res) => {
    const userId: UserId = res.locals.userId;
    const { name, memberIds = [] } = req.body ?? {};
    const trimmedName = typeof name === 'string' ? name.trim() : '';

    if (!Array.isArray(memberIds) || !memberIds.every(validUserId)) {
      res.status(400).json({ message: 'memberIds must be an array of valid user ID strings' });
      return;
    }
    if (!trimmedName) {
      res.status(400).json({ message: 'Room name is required' });
      return;
    }
    const members = [...new Set(memberIds)].filter((id) => id !== userId);
    if (members.length > 9) {
      res.status(400).json({ message: 'A group can have up to 10 members, including you' });
      return;
    }
    if (!members.every(userExists)) {
      res.status(400).json({ message: 'One or more members do not exist' });
      return;
    }

    const id = createRoom({
      type: 'group',
      name: trimmedName,
      createdBy: userId,
      memberIds: members,
    });
    res.status(201).json({ id });
    onRoomsChanged([userId, ...members]);
  });

  return router;
}
