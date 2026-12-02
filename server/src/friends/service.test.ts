// Run with: npm test. Uses a fresh in-memory database (memory-db must be imported first).
import './memory-db';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FriendPresence, FriendsView, Notice, PublicUser, UserId } from '@group22/shared';
import { createUser } from '../db';
import { FriendsError, FriendsService, type FriendsOutbox, type Presence } from './service';

/** Who's online and at which table, set by each test. */
class FakePresence implements Presence {
  readonly online = new Set<UserId>();
  readonly tables = new Map<UserId, FriendPresence['table']>();
  presence(userId: UserId): FriendPresence {
    return { online: this.online.has(userId), table: this.tables.get(userId) ?? null };
  }
}

/** Records everything the service pushes. */
class Inbox implements FriendsOutbox {
  updates: { to: UserId; view: FriendsView }[] = [];
  notices: { to: UserId; notice: Notice }[] = [];
  update(to: UserId, view: FriendsView) {
    this.updates.push({ to, view });
  }
  notice(to: UserId, notice: Notice) {
    this.notices.push({ to, notice });
  }
  lastView(user: PublicUser): FriendsView | undefined {
    return this.updates.filter((u) => u.to === user.id).at(-1)?.view;
  }
  noticesFor(user: PublicUser): string[] {
    return this.notices.filter((n) => n.to === user.id).map((n) => n.notice.text);
  }
}

let n = 0;
/** A fresh set of players for each test, so tests don't share friendships. */
function setup() {
  n += 1;
  const make = (name: string) => createUser(`${name}${n}`, 'not-a-real-hash')!;
  const ayush = make('ayush');
  const mimi = make('mimi');
  const drew = make('drew');
  const where = new FakePresence();
  const inbox = new Inbox();
  const friends = new FriendsService(where, inbox);
  return { ayush, mimi, drew, where, inbox, friends };
}

const names = (list: { user: PublicUser }[]) => list.map((x) => x.user.username);

function refuses(fn: () => unknown, status: number) {
  assert.throws(fn, (err) => err instanceof FriendsError && err.status === status);
}

test('a request by username shows on both sides, and they get a notice', () => {
  const { ayush, mimi, inbox, friends } = setup();
  const view = friends.request(ayush, `  ${mimi.username.toUpperCase()} `);
  assert.deepEqual(names(view.outgoing), [mimi.username]);
  assert.deepEqual(view.friends, []);
  assert.deepEqual(names(inbox.lastView(mimi)!.incoming), [ayush.username]);
  assert.deepEqual(inbox.noticesFor(mimi), [`${ayush.username} sent you a friend request.`]);
});

test('accepting makes you friends on both sides, and the asker is told', () => {
  const { ayush, mimi, inbox, friends } = setup();
  friends.request(ayush, mimi.username);
  const view = friends.respond(mimi, { userId: ayush.id, accept: true });
  assert.deepEqual(names(view.friends), [ayush.username]);
  assert.deepEqual(view.incoming, []);
  const theirs = inbox.lastView(ayush)!;
  assert.deepEqual(names(theirs.friends), [mimi.username]);
  assert.deepEqual(theirs.outgoing, []);
  assert.ok(inbox.noticesFor(ayush).includes(`${mimi.username} accepted your friend request.`));
});

test('asking someone who already asked you accepts their request', () => {
  const { ayush, drew, friends } = setup();
  friends.request(drew, ayush.username);
  const view = friends.request(ayush, drew.username);
  assert.deepEqual(names(view.friends), [drew.username]);
  assert.deepEqual(names(friends.list(drew).friends), [ayush.username]);
});

test('declining removes the request quietly', () => {
  const { ayush, mimi, inbox, friends } = setup();
  friends.request(ayush, mimi.username);
  const before = inbox.noticesFor(ayush).length;
  const view = friends.respond(mimi, { userId: ayush.id, accept: false });
  assert.deepEqual(view.incoming, []);
  assert.deepEqual(inbox.lastView(ayush)!.outgoing, []);
  assert.equal(inbox.noticesFor(ayush).length, before, 'no notice for a no');
});

