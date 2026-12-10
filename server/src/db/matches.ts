import {
  TABLE_GAME_ORDER,
  TABLE_GAMES,
  type GameType,
  type ProfileGame,
  type ProfileStats,
  type ResultReason,
  type TableGame,
  type UserId,
} from '@group22/shared';
import { db, toId, transaction } from './connection';

export interface FinishedGame {
  game: TableGame;
  playerIds: UserId[];
  winnerId: UserId | null;
  reason: ResultReason;
  startedAt: number;
  endedAt: number;
}

const STORED: Record<
  ResultReason,
  { status: 'finished' | 'abandoned'; decidedBy: 'normal' | 'forfeit' | 'draw' | null }
> = {
  win: { status: 'finished', decidedBy: 'normal' },
  draw: { status: 'finished', decidedBy: 'draw' },
  forfeit: { status: 'finished', decidedBy: 'forfeit' },
  disconnect: { status: 'finished', decidedBy: 'forfeit' },
  abandoned: { status: 'abandoned', decidedBy: null },
};

const iso = (ms: number) => new Date(ms).toISOString();

//save result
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

function pointsFor(slug: string): number {
  return slug in TABLE_GAMES ? TABLE_GAMES[slug as TableGame].points : 0;
}

export function recentGamesOf(userId: UserId, limit = 10): ProfileGame[] {
  const rows = db
    .prepare(
      `SELECT m.match_id, g.slug, m.status, m.decided_by, m.winner_id, m.ended_at,
              u.user_id AS opponent_id, u.username AS opponent_name
       FROM match_players me
       JOIN matches m       ON m.match_id = me.match_id
       JOIN v_match_rules r ON r.match_id = m.match_id
       JOIN games g         ON g.game_id = r.game_id
       LEFT JOIN match_players op ON op.match_id = m.match_id AND op.user_id <> me.user_id
       LEFT JOIN users u          ON u.user_id = op.user_id
       WHERE me.user_id = ? AND m.status IN ('finished', 'abandoned')
       ORDER BY m.ended_at DESC, m.match_id DESC
       LIMIT ?`,
    )
    .all(Number(userId), limit) as {
    match_id: number;
    slug: GameType;
    status: 'finished' | 'abandoned';
    decided_by: string | null;
    winner_id: number | null;
    ended_at: string | null;
    opponent_id: number | null;
    opponent_name: string | null;
  }[];

  return rows.map((row) => ({
    matchId: toId(row.match_id),
    game: row.slug,
    opponent:
      row.opponent_id === null ? null : { id: toId(row.opponent_id), username: row.opponent_name! },
    result:
      row.status === 'abandoned'
        ? 'abandoned'
        : row.winner_id === null
          ? 'draw'
          : row.winner_id === Number(userId)
            ? 'win'
            : 'loss',
    byForfeit: row.decided_by === 'forfeit',
    endedAt: row.ended_at,
  }));
}

//Profile stats
export function profileOf(userId: UserId): ProfileStats {
  const user = db.prepare('SELECT created_at FROM users WHERE user_id = ?').get(Number(userId)) as
    { created_at: string } | undefined;
  const records = winRecordOf(userId);
  const totals = { gamesPlayed: 0, wins: 0, losses: 0, draws: 0, points: 0 };
  for (const record of records) {
    totals.wins += record.wins;
    totals.losses += record.losses;
    totals.draws += record.draws;
    totals.gamesPlayed += record.wins + record.losses + record.draws;
    totals.points += record.wins * pointsFor(record.game);
  }
  const byGame = TABLE_GAME_ORDER.map((game) => {
    const record = records.find((r) => r.game === game);
    return {
      game,
      wins: record?.wins ?? 0,
      losses: record?.losses ?? 0,
      draws: record?.draws ?? 0,
    };
  });
  return {
    memberSince: user?.created_at ?? '',
    ...totals,
    byGame,
    recent: recentGamesOf(userId),
  };
}
