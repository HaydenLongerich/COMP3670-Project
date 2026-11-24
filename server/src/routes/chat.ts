import { Router } from 'express';
import {
  createRoom,
  getRecentMessages,
  getSessionUser,
  isRoomMember,
  listRoomsForUser,
  userExists,
} from '../db';

const chatRouter = Router();

chatRouter.get('/:roomId/messages', (req, res) => {
  const sessionID = req.cookies.sessionID;
  const user = typeof sessionID === 'string' ? getSessionUser(sessionID) : undefined;

  if (!user) {
    res.status(401).json({ message: 'Not logged in' });
    return;
  }

  const { roomId } = req.params;

  if (!isRoomMember(roomId, user.id)) {
    res.status(403).json({ message: 'You are not a member of this room' });
    return;
  }

  res.json(getRecentMessages(roomId));
});

chatRouter.post('/', (req, res) => {

    const sessionID = req.cookies.sessionID;
    const user = typeof sessionID === 'string' ? getSessionUser(sessionID) : undefined;

    if (!user) {
      res.status(401).json({ message: 'Not logged in' });
      return;
    }

    const { name, memberIds = [] } = req.body ?? {};

    if (!Array.isArray(memberIds) || 
      !memberIds.every((id: unknown) => typeof id === 'string' &&/^[1-9]\d*$/.test(id) 
      && Number.isSafeInteger(Number(id)),)) {
        res.status(400).json({ message: 'memberIds must be an array of valid user ID strings' });
        return;
    }
    const trimmedName = typeof name === 'string' ? name.trim() : '';

    if (trimmedName === '') {
      res.status(400).json({ message: 'Room name is required' });
      return;
    } 

    if (!memberIds.every(userExists)) {
      res.status(400).json({ message: 'One or more members do not exist' });
      return;
    }

    const roomId = createRoom({
      type: 'group',
      name: trimmedName,
      createdBy: user.id,
      memberIds,
    });

    res.status(201).json({ id: roomId });


});

chatRouter.get('/', (req, res) => {

    const sessionID = req.cookies.sessionID;
    const user = typeof sessionID === 'string' ? getSessionUser(sessionID) : undefined;

    if (!user) {
      res.status(401).json({ message: 'Not logged in' });
      return;
    }

    const rooms = listRoomsForUser(user.id);

    res.json(rooms);
  });

export default chatRouter;
