// Run with: npm test
// The table rules are tested with two fake games and a fake clock, so no real game,
// socket or waiting is needed.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  TABLE_GAMES,
  TRIVIA_ANSWER_MS,
  TRIVIA_REVEAL_MS,
  type Notice,
  type PublicUser,
  type Seat,
  type TableGame,
  type TableSummary,
  type TableView,
} from '@group22/shared';
import { isRecord, notYourTurn, otherSeat, type GameEngine } from './engine';
import {
  DISCONNECT_FORFEIT_MS,
  EMPTY_TABLE_TTL_MS,
  OFFLINE_GRACE_MS,
  TableError,
  TableManager,
  type Clock,
  type TableOutbox,
} from './manager';
import { pickQuestions } from './games/trivia';
import { engineFor, type AnyEngine } from './registry';

class FakeClock implements Clock {
  time = 1_000_000;
  private nextId = 1;
  private timers = new Map<number, { at: number; fn: () => void }>();

  now() {
    return this.time;
  }
  setTimeout(fn: () => void, ms: number) {
    const id = this.nextId++;
    this.timers.set(id, { at: this.time + ms, fn });
    return id;
  }
  clearTimeout(handle: unknown) {
    this.timers.delete(handle as number);
  }
  /** Move time forward, firing timers in order. */
  advance(ms: number) {
    const end = this.time + ms;
    for (;;) {
      const due = [...this.timers.entries()]
        .filter(([, t]) => t.at <= end)
        .sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      this.timers.delete(due[0]);
      this.time = due[1].at;
      due[1].fn();
    }
    this.time = end;
  }
}

/** Records everything the manager sends. */
class Inbox implements TableOutbox {
  states = new Map<string, TableView[]>();
  notices = new Map<string, Notice[]>();
  lobbies: TableSummary[][] = [];

  state(userId: string, view: TableView) {
    this.states.set(userId, [...(this.states.get(userId) ?? []), view]);
  }
  notice(userId: string, notice: Notice) {
    this.notices.set(userId, [...(this.notices.get(userId) ?? []), notice]);
  }
  lobby(tables: TableSummary[]) {
    this.lobbies.push(tables);
  }
  last(user: PublicUser): TableView {
    const views = this.states.get(user.id) ?? [];
    assert.ok(views.length > 0, `no state sent to ${user.username}`);
    return views[views.length - 1];
  }
  lastNotice(user: PublicUser): string | undefined {
    return this.notices.get(user.id)?.at(-1)?.text;
  }
}

// Fake game 1: the player whose turn it is says "win", "draw" or "pass".
interface CoinState {
  turn: Seat;
  done: boolean;
  winner: Seat | null;
}
type CoinMove = { result: 'win' | 'draw' | 'pass' };
const coin: GameEngine<CoinState, CoinMove, { turn: Seat }> = {
  create: () => ({ turn: 0, done: false, winner: null }),
  parseMove: (raw) =>
    isRecord(raw) && (raw.result === 'win' || raw.result === 'draw' || raw.result === 'pass')
      ? { result: raw.result }
      : null,
  move(state, seat, move) {
    if (seat !== state.turn) return notYourTurn();
    if (move.result === 'pass') state.turn = otherSeat(seat);
    else {
      state.done = true;
      state.winner = move.result === 'win' ? seat : null;
    }
    return null;
  },
  view: (state) => ({ turn: state.turn }),
  outcome: (state) => (state.done ? { winner: state.winner } : null),
};

// Fake game 2: ends in a draw on its own after one second (like a trivia timer).
const timed: GameEngine<{ deadline: number; done: boolean }, never, object> = {
  create: (ctx) => ({ deadline: ctx.now + 1000, done: false }),
  parseMove: () => null,
  move: () => null,
  view: () => ({}),
  outcome: (state) => (state.done ? { winner: null } : null),
  nextDeadline: (state) => (state.done ? null : state.deadline),
  onDeadline: (state) => {
    state.done = true;
  },
};

const engines = (game: TableGame): AnyEngine | undefined =>
  game === 'connect4' ? coin : game === 'trivia' ? timed : undefined;

const ayush: PublicUser = { id: '1', username: 'ayush' };
const mimi: PublicUser = { id: '2', username: 'mimi' };
const drew: PublicUser = { id: '3', username: 'drew' };

function setup() {
  const clock = new FakeClock();
  const inbox = new Inbox();
  const tables = new TableManager(inbox, { clock, random: () => 0.1, engines });
  for (const user of [ayush, mimi, drew]) tables.connected(user);
  return { clock, inbox, tables };
}

