import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { config } from './config';
import { createSocketServer, disconnectSession, userRoom } from './socket';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import createChatRouter from './routes/chat';
import profileRouter from './routes/profile';
import {
  createSession,
  createUser,
  deleteExpiredSessions,
  deleteSession,
  findUserForLogin,
  getSessionUser,
  recordLogin,
} from './db';

const app = express();
if (config.trustProxy) app.set('trust proxy', 'loopback');
app.use(express.json());
app.use(cookieParser());

// One HTTP server for both the REST API (Express) and the live connection (Socket.IO).
const httpServer = createServer(app);
const io = createSocketServer(httpServer);

// Accounts and sessions are stored in SQLite (server/src/db), so they survive restarts.
// Clear out expired sessions once an hour.
setInterval(deleteExpiredSessions, 60 * 60 * 1000).unref();

function hashPassword(password: string): Promise<string> {
  return argon2.hash(password);
}

function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  return argon2.verify(storedHash, password);
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

app.get('/api/me', (req, res) => {
  const sessionID = req.cookies.sessionID;
  const user = typeof sessionID === 'string' ? getSessionUser(sessionID) : undefined;

  if (!user) {
    res.status(401).json({ message: 'Not logged in' });
    return;
  }

  res.json({ id: user.id, username: user.username });
});

app.post('/api/logout', (req, res) => {
  const sessionID = req.cookies.sessionID;

  if (typeof sessionID === 'string') {
    deleteSession(sessionID);
    // Also close this session's live socket connections (chat, games).
    disconnectSession(io, sessionID);
  }

  res.clearCookie('sessionID', {
    httpOnly: true,
    sameSite: 'lax',
    // Secure cookies are only sent over HTTPS. Delta serves plain HTTP, so match the request.
    secure: req.secure,
  });

  res.status(204).end();
});

app.post('/api/register', async (req, res) => {
  const { username, password } = req.body ?? {};
  if (
    typeof username !== 'string' ||
    !username.trim() ||
    typeof password !== 'string' ||
    !password
  ) {
    res.status(400).json({ message: 'Enter a username and password' });
    return;
  }

  const trimmedUsername = username.trim();

  if (trimmedUsername.length > 30) {
    res.status(400).json({ message: 'Username can be at most 30 characters' });
    return;
  }

  // Quick check before spending time hashing. Usernames are case-insensitive.
  if (findUserForLogin(trimmedUsername)) {
    res.status(409).json({ message: 'Username taken' });
    return;
  }

  const passwordHash = await hashPassword(password);

  // The database's UNIQUE constraint catches anyone who registered the name while we hashed.
  if (!createUser(trimmedUsername, passwordHash)) {
    res.status(409).json({ message: 'Username taken' });
    return;
  }

  res.json({ message: 'Registration request received' });
});

app.post('/api/login', async (req, res) => {
  const { username, password } = req.body ?? {};

  if (
    typeof username !== 'string' ||
    !username.trim() ||
    typeof password !== 'string' ||
    !password
  ) {
    res.status(400).json({ message: 'Enter a username and password' });
    return;
  }

  const trimmedUsername = username.trim();

  const account = findUserForLogin(trimmedUsername);

  if (account === undefined || !(await verifyPassword(password, account.passwordHash))) {
    res.status(401).json({ message: 'Invalid username or password' });
    return;
  }

  const expiresAt = Date.now() + 60 * 60 * 1000;
  const sessionID = createSession(account.id, expiresAt);
  recordLogin(account.id);

  res.cookie('sessionID', sessionID, {
    httpOnly: true,
    sameSite: 'lax',
    // Secure cookies are only sent over HTTPS. Delta serves plain HTTP, so match the request.
    secure: req.secure,
    expires: new Date(expiresAt),
  });

  res.json({ message: 'Login successful' });
});

app.use(
  '/api/rooms',
  createChatRouter((memberIds) => io.to(memberIds.map(userRoom)).emit('chat:rooms-changed')),
);
app.use('/api/profile', profileRouter);

// In production the server also serves the built React app (one origin, no CORS).
if (config.isProd) {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const clientDist = path.resolve(here, '../../client/dist');
  app.use(express.static(clientDist));
  app.get(/^(?!\/api|\/socket\.io).*/, (_req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

httpServer.listen(config.port, config.host, () => {
  console.log(`[server] listening on http://${config.host ?? 'localhost'}:${config.port}`);
});
