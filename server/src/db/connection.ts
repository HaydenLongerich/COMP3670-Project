// Opens the SQLite database and creates the tables on first run.
// Uses Node's built-in node:sqlite module (Node 22.13+), so there is nothing extra to install.
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from '../config';
import {
  CHAT_READS,
  GAMES_SEED,
  MATCH_VIEWS,
  MATCHES_INDEX,
  ROOM_MEMBER_RULES,
  chatRoomsTable,
  matchesTable,
  roomMembersTable,
  schema,
  SCHEMA_VERSION,
} from './schema';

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
    return;
  }

  // One step per version, for databases made by older code.
  if (current < 2) migrateToV2(conn);
  if (current < 3) migrateToV3(conn);
  if (current < 4) migrateToV4(conn);
  // Games added since (like SOS) need their row in older databases too. INSERT OR IGNORE,
  // so this is a no-op once they are there.
  conn.exec(GAMES_SEED);
}

/**
 * Version 2: add the other table games, and let a finished match be a draw.
 * SQLite can't change a CHECK constraint in place, so `matches` is rebuilt the standard way
 * (https://www.sqlite.org/lang_altertable.html#otheralter): copy it into a new table, drop the
 * old one and rename the copy. Foreign keys must be off during the swap (and that pragma only
 * works outside a transaction); foreign_key_check confirms nothing broke before committing.
 */
function migrateToV2(conn: DatabaseSync): void {
  conn.exec('PRAGMA foreign_keys = OFF;');
  conn.exec('BEGIN');
  try {
    conn.exec(`
      DROP VIEW v_win_record;
      DROP VIEW v_match_rules;
      DROP VIEW v_match_points;
      ${matchesTable('matches_v2')}
      INSERT INTO matches_v2 SELECT * FROM matches;
      DROP TABLE matches;
      ALTER TABLE matches_v2 RENAME TO matches;
      ${MATCHES_INDEX}
      ${MATCH_VIEWS}
      ${GAMES_SEED}
    `);
    const broken = conn.prepare('PRAGMA foreign_key_check').all();
    if (broken.length > 0) {
      throw new Error(
        `Migration to v2 broke ${broken.length} foreign key(s); nothing was changed.`,
      );
    }
    conn.exec('PRAGMA user_version = 2');
    conn.exec('COMMIT');
  } catch (err) {
    conn.exec('ROLLBACK');
    throw err;
  } finally {
    conn.exec('PRAGMA foreign_keys = ON;');
  }
  console.log(`[db] upgraded ${config.dbPath} to schema v2`);
}

/** Keep room IDs and history while adding the admin role and preventing ID reuse on deletion. */
function migrateToV3(conn: DatabaseSync): void {
  conn.exec('PRAGMA foreign_keys = OFF;');
  conn.exec('BEGIN');
  try {
    conn.exec(`
      ${chatRoomsTable('chat_rooms_v3')}
      INSERT INTO chat_rooms_v3 SELECT * FROM chat_rooms;
      ${roomMembersTable('room_members_v3')}
      INSERT INTO room_members_v3 SELECT * FROM room_members;
      DROP TABLE room_members;
      DROP TABLE chat_rooms;
      ALTER TABLE chat_rooms_v3 RENAME TO chat_rooms;
      ALTER TABLE room_members_v3 RENAME TO room_members;
      ${ROOM_MEMBER_RULES}
    `);
    if (conn.prepare('PRAGMA foreign_key_check').get()) {
      throw new Error('Group chat migration would break a foreign key.');
    }
    conn.exec('PRAGMA user_version = 3; COMMIT;');
  } catch (error) {
    conn.exec('ROLLBACK');
    throw error;
  } finally {
    conn.exec('PRAGMA foreign_keys = ON;');
  }
  console.log(`[db] upgraded ${config.dbPath} to schema v3`);
}

/** Version 4: add chat_reads. Everything sent before counts as read, so no flood of old dots. */
function migrateToV4(conn: DatabaseSync): void {
  conn.exec('BEGIN');
  try {
    conn.exec(`
      ${CHAT_READS}
      INSERT INTO chat_reads (room_id, user_id, last_read_id)
        SELECT rm.room_id, rm.user_id,
               (SELECT COALESCE(MAX(message_id), 0) FROM messages WHERE room_id = rm.room_id)
        FROM room_members rm;
      PRAGMA user_version = 4;
    `);
    conn.exec('COMMIT');
  } catch (error) {
    conn.exec('ROLLBACK');
    throw error;
  }
  console.log(`[db] upgraded ${config.dbPath} to schema v4`);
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