/** ayush hosts, mimi joins. */
function seated() {
  const ctx = setup();
  const { code } = ctx.tables.host(ayush);
  ctx.tables.join(mimi, code);
  return { ...ctx, code };
}

/** ...and they start a game of `game`. */
function playing(game: TableGame = 'connect4') {
  const ctx = seated();
  ctx.tables.propose(ayush, { kind: 'play', game });
  ctx.tables.respond(mimi, true);
  return ctx;
}

function rejects(fn: () => unknown, status: number) {
  assert.throws(fn, (err) => err instanceof TableError && err.status === status);
}

/** The running game's id and name. (Typed loosely: the fake games aren't in GameViewMap.) */
const gameOf = (view: TableView) => view.game as unknown as { id: number; game: TableGame };

const move = (view: TableView, result: CoinMove['result']) => ({
  gameId: gameOf(view).id,
  game: gameOf(view).game,
  move: { result },
});

test('hosting opens a table with a 4-character code and lists it in the lobby', () => {
  const { tables, inbox } = setup();
  const view = tables.host(ayush);
  assert.match(view.code, /^[A-Z2-9]{4}$/);
  assert.equal(view.status, 'waiting');
  assert.equal(view.you, 0);
  assert.equal(inbox.lobbies.at(-1)?.[0]?.code, view.code);
});

test('joining by code seats the second player, even typed in lower case with spaces', () => {
  const { tables, inbox } = setup();
  const { code } = tables.host(ayush);
  const view = tables.join(mimi, ` ${code.toLowerCase()} `);
  assert.equal(view.you, 1);
  assert.equal(view.status, 'choosing');
  assert.equal(inbox.last(ayush).status, 'choosing');
  assert.match(inbox.lastNotice(ayush) ?? '', /mimi sat down/);
});

test('joining errors use HTTP-style status codes', () => {
  const { tables, code } = seated();
  rejects(() => tables.join(drew, 'K7'), 400); // not a code
  rejects(() => tables.join(drew, 'ZZZZ'), 404); // no such table
  rejects(() => tables.join(drew, code), 409); // full
});

test('joining your own table again just returns your seat (after a refresh)', () => {
  const { tables, code } = seated();
  assert.equal(tables.join(mimi, code).you, 1);
});

test('every state message has a higher sequence number than the one before', () => {
  const { inbox } = playing();
  const seqs = (inbox.states.get(ayush.id) ?? []).map((view) => view.seq);
  assert.ok(seqs.length >= 3);
  seqs.slice(1).forEach((seq, i) => assert.ok(seq > seqs[i]));
});

test('a game starts only when the other player accepts, and only they can answer', () => {
  const { tables, inbox } = seated();
  tables.propose(ayush, { kind: 'play', game: 'connect4' });
  assert.equal(inbox.last(mimi).proposal?.by, 0);
  rejects(() => tables.respond(ayush, true), 403);
  tables.respond(mimi, true);
  const view = inbox.last(ayush);
  assert.equal(view.status, 'playing');
  assert.equal(gameOf(view).id, 1);
});

test('declining clears the proposal and tells the proposer', () => {
  const { tables, inbox } = seated();
  tables.propose(ayush, { kind: 'play', game: 'connect4' });
  tables.respond(mimi, false);
  assert.equal(inbox.last(ayush).proposal, null);
  assert.match(inbox.lastNotice(ayush) ?? '', /mimi said no to Connect 4/);
});

test('an answer that is not yes or no is 400, and the proposal keeps waiting', () => {
  const { tables, inbox } = seated();
  tables.propose(ayush, { kind: 'play', game: 'connect4' });
  for (const answer of ['yes', 1, null, undefined, {}])
    rejects(() => tables.respond(mimi, answer), 400);
  assert.equal(inbox.last(ayush).proposal?.by, 0);
  tables.respond(mimi, true);
  assert.equal(inbox.last(ayush).status, 'playing');
});

test("games that aren't built yet, and nonsense proposals, are refused with 400", () => {
  const { tables } = seated();
  rejects(() => tables.propose(ayush, { kind: 'play', game: 'hangman' }), 400);
  rejects(() => tables.propose(ayush, { kind: 'play', game: 'poker' }), 400);
  rejects(() => tables.propose(ayush, 'hello'), 400);
});

test('moves are checked: wrong turn 403, malformed 400, old game 409', () => {
  const { tables, inbox } = playing();
  const view = inbox.last(ayush);
  rejects(() => tables.move(mimi, move(view, 'win')), 403);
  rejects(() => tables.move(ayush, { ...move(view, 'win'), move: { result: 'cheat' } }), 400);
  rejects(() => tables.move(ayush, { ...move(view, 'win'), gameId: 99 }), 409);
});