test('you can take back your own request, but not theirs (404)', () => {
  const { ayush, mimi, friends } = setup();
  friends.request(ayush, mimi.username);
  refuses(() => friends.cancel(mimi, ayush.id), 404);
  assert.deepEqual(friends.cancel(ayush, mimi.id).outgoing, []);
  assert.deepEqual(friends.list(mimi).incoming, []);
});

test('removing a friend ends it on both sides; removing a stranger is 404', () => {
  const { ayush, mimi, drew, inbox, friends } = setup();
  friends.request(ayush, mimi.username);
  friends.respond(mimi, { userId: ayush.id, accept: true });
  refuses(() => friends.remove(ayush, drew.id), 404);
  assert.deepEqual(friends.remove(ayush, mimi.id).friends, []);
  assert.deepEqual(inbox.lastView(mimi)!.friends, []);
});

test('bad requests get the right status codes', () => {
  const { ayush, mimi, drew, friends } = setup();
  refuses(() => friends.request(ayush, ayush.username), 400); // yourself
  refuses(() => friends.request(ayush, 'nobody-by-that-name'), 404);
  refuses(() => friends.request(ayush, '   '), 400);
  refuses(() => friends.request(ayush, 'x'.repeat(31)), 400);
  refuses(() => friends.request(ayush, 42), 400);
  friends.request(ayush, mimi.username);
  refuses(() => friends.request(ayush, mimi.username), 409); // asked already
  refuses(() => friends.respond(ayush, { userId: mimi.id, accept: true }), 403); // your own
  refuses(() => friends.respond(drew, { userId: ayush.id, accept: true }), 404); // none to drew
  refuses(() => friends.respond(mimi, { userId: ayush.id, accept: 'yes' }), 400);
  refuses(() => friends.respond(mimi, { userId: 'abc', accept: true }), 400);
  refuses(() => friends.respond(mimi, null), 400);
  refuses(() => friends.cancel(ayush, '-1'), 400);
  friends.respond(mimi, { userId: ayush.id, accept: true });
  refuses(() => friends.request(mimi, ayush.username), 409); // already friends
});

test('friends see each other online and at their table; requests show neither', () => {
  const { ayush, mimi, drew, where, friends } = setup();
  friends.request(ayush, mimi.username);
  friends.respond(mimi, { userId: ayush.id, accept: true });
  friends.request(drew, ayush.username); // still pending
  where.online.add(mimi.id);
  where.tables.set(mimi.id, { code: 'K7QD', game: 'connect4', open: false });
  where.online.add(drew.id);

  const view = friends.list(ayush);
  assert.deepEqual(view.friends[0], {
    user: mimi,
    since: view.friends[0].since,
    online: true,
    table: { code: 'K7QD', game: 'connect4', open: false },
  });
  // A request only says who asked and when: nothing about where they are.
  assert.deepEqual(Object.keys(view.incoming[0]).sort(), ['sentAt', 'user']);
});

test('when a player does something, only their online friends get a fresh list', () => {
  const { ayush, mimi, drew, where, inbox, friends } = setup();
  friends.request(ayush, mimi.username);
  friends.respond(mimi, { userId: ayush.id, accept: true });
  friends.request(drew, mimi.username); // drew is not a friend yet
  where.online.add(ayush.id);
  where.online.add(drew.id);
  inbox.updates = [];

  where.tables.set(mimi.id, { code: 'ABCD', game: null, open: true });
  friends.activityChanged(mimi.id);
  assert.deepEqual(
    inbox.updates.map((u) => u.to),
    [ayush.id],
  );
  assert.deepEqual(inbox.lastView(ayush)!.friends[0].table, {
    code: 'ABCD',
    game: null,
    open: true,
  });

  where.online.delete(ayush.id);
  inbox.updates = [];
  friends.activityChanged(mimi.id);
  assert.deepEqual(inbox.updates, [], 'nobody online to tell');
});

test('the friends list shows online friends first, then by name', () => {
  const { ayush, mimi, drew, where, friends } = setup();
  for (const other of [mimi, drew]) {
    friends.request(ayush, other.username);
    friends.respond(other, { userId: ayush.id, accept: true });
  }
  assert.deepEqual(names(friends.list(ayush).friends), [drew.username, mimi.username]);
  where.online.add(mimi.id);
  assert.deepEqual(names(friends.list(ayush).friends), [mimi.username, drew.username]);
});
