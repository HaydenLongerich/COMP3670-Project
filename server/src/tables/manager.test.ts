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
  type TableInvite,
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
  type GameResult,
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
  lobbies = new Map<string, TableSummary[][]>();
  invites: { to: string; invite: TableInvite }[] = [];

  state(userId: string, view: TableView) {
    this.states.set(userId, [...(this.states.get(userId) ?? []), view]);
  }
  notice(userId: string, notice: Notice) {
    this.notices.set(userId, [...(this.notices.get(userId) ?? []), notice]);
  }
  lobby(userId: string, tables: TableSummary[]) {
    this.lobbies.set(userId, [...(this.lobbies.get(userId) ?? []), tables]);
  }
  invite(to: string, invite: TableInvite) {
    this.invites.push({ to, invite });
  }
  /** The last lobby list sent to this player (undefined if none). */
  lastLobby(user: PublicUser): TableSummary[] | undefined {
    return this.lobbies.get(user.id)?.at(-1);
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
const sam: PublicUser = { id: '4', username: 'sam' };
const kai: PublicUser = { id: '5', username: 'kai' };

function setup() {
  const clock = new FakeClock();
  const inbox = new Inbox();
  const tables = new TableManager(inbox, { clock, random: () => 0.1, engines });
  for (const user of [ayush, mimi, drew, sam, kai]) tables.connected(user);
  tables.watchLobby(drew); // drew has the lobby open in these tests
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
  assert.equal(inbox.lastLobby(drew)?.[0]?.code, view.code);
});

test('joining by code seats the second player, even typed in lower case with spaces', () => {
  const { tables, inbox } = setup();
  const { code } = tables.host(ayush);
  const view = tables.join(mimi, ` ${code.toLowerCase()} `);
  assert.equal(view.you, 1);
  assert.equal(view.status, 'choosing');
  assert.equal(inbox.last(ayush).status, 'choosing');
  assert.match(inbox.lastNotice(ayush) ?? '', /mimi joined/);
});

