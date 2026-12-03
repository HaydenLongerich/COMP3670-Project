// Run with: npm test. Uses a fresh in-memory database (memory-db must be imported first).
import '../friends/memory-db';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TABLE_GAME_ORDER, type PublicUser } from '@group22/shared';
import { createUser, db, profileOf, saveGameResult, winRecordOf, type FinishedGame } from '.';

const ayush = createUser('ayush_m', 'hash') as PublicUser;
const mimi = createUser('mimi_m', 'hash') as PublicUser;

const game = (over: Partial<FinishedGame>): FinishedGame => ({
  game: 'connect4',
  playerIds: [ayush.id, mimi.id],
  winnerId: ayush.id,
  reason: 'win',
  startedAt: Date.UTC(2026, 11, 2, 18, 0, 0),
  endedAt: Date.UTC(2026, 11, 2, 18, 3, 0),
  ...over,
});

const matchRow = (matchId: number) =>
  db.prepare('SELECT * FROM matches WHERE match_id = ?').get(matchId) as Record<string, unknown>;
// node:sqlite rows have no prototype, so copy them into plain objects before deepEqual.
const roundsOf = (matchId: number) =>
  db
    .prepare('SELECT round_number, winner_id FROM match_rounds WHERE match_id = ?')
    .all(matchId)
    .map((row) => ({ ...row }));

test('every table game is in the games table', () => {
  for (const slug of TABLE_GAME_ORDER) {
    assert.ok(db.prepare('SELECT 1 FROM games WHERE slug = ?').get(slug), slug);
  }
});

test('a win is saved as a finished match with both players and one round', () => {
  const id = saveGameResult(game({}));
  const row = matchRow(id);
  assert.equal(row.status, 'finished');
  assert.equal(row.decided_by, 'normal');
  assert.equal(row.winner_id, Number(ayush.id));
  assert.equal(row.points_to_win, 1);
  assert.equal(row.started_at, '2026-12-02T18:00:00.000Z');
  assert.equal(row.ended_at, '2026-12-02T18:03:00.000Z');
  const players = db
    .prepare('SELECT user_id FROM match_players WHERE match_id = ? ORDER BY user_id')
    .all(id)
    .map((r) => (r as { user_id: number }).user_id);
  assert.deepEqual(players, [Number(ayush.id), Number(mimi.id)]);
  assert.deepEqual(roundsOf(id), [{ round_number: 1, winner_id: Number(ayush.id) }]);

  const points = db
    .prepare('SELECT points FROM v_match_points WHERE match_id = ? AND user_id = ?')
    .get(id, Number(ayush.id)) as { points: number };
  assert.equal(points.points, 1);
});

test('a draw is a finished match with no winner', () => {
  const id = saveGameResult(game({ game: 'tictactoe', winnerId: null, reason: 'draw' }));
  const row = matchRow(id);
  assert.equal(row.status, 'finished');
  assert.equal(row.decided_by, 'draw');
  assert.equal(row.winner_id, null);
  assert.deepEqual(roundsOf(id), [{ round_number: 1, winner_id: null }]);
});

test('forfeits and disconnects are saved as forfeits', () => {
  for (const reason of ['forfeit', 'disconnect'] as const) {
    const row = matchRow(saveGameResult(game({ game: 'hangman', winnerId: mimi.id, reason })));
    assert.equal(row.decided_by, 'forfeit');
    assert.equal(row.winner_id, Number(mimi.id));
  }
});

test('an abandoned game is kept, but has no winner, no round and counts for nobody', () => {
  const id = saveGameResult(game({ game: 'battleship', winnerId: null, reason: 'abandoned' }));
  const row = matchRow(id);
  assert.equal(row.status, 'abandoned');
  assert.equal(row.decided_by, null);
  assert.deepEqual(roundsOf(id), []);
  assert.equal(
    winRecordOf(ayush.id).some((r) => r.game === 'battleship'),
    false,
  );
});

