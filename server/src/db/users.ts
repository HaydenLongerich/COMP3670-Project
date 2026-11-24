import type { PublicUser } from '@group22/shared';
import { db, isUniqueViolation, toId } from './connection';

/** Create an account. Returns undefined if the username is already taken (case-insensitive). */
export function createUser(username: string, passwordHash: string): PublicUser | undefined {
  try {
    const { lastInsertRowid } = db
      .prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)')
      .run(username, passwordHash);
    return { id: toId(lastInsertRowid), username };
  } catch (err) {
    if (isUniqueViolation(err)) return undefined;
    throw err;
  }
}

export function userExists(userId: string): boolean {
  const row = db
    .prepare('SELECT 1 FROM users WHERE user_id = ?')
    .get(Number(userId));

  return row !== undefined;
}

/** Look up an account for login, including its password hash. */
export function findUserForLogin(
  username: string,
): (PublicUser & { passwordHash: string }) | undefined {
  const row = db
    .prepare('SELECT user_id, username, password_hash FROM users WHERE username = ?')
    .get(username) as { user_id: number; username: string; password_hash: string } | undefined;

  return row && { id: toId(row.user_id), username: row.username, passwordHash: row.password_hash };
}

export function recordLogin(userId: string): void {
  db.prepare(
    `UPDATE users SET last_login = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE user_id = ?`,
  ).run(Number(userId));
}