test("the winner gets the game's series points (Connect 4 = 3)", () => {
  const { tables, inbox } = playing('connect4');
  tables.move(ayush, move(inbox.last(ayush), 'win'));
  const view = inbox.last(mimi);
  assert.equal(view.status, 'choosing');
  assert.equal(view.players[0]?.points, TABLE_GAMES.connect4.points);
  assert.deepEqual(view.history, [{ game: 'connect4', winner: 0, points: 3, reason: 'win' }]);
});

test('a draw gives nobody points', () => {
  const { tables, inbox } = playing();
  tables.move(ayush, move(inbox.last(ayush), 'draw'));
  const view = inbox.last(ayush);
  assert.equal(view.players[0]?.points, 0);
  assert.equal(view.history[0]?.reason, 'draw');
});

test('forfeiting gives the other player the win', () => {
  const { tables, inbox } = playing();
  tables.forfeit(mimi);
  assert.equal(inbox.last(ayush).players[0]?.points, 3);
  assert.equal(inbox.last(ayush).history[0]?.reason, 'forfeit');
});

test('End Series mid-game abandons it (no points); a new series resets the score', () => {
  const { tables, inbox } = playing();
  tables.propose(mimi, { kind: 'end' });
  tables.respond(ayush, true);
  let view = inbox.last(ayush);
  assert.equal(view.status, 'ended');
  assert.deepEqual(view.history[0], {
    game: 'connect4',
    winner: null,
    points: 0,
    reason: 'abandoned',
  });

  rejects(() => tables.propose(ayush, { kind: 'play', game: 'connect4' }), 409);
  tables.propose(ayush, { kind: 'restart' });
  tables.respond(mimi, true);
  view = inbox.last(ayush);
  assert.equal(view.status, 'choosing');
  assert.deepEqual(view.history, []);
});

test('a refresh (back within the grace period) tells nobody', () => {
  const { tables, inbox, clock } = playing();
  const before = inbox.notices.get(ayush.id)?.length ?? 0;
  tables.disconnected(mimi);
  clock.advance(OFFLINE_GRACE_MS - 1);
  tables.connected(mimi);
  clock.advance(DISCONNECT_FORFEIT_MS * 2);
  assert.equal(inbox.notices.get(ayush.id)?.length ?? 0, before);
  assert.equal(inbox.last(ayush).status, 'playing');
});

test('dropping out mid-game: 45 s to come back, then the other player wins', () => {
  const { tables, inbox, clock } = playing();
  tables.disconnected(mimi);
  clock.advance(OFFLINE_GRACE_MS);
  assert.match(inbox.lastNotice(ayush) ?? '', /disconnected/);
  assert.equal(inbox.last(ayush).players[1]?.online, false);

  clock.advance(DISCONNECT_FORFEIT_MS);
  const view = inbox.last(ayush);
  assert.equal(view.status, 'choosing');
  assert.deepEqual(view.history[0], {
    game: 'connect4',
    winner: 0,
    points: 3,
    reason: 'disconnect',
  });
});

test('coming back in time keeps the game going', () => {
  const { tables, inbox, clock } = playing();
  tables.disconnected(mimi);
  clock.advance(OFFLINE_GRACE_MS + 10_000);
  tables.connected(mimi);
  clock.advance(DISCONNECT_FORFEIT_MS);
  assert.equal(inbox.last(ayush).status, 'playing');
  assert.match(inbox.lastNotice(ayush) ?? '', /mimi is back/);
});

test('leaving mid-game forfeits it and ends the series; a new opponent starts fresh', () => {
  const { tables, inbox, code } = playing();
  tables.leave(mimi);
  let view = inbox.last(ayush);
  assert.equal(view.status, 'ended');
  assert.equal(view.players[0]?.points, 3);
  assert.equal(view.players[1], null);

  tables.join(drew, code);
  view = inbox.last(ayush);
  assert.equal(view.status, 'choosing');
  assert.equal(view.players[0]?.points, 0);
  assert.deepEqual(view.history, []);
});

test('the last player leaving closes the table', () => {
  const { tables, inbox, code } = seated();
  tables.leave(mimi);
  tables.leave(ayush);
  rejects(() => tables.join(drew, code), 404);
  assert.deepEqual(inbox.lobbies.at(-1), []);
});

test("you can't walk away from a running game by hosting another table", () => {
  const { tables } = playing();
  rejects(() => tables.host(ayush), 409);
});