test('v_win_record adds it all up per game, including draws', () => {
  // So far (tests run in order): connect4 win for ayush, tictactoe draw, two hangman losses.
  saveGameResult(game({ game: 'trivia', winnerId: mimi.id }));
  assert.deepEqual(
    winRecordOf(ayush.id).map((r) => ({ ...r })),
    [
      { game: 'connect4', wins: 1, losses: 0, draws: 0 },
      { game: 'hangman', wins: 0, losses: 2, draws: 0 },
      { game: 'tictactoe', wins: 0, losses: 0, draws: 1 },
      { game: 'trivia', wins: 0, losses: 1, draws: 0 },
    ],
  );
});

test('a win without a winner is refused, and nothing is half-saved', () => {
  const before = db.prepare('SELECT COUNT(*) AS n FROM matches').get() as { n: number };
  assert.throws(() => saveGameResult(game({ winnerId: null, reason: 'win' })), /needs a winner/);
  // The database itself also refuses a finished, non-draw match with no winner.
  assert.throws(
    () =>
      db
        .prepare(
          `INSERT INTO matches (game_id, points_to_win, status, decided_by)
           VALUES (1, 1, 'finished', 'normal')`,
        )
        .run(),
    /CHECK constraint failed/,
  );
  const after = db.prepare('SELECT COUNT(*) AS n FROM matches').get() as { n: number };
  assert.equal(after.n, before.n);
});

test('the winner has to be one of the players', () => {
  const stranger = createUser('stranger_m', 'hash') as PublicUser;
  assert.throws(
    () => saveGameResult(game({ winnerId: stranger.id })),
    /FOREIGN KEY constraint failed/,
  );
});

test('the profile adds up the saved games: totals, series points and recent games', () => {
  // Saved by the tests above, for ayush: connect4 win, tictactoe draw, two hangman forfeit
  // losses, an abandoned battleship game and a trivia loss.
  const profile = profileOf(ayush.id);
  assert.equal(profile.gamesPlayed, 5);
  assert.equal(profile.wins, 1);
  assert.equal(profile.losses, 3);
  assert.equal(profile.draws, 1);
  assert.equal(profile.points, 3); // one Connect 4 win = 3 series points

  // Newest first (all saved with the same end time here, so by match id); abandoned is listed.
  assert.equal(profile.recent.length, 6);
  assert.deepEqual(
    profile.recent.map((g) => [g.game, g.result, g.byForfeit]),
    [
      ['trivia', 'loss', false],
      ['battleship', 'abandoned', false],
      ['hangman', 'loss', true],
      ['hangman', 'loss', true],
      ['tictactoe', 'draw', false],
      ['connect4', 'win', false],
    ],
  );
  assert.deepEqual(profile.recent[0]?.opponent, mimi);

  // mimi sees the same games from her side.
  const theirs = profileOf(mimi.id);
  assert.equal(theirs.wins, 3);
  assert.equal(theirs.points, 2 + 2 + 5); // two Hangman wins and a Trivia win
  assert.equal(theirs.recent.at(-1)?.result, 'loss');
});

test('a new player has an empty profile, with every game listed at zero', () => {
  const fresh = createUser('fresh_m', 'hash') as PublicUser;
  const profile = profileOf(fresh.id);
  assert.match(profile.memberSince, /^\d{4}-\d{2}-\d{2}T/);
  assert.deepEqual(
    { ...profile, memberSince: '' },
    {
      memberSince: '',
      gamesPlayed: 0,
      wins: 0,
      losses: 0,
      draws: 0,
      points: 0,
      byGame: TABLE_GAME_ORDER.map((game) => ({ game, wins: 0, losses: 0, draws: 0 })),
      recent: [],
    },
  );
});

test('the profile breaks the record down by game, in menu order', () => {
  assert.deepEqual(profileOf(ayush.id).byGame, [
    { game: 'tictactoe', wins: 0, losses: 0, draws: 1 },
    { game: 'connect4', wins: 1, losses: 0, draws: 0 },
    { game: 'hangman', wins: 0, losses: 2, draws: 0 },
    { game: 'battleship', wins: 0, losses: 0, draws: 0 }, // abandoned doesn't count
    { game: 'trivia', wins: 0, losses: 1, draws: 0 },
    { game: 'sos', wins: 0, losses: 0, draws: 0 },
  ]);
});