test('joining errors use HTTP-style status codes', () => {
  const { tables, code } = seated();
  rejects(() => tables.join(drew, 'K7'), 400); // not a code
  rejects(() => tables.join(drew, 'ZZZZ'), 404); // no such table
  tables.join(drew, code);
  tables.join(sam, code);
  rejects(() => tables.join(kai, code), 409); // full: 4 players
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
  assert.deepEqual(view.history, [
    { game: 'connect4', winner: 0, winnerName: 'ayush', points: 3, reason: 'win' },
  ]);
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
    winnerName: null,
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
    winnerName: 'ayush',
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
  assert.deepEqual(inbox.lastLobby(drew), []);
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
    assert.deepEqual(triviaOf(mimi).view.answered, [true, false]);
    clock.advance(TRIVIA_ANSWER_MS); // mimi lets the time run out
    assert.equal(triviaOf(mimi).view.phase, 'reveal');
    clock.advance(TRIVIA_REVEAL_MS); // the next question starts by itself
  }

  const end = inbox.last(ayush);
  assert.equal(end.status, 'choosing');
  assert.deepEqual(end.history.at(-1), {
    game: 'trivia',
    winner: 0,
    winnerName: 'ayush',
    points: 5,
    reason: 'win',
  });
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
  assert.deepEqual(tables.presence(mimi.id), {
    online: true,
    table: { code, game: 'connect4', open: false },
  });

  tables.forfeit(mimi);
  assert.deepEqual(drain().sort(), [ayush.id, mimi.id].sort(), 'the game ended');
  assert.deepEqual(tables.presence(ayush.id).table, { code, game: null, open: true }); // 2 of 4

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

// ---- friends-only tables and invites (step 12) --------------------------------------------

/** A manager with a friends list, like the real server: new tables are friends-only. */
function withFriends(...pairs: [PublicUser, PublicUser][]) {
  const key = (a: string, b: string) => [a, b].sort().join('+');
  const friendships = new Set(pairs.map(([a, b]) => key(a.id, b.id)));
  const clock = new FakeClock();
  const inbox = new Inbox();
  const tables = new TableManager(inbox, {
    clock,
    random: () => 0.1,
    engines,
    friends: { areFriends: (a, b) => friendships.has(key(a, b)) },
  });
  for (const user of [ayush, mimi, drew, sam, kai]) tables.connected(user);
  const befriend = (a: PublicUser, b: PublicUser) => friendships.add(key(a.id, b.id));
  return { clock, inbox, tables, befriend };
}

const sawTable = (inbox: Inbox, user: PublicUser, code: string) =>
  (inbox.lobbies.get(user.id) ?? []).some((list) => list.some((t) => t.code === code));

test('a new table is friends-only: a stranger gets 403, a friend sits down', () => {
  const { tables } = withFriends([ayush, mimi]);
  const { code, friendsOnly } = tables.host(ayush);
  assert.equal(friendsOnly, true);
  assert.throws(
    () => tables.join(drew, code),
    (err) =>
      err instanceof TableError && err.status === 403 && /ayush's friends only/.test(err.message),
  );
  assert.equal(tables.join(mimi, code).you, 1);
});

test('a full table is still 409 for everyone, friend or not', () => {
  const { tables } = withFriends([ayush, mimi], [ayush, drew], [ayush, sam], [ayush, kai]);
  const { code } = tables.host(ayush);
  for (const user of [mimi, drew, sam]) tables.join(user, code);
  rejects(() => tables.join(kai, code), 409);
});

test('the lobby only lists a friends-only table to friends of the players there', () => {
  const { tables, inbox } = withFriends([ayush, mimi]);
  tables.watchLobby(mimi);
  tables.watchLobby(drew);
  const { code } = tables.host(ayush);
  assert.ok(sawTable(inbox, mimi, code), 'a friend sees it');
  assert.ok(!sawTable(inbox, drew, code), 'a stranger is never sent it');
  assert.ok(
    tables.summaries(ayush.id).some((t) => t.code === code),
    'you see your own',
  );
  assert.ok(!tables.summaries(drew.id).some((t) => t.code === code));
});

test('a seated player can open the table to anyone; strangers can then see it and join', () => {
  const { tables, inbox } = withFriends([ayush, mimi]);
  tables.watchLobby(drew);
  const { code } = tables.host(ayush);
  rejects(() => tables.setFriendsOnly(ayush, 'no'), 400);
  rejects(() => tables.setFriendsOnly(drew, false), 404); // not at a table
  tables.setFriendsOnly(ayush, false);
  assert.equal(inbox.last(ayush).friendsOnly, false);
  assert.ok(sawTable(inbox, drew, code), 'now listed for everyone');
  assert.equal(tables.join(drew, code).you, 1);
});

test('becoming friends shows their friends-only table in your lobby straight away', () => {
  const { tables, inbox, befriend } = withFriends();
  tables.watchLobby(drew);
  const { code } = tables.host(ayush);
  assert.ok(!sawTable(inbox, drew, code));
  befriend(ayush, drew);
  tables.refreshLobby([ayush.id, drew.id]);
  assert.ok(sawTable(inbox, drew, code));
});

test('invites: friends only, online only, a free seat; no table yet opens one', () => {
  const { tables, inbox, clock } = withFriends([ayush, mimi], [ayush, drew]);
  rejects(() => tables.invite(mimi, drew.id), 403); // mimi and drew aren't friends
  rejects(() => tables.invite(ayush, 'abc'), 400);
  rejects(() => tables.invite(ayush, ayush.id), 400);

  const view = tables.invite(ayush, mimi.id); // ayush had no table: one is opened
  assert.equal(view.status, 'waiting');
  assert.deepEqual(inbox.invites.at(-1), { to: mimi.id, invite: { from: ayush, code: view.code } });

  tables.join(mimi, view.code);
  rejects(() => tables.invite(ayush, mimi.id), 409); // already at your table
  assert.equal(tables.invite(ayush, drew.id).code, view.code); // seats left: rooms take 4

  tables.leave(mimi);
  tables.disconnected(drew);
  clock.advance(OFFLINE_GRACE_MS);
  assert.throws(
    () => tables.invite(ayush, drew.id),
    (err) => err instanceof TableError && err.status === 409 && /drew is offline/.test(err.message),
  );
});

test('a chat invite reaches every other member and lets non-friends sit and see the room', () => {
  const { tables, inbox } = withFriends(); // nobody is friends
  tables.watchLobby(drew);
  const view = tables.inviteAll(ayush, [ayush.id, mimi.id, drew.id]); // no table yet: one opens
  assert.equal(view.friendsOnly, true);
  assert.deepEqual(
    inbox.invites.map((i) => i.to),
    [mimi.id, drew.id],
  );
  assert.ok(sawTable(inbox, drew, view.code), 'an invited stranger sees it in the lobby');
  assert.equal(tables.join(drew, view.code).you, 1);

  // Inviting again uses the same table and skips whoever already sits there.
  tables.inviteAll(ayush, [ayush.id, mimi.id, drew.id]);
  assert.equal(inbox.invites.at(-1)?.to, mimi.id);
  assert.equal(inbox.invites.at(-1)?.invite.code, view.code);
  assert.equal(tables.join(mimi, view.code).you, 2); // a room seats 4
});

test("presence says whether a friend's table has a free seat", () => {
  const { tables } = withFriends([ayush, mimi], [ayush, drew], [ayush, sam]);
  const { code } = tables.host(ayush);
  assert.equal(tables.presence(ayush.id).table?.open, true);
  tables.join(mimi, code);
  assert.equal(tables.presence(ayush.id).table?.open, true); // 2 of 4
  tables.join(drew, code);
  tables.join(sam, code);
  assert.equal(tables.presence(ayush.id).table?.open, false);
});

// ---- saving results ------------------------------------------------------------------------

/** Like playing(), but every finished game is also collected, as the database would get it. */
function recorded(game: TableGame = 'connect4') {
  const clock = new FakeClock();
  const inbox = new Inbox();
  const saved: GameResult[] = [];
  const tables = new TableManager(inbox, {
    clock,
    random: () => 0.1,
    engines,
    onGameFinished: (result) => saved.push(result),
  });
  for (const user of [ayush, mimi, drew, sam, kai]) tables.connected(user);
  const { code } = tables.host(ayush);
  tables.join(mimi, code);
  tables.propose(ayush, { kind: 'play', game });
  tables.respond(mimi, true);
  return { clock, inbox, tables, saved, code };
}

test('every finished game is handed over for saving, with its players, winner and times', () => {
  const { tables, inbox, clock, saved } = recorded('connect4');
  const started = clock.now();
  clock.advance(5_000);
  tables.move(ayush, move(inbox.last(ayush), 'win'));
  assert.deepEqual(saved, [
    {
      game: 'connect4',
      playerIds: [ayush.id, mimi.id],
      winnerId: ayush.id,
      reason: 'win',
      startedAt: started,
      endedAt: started + 5_000,
    },
  ]);
});

test('draws, forfeits, leaving and End Series are saved too, once each', () => {
  let ctx = recorded();
  ctx.tables.move(ayush, move(ctx.inbox.last(ayush), 'draw'));
  assert.deepEqual(
    ctx.saved.map((r) => [r.reason, r.winnerId]),
    [['draw', null]],
  );

  ctx = recorded();
  ctx.tables.forfeit(ayush);
  assert.deepEqual(
    ctx.saved.map((r) => [r.reason, r.winnerId]),
    [['forfeit', mimi.id]],
  );

  // mimi leaves mid-game: she's gone from the table, but still saved as a player who lost
  ctx = recorded();
  ctx.tables.leave(mimi);
  assert.deepEqual(ctx.saved[0]?.playerIds, [ayush.id, mimi.id]);
  assert.deepEqual(
    ctx.saved.map((r) => [r.reason, r.winnerId]),
    [['forfeit', ayush.id]],
  );

  ctx = recorded();
  ctx.tables.propose(mimi, { kind: 'end' });
  ctx.tables.respond(ayush, true);
  assert.deepEqual(
    ctx.saved.map((r) => [r.reason, r.winnerId]),
    [['abandoned', null]],
  );
});

test('a dropped player who never comes back is saved as a disconnect loss', () => {
  const { tables, clock, saved } = recorded();
  tables.disconnected(mimi);
  clock.advance(OFFLINE_GRACE_MS + DISCONNECT_FORFEIT_MS);
  assert.deepEqual(
    saved.map((r) => [r.reason, r.winnerId]),
    [['disconnect', ayush.id]],
  );
});

test('if saving fails, the game still ends normally for the players', (t) => {
  t.mock.method(console, 'error', () => {}); // keep the expected error out of the test output
  const clock = new FakeClock();
  const inbox = new Inbox();
  const tables = new TableManager(inbox, {
    clock,
    random: () => 0.1,
    engines,
    onGameFinished: () => {
      throw new Error('database is locked');
    },
  });
  tables.connected(ayush);
  tables.connected(mimi);
  const { code } = tables.host(ayush);
  tables.join(mimi, code);
  tables.propose(ayush, { kind: 'play', game: 'connect4' });
  tables.respond(mimi, true);
  tables.move(ayush, move(inbox.last(ayush), 'win'));
  assert.equal(inbox.last(mimi).players[0]?.points, 3);
  assert.equal(inbox.last(mimi).status, 'choosing');
});

test('battleship setup travels with the proposal and starts the game with it', () => {
  const clock = new FakeClock();
  const inbox = new Inbox();
  const tables = new TableManager(inbox, { clock, random: () => 0.1, engines: engineFor });
  tables.connected(ayush);
  tables.connected(mimi);
  const { code } = tables.host(ayush);
  tables.join(mimi, code);

  rejects(
    () =>
      tables.propose(ayush, {
        kind: 'play',
        game: 'battleship',
        options: { size: 'huge' },
      } as never),
    400,
  );
  const options = { size: 'large', smallShips: true } as const;
  tables.propose(ayush, { kind: 'play', game: 'battleship', options });
  assert.deepEqual(inbox.last(mimi).proposal?.proposal, {
    kind: 'play',
    game: 'battleship',
    options,
  });
  tables.respond(mimi, true);
  const game = inbox.last(mimi).game;
  if (game?.game !== 'battleship') throw new Error('no battleship game');
  assert.deepEqual(game.view.options, options);

  // Without options, a game gets the defaults.
  tables.forfeit(ayush);
  tables.propose(mimi, { kind: 'play', game: 'battleship' });
  tables.respond(ayush, true);
  const again = inbox.last(ayush).game;
  if (again?.game !== 'battleship') throw new Error('no battleship game');
  assert.deepEqual(again.view.options, { size: 'medium', smallShips: false });
});

// ---- rooms of three or four ----------------------------------------------------------------

/** ayush hosts; mimi and drew join (real games, so Trivia is the real one). */
function threeSeated() {
  const clock = new FakeClock();
  const inbox = new Inbox();
  const tables = new TableManager(inbox, { clock, random: () => 0.1, engines: engineFor });
  for (const user of [ayush, mimi, drew, sam]) tables.connected(user);
  const { code } = tables.host(ayush);
  tables.join(mimi, code);
  tables.join(drew, code);
  return { clock, inbox, tables, code };
}

test('with three seated, a game needs a yes from both of the others', () => {
  const { tables, inbox } = threeSeated();
  assert.equal(inbox.last(drew).you, 2);
  assert.equal(inbox.last(drew).players.length, 4);
  tables.propose(ayush, { kind: 'play', game: 'trivia' });
  tables.respond(mimi, true);
  assert.equal(inbox.last(ayush).status, 'choosing');
  assert.deepEqual(inbox.last(ayush).proposal?.accepted, [1]);
  rejects(() => tables.respond(mimi, true), 409); // already said yes
  tables.respond(drew, true);
  assert.equal(inbox.last(ayush).status, 'playing');
});

test('one no calls it off, and two-player games are refused with three seated', () => {
  const { tables, inbox } = threeSeated();
  rejects(() => tables.propose(ayush, { kind: 'play', game: 'tictactoe' }), 409);
  tables.propose(ayush, { kind: 'play', game: 'trivia' });
  tables.respond(mimi, true);
  tables.respond(drew, false);
  assert.equal(inbox.last(ayush).proposal, null);
  assert.match(inbox.lastNotice(ayush) ?? '', /drew said no/);
});

test('nobody can sit down mid-game; a newcomer joins between games on 0 points', () => {
  const { tables, inbox, code } = threeSeated();
  tables.propose(ayush, { kind: 'play', game: 'trivia' });
  tables.respond(mimi, true);
  tables.respond(drew, true);
  rejects(() => tables.join(sam, code), 409);
  tables.propose(ayush, { kind: 'end' }); // (ends the game; nobody wins)
  tables.respond(mimi, true);
  tables.respond(drew, true);
  tables.propose(ayush, { kind: 'restart' });
  tables.respond(mimi, true);
  tables.respond(drew, true);
  assert.equal(tables.join(sam, code).you, 3);
  assert.equal(inbox.last(sam).players[3]?.points, 0);
  assert.equal(inbox.last(sam).status, 'choosing');
});

test('in a three-player Trivia game, one giving up leaves the other two playing', () => {
  const { tables, inbox } = threeSeated();
  tables.propose(ayush, { kind: 'play', game: 'trivia' });
  tables.respond(mimi, true);
  tables.respond(drew, true);
  tables.forfeit(drew);
  const view = inbox.last(ayush);
  assert.equal(view.status, 'playing');
  if (view.game?.game !== 'trivia') throw new Error('no trivia game');
  assert.deepEqual(view.game.view.out, [false, false, true]);
  assert.match(inbox.lastNotice(ayush) ?? '', /drew gave up and is out/);

  // Then mimi leaves too: ayush is the last one in, and wins.
  tables.leave(mimi);
  const end = inbox.last(ayush);
  assert.equal(end.status, 'choosing'); // drew is still seated
  assert.equal(end.history.at(-1)?.winnerName, 'ayush');
  assert.equal(end.history.at(-1)?.reason, 'forfeit');
});

test('when someone leaves between games, everyone moves up to fill the gap', () => {
  const { tables, inbox } = threeSeated();
  tables.leave(mimi);
  const view = inbox.last(drew);
  assert.equal(view.you, 1);
  assert.deepEqual(
    view.players.map((p) => p?.user.username ?? null),
    ['ayush', 'drew', null, null],
  );
  assert.equal(view.status, 'choosing');
});
