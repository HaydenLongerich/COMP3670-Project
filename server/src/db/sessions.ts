import { randomUUID } from 'node:crypto';
import type { PublicUser } from '@group22/shared';
import { db, toId } from './connection';

/** Store a new login session and return its id (the value of the sessionID cookie). */
export function createSession(userId: string, expiresAt: number): string {
  const sessionId = randomUUID();
  db.prepare('INSERT INTO sessions (session_id, user_id, expires_at) VALUES (?, ?, ?)').run(
    sessionId,
    Number(userId),
    expiresAt,
  );
  return sessionId;
}

/** The user a session belongs to, or undefined if it doesn't exist or has expired. */
export function getSessionUser(sessionId: string): PublicUser | undefined {
  const row = db
    .prepare(
      `SELECT u.user_id, u.username, s.expires_at
       FROM sessions s JOIN users u ON u.user_id = s.user_id
       WHERE s.session_id = ?`,
    )
    .get(sessionId) as { user_id: number; username: string; expires_at: number } | undefined;

  if (!row) return undefined;

  if (Date.now() >= row.expires_at) {
    deleteSession(sessionId);
    return undefined;
  }

  return { id: toId(row.user_id), username: row.username };
}

export function deleteSession(sessionId: string): void {
  db.prepare('DELETE FROM sessions WHERE session_id = ?').run(sessionId);
}

/** Remove every expired session. Returns how many were removed. */
export function deleteExpiredSessions(): number {
  const { changes } = db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());
  return Number(changes);
}
