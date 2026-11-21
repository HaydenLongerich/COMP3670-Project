import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { config } from './config';
import { createSocketServer } from './socket';
import * as argon2 from 'argon2';
import { randomUUID } from 'node:crypto';
import cookieParser from 'cookie-parser';

const app = express();
app.use(express.json());
app.use(cookieParser());

const accounts = new Map<string, string>();

function hashPassword(password: string): Promise<string> {
  return argon2.hash(password);
}

function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  return argon2.verify(storedHash, password);
}

const sessions = new Map<string, { username: string; expiresAt: number }>();

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

app.get('/api/me', (req, res) => {
  const sessionID = req.cookies.sessionID;
  const session = typeof sessionID === 'string' ? sessions.get(sessionID) : undefined;

  if (!session || Date.now() >= session.expiresAt) {
    res.status(401).json({ message: 'Not logged in' });
    return;
  }

  res.json({ username: session.username });
});

app.post('/api/logout', (req, res) => {
  const sessionID = req.cookies.sessionID;

  if (typeof sessionID === 'string') {
    sessions.delete(sessionID);
  }

  res.clearCookie('sessionID', {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.isProd,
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

  if (accounts.has(trimmedUsername)) {
    res.status(409).json({ message: 'Username taken' });
    return;
  }

  const passwordHash = await hashPassword(password);

  if (accounts.has(trimmedUsername)) {
    res.status(409).json({ message: 'Username taken' });
    return;
  }

  accounts.set(trimmedUsername, passwordHash);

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

  const storedHash = accounts.get(trimmedUsername);

  if (storedHash === undefined || !(await verifyPassword(password, storedHash))) {
    res.status(401).json({ message: 'Invalid username or password' });
    return;
  }

  const sessionID = randomUUID();
  const expiresAt = Date.now() + 60 * 60 * 1000;

  sessions.set(sessionID, { username: trimmedUsername, expiresAt });

  res.cookie('sessionID', sessionID, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.isProd,
    expires: new Date(expiresAt),
  });

  res.json({ message: 'Login successful' });
});

// TODO: mount REST routers here, e.g. app.use('/api/auth', authRouter);

// In production the server also serves the built React app (one origin, no CORS).
if (config.isProd) {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const clientDist = path.resolve(here, '../../client/dist');
  app.use(express.static(clientDist));
  app.get(/^(?!\/api|\/socket\.io).*/, (_req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

const httpServer = createServer(app);
createSocketServer(httpServer);

httpServer.listen(config.port, () => {
  console.log(`[server] listening on http://localhost:${config.port}`);
});
