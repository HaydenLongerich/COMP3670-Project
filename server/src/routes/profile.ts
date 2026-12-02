import { Router } from 'express';
import type { ProfileStats } from '@group22/shared';
import { getSessionUser, profileOf } from '../db';

// GET /api/profile: the logged-in player's stats and recent games, read from the saved matches.
const profileRouter = Router();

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