test('timed games move on by themselves when their deadline passes', () => {
  const { inbox, clock } = playing('trivia');
  assert.equal(inbox.last(ayush).status, 'playing');
  clock.advance(1000);
  const view = inbox.last(ayush);
  assert.equal(view.status, 'choosing');
  assert.equal(view.history[0]?.reason, 'draw');
});

test('a table where everyone has been offline for 10 minutes is closed', () => {
  const { tables, clock, code } = seated();
  tables.disconnected(ayush);
  tables.disconnected(mimi);
  clock.advance(OFFLINE_GRACE_MS + EMPTY_TABLE_TTL_MS);
  rejects(() => tables.join(drew, code), 404);
});

test('a real Trivia game: the server clock runs it, no answer leaks early, the winner gets +5', () => {
  const clock = new FakeClock();
  const inbox = new Inbox();
  const tables = new TableManager(inbox, { clock, random: () => 0.1, engines: engineFor });
  tables.connected(ayush);
  tables.connected(mimi);
  tables.join(mimi, tables.host(ayush).code);
  tables.propose(ayush, { kind: 'play', game: 'trivia' });
  tables.respond(mimi, true);

  const triviaOf = (user: PublicUser) => {
    const game = inbox.last(user).game;
    if (game?.game !== 'trivia') throw new Error('no trivia game');
    return game;
  };
  const gameId = triviaOf(ayush).id;
  // Same random numbers as the server, so the test knows the questions (the browsers don't).
  for (const question of pickQuestions(() => 0.1)) {
    assert.equal(triviaOf(mimi).view.question, question.question);
    tables.move(ayush, { gameId, game: 'trivia', move: { choice: question.correct } });
    assert.equal(triviaOf(mimi).view.theyAnswered, true);
    clock.advance(TRIVIA_ANSWER_MS); // mimi lets the time run out
    assert.equal(triviaOf(mimi).view.phase, 'reveal');
    clock.advance(TRIVIA_REVEAL_MS); // the next question starts by itself
  }

  const end = inbox.last(ayush);
  assert.equal(end.status, 'choosing');
  assert.deepEqual(end.history.at(-1), { game: 'trivia', winner: 0, points: 5, reason: 'win' });
  assert.equal(end.players[0]?.points, 5);
  assert.deepEqual(triviaOf(mimi).view.scores, [10, 0]);

  // No message sent while a question was open carried its answer or the other player's pick.
  for (const user of [ayush, mimi]) {
    for (const sent of inbox.states.get(user.id) ?? []) {
      if (sent.game?.game === 'trivia' && sent.game.view.phase === 'question') {
        assert.equal(sent.game.view.reveal, null);
      }
    }
  }
});

test("friends are told when a player's status changes, but not about a quick refresh", () => {
  const clock = new FakeClock();
  const seen: string[] = [];
  const tables = new TableManager(new Inbox(), {
    clock,
    random: () => 0.1,
    engines,
    onActivity: (userId) => seen.push(userId),
  });
  const drain = () => seen.splice(0);

  tables.connected(ayush);
  assert.deepEqual(drain(), [ayush.id], 'came online');
  assert.deepEqual(tables.presence(ayush.id), { online: true, table: null });

  const { code } = tables.host(ayush);
  assert.deepEqual(drain(), [ayush.id], 'sat down');
  tables.connected(mimi);
  tables.join(mimi, code);
  assert.deepEqual(drain(), [mimi.id, mimi.id], 'came online, sat down');

  tables.propose(ayush, { kind: 'play', game: 'connect4' });
  tables.respond(mimi, true);
  assert.deepEqual(drain().sort(), [ayush.id, mimi.id].sort(), 'a game started');
  assert.deepEqual(tables.presence(mimi.id), { online: true, table: { code, game: 'connect4' } });

  tables.forfeit(mimi);
  assert.deepEqual(drain().sort(), [ayush.id, mimi.id].sort(), 'the game ended');
  assert.deepEqual(tables.presence(ayush.id).table, { code, game: null });

  tables.disconnected(mimi);
  tables.connected(mimi); // a refresh
  clock.advance(OFFLINE_GRACE_MS * 2);
  assert.deepEqual(drain(), [], 'a refresh tells nobody');

  tables.disconnected(mimi);
  clock.advance(OFFLINE_GRACE_MS);
  assert.deepEqual(drain(), [mimi.id], 'went offline');
  assert.equal(tables.presence(mimi.id).online, false);

  tables.leave(ayush);
  assert.ok(drain().includes(ayush.id), 'left the table');
  assert.equal(tables.presence(ayush.id).table, null);
});
