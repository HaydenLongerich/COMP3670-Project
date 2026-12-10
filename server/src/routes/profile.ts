import { Router } from 'express';
import type { ProfileStats } from '@group22/shared';
import { getSessionUser, profileOf } from '../db';

const profileRouter = Router();

//profile route
profileRouter.get('/', (req, res) => {
  const sessionID = req.cookies.sessionID;
  const user = typeof sessionID === 'string' ? getSessionUser(sessionID) : undefined;

  if (!user) {
    res.status(401).json({ message: 'Not logged in' });
    return;
  }

  const stats: ProfileStats = profileOf(user.id);
  res.json(stats);
});

export default profileRouter;
