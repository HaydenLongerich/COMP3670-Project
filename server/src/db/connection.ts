// Opens the SQLite database and creates the tables on first run.
// Uses Node's built-in node:sqlite module (Node 22.13+), so there is nothing extra to install.
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from '../config';
import { schema, SCHEMA_VERSION } from './schema';

function open(file: string): DatabaseSync {
  if (file !== ':memory:') {
    mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  }

  const conn = new DatabaseSync(file);
  // SQLite turns foreign keys off by default; they have to be enabled on every connection.
  conn.exec('PRAGMA foreign_keys = ON;');
  conn.exec('PRAGMA journal_mode = WAL;');
  conn.exec('PRAGMA busy_timeout = 5000;');
  return conn;
}

function migrate(conn: DatabaseSync): void {
  const { user_version: current } = conn.prepare('PRAGMA user_version').get() as {
    user_version: number;
  };

  if (current > SCHEMA_VERSION) {
    throw new Error(
      `Database is at schema version ${current} but this code only knows ${SCHEMA_VERSION}. ` +
        'Pull the latest code, or delete the database file to start fresh.',
    );
  }

  if (current === 0) {
    conn.exec('BEGIN');
    try {
      conn.exec(schema);
      conn.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
      conn.exec('COMMIT');
    } catch (err) {
      conn.exec('ROLLBACK');
      throw err;
    }
    console.log(`[db] created schema v${SCHEMA_VERSION} in ${config.dbPath}`);
  }

  // Future changes go here, one step per version:
  // if (current < 2) { conn.exec('ALTER TABLE ...'); conn.exec('PRAGMA user_version = 2'); }
}

export const db = open(config.dbPath);
migrate(db);

/** Run several statements as one all-or-nothing unit. */
export function transaction<T>(work: () => T): T {
  db.exec('BEGIN');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

/** Database ids are integers; the shared types send them as strings. */
export const toId = (n: number | bigint): string => String(n);

/** Parse an id string from the client. Returns undefined if it isn't a valid id. */
export function fromId(id: string): number | undefined {
  const n = Number(id);
  return Number.isSafeInteger(n) && n > 0 ? n : undefined;
}

/** True when an error is SQLite rejecting a duplicate value (UNIQUE or PRIMARY KEY). */
export function isUniqueViolation(err: unknown): boolean {
  return err instanceof Error && /UNIQUE constraint failed|PRIMARY KEY/.test(err.message);
}
