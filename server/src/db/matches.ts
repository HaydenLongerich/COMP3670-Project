// Saving finished table games. Each game played at a table is one casual match: first to 1
// point, one round. Rows go into matches, match_players and match_rounds, so the views
// (v_match_points, v_win_record) work on real games.
import type { ResultReason, TableGame, UserId } from '@group22/shared';
import { db, transaction } from './connection';

export interface FinishedGame {
  game: TableGame;
  /** The two players who started the game (either may have left since). */
  playerIds: [UserId, UserId];
  /** null for a draw or an abandoned game. */
  winnerId: UserId | null;
  reason: ResultReason;
  /** Milliseconds since epoch, like Date.now(). */
  startedAt: number;
  endedAt: number;
}

/** How each way a game can end is stored. */
const STORED: Record<
  ResultReason,
  { status: 'finished' | 'abandoned'; decidedBy: 'normal' | 'forfeit' | 'draw' | null }
> = {
  win: { status: 'finished', decidedBy: 'normal' },
  draw: { status: 'finished', decidedBy: 'draw' },
  forfeit: { status: 'finished', decidedBy: 'forfeit' }, // gave up or left mid-game
  disconnect: { status: 'finished', decidedBy: 'forfeit' }, // didn't come back in time
  abandoned: { status: 'abandoned', decidedBy: null }, // End Series mid-game: nobody won
};

const iso = (ms: number) => new Date(ms).toISOString();

/** Save one finished game. Returns the new match id. */
export function saveGameResult(result: FinishedGame): number {
  const { status, decidedBy } = STORED[result.reason];
  const winnerId = status === 'finished' && decidedBy !== 'draw' ? result.winnerId : null;
  if (status === 'finished' && decidedBy !== 'draw' && winnerId === null) {
    throw new Error(`A '${result.reason}' result needs a winner.`);
  }

  return transaction(() => {
    const game = db.prepare('SELECT game_id FROM games WHERE slug = ?').get(result.game) as
      { game_id: number } | undefined;
    if (!game) throw new Error(`Unknown game '${result.game}'.`);

    // winner_id points at match_players, which is filled in just after; that foreign key is
    // DEFERRABLE INITIALLY DEFERRED, so it is checked when the transaction commits.
    const { lastInsertRowid } = db
      .prepare(
        `INSERT INTO matches (game_id, points_to_win, max_rounds, status, winner_id, decided_by,
                              started_at, ended_at)
         VALUES (?, 1, 1, ?, ?, ?, ?, ?)`,
      )
      .run(
        game.game_id,
        status,
        winnerId === null ? null : Number(winnerId),
        decidedBy,
        iso(result.startedAt),
        iso(result.endedAt),
      );
    const matchId = Number(lastInsertRowid);

    const addPlayer = db.prepare('INSERT INTO match_players (match_id, user_id) VALUES (?, ?)');
    for (const id of result.playerIds) addPlayer.run(matchId, Number(id));

    // The one round, unless nobody finished it.
    if (status === 'finished') {
      db.prepare(
        `INSERT INTO match_rounds (match_id, round_number, winner_id, played_at)
         VALUES (?, 1, ?, ?)`,
      ).run(matchId, winnerId === null ? null : Number(winnerId), iso(result.endedAt));
    }
    return matchId;
  });
}

export interface WinRecord {
  game: string;
  wins: number;
  losses: number;
  draws: number;
}

/** A player's wins, losses and draws per game (from the v_win_record view). */
export function winRecordOf(userId: UserId): WinRecord[] {
  return db
    .prepare(
      `SELECT g.slug AS game, w.wins, w.losses, w.draws
       FROM v_win_record w JOIN games g ON g.game_id = w.game_id
       WHERE w.user_id = ?
       ORDER BY g.slug`,
    )
    .all(Number(userId)) as unknown as WinRecord[];
}
