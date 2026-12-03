import '../friends/memory-db';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRoom, createUser, listRoomsForUser, markRead, saveMessage } from '.';

const ana = createUser('reads-ana', 'hash')!;
const ben = createUser('reads-ben', 'hash')!;

const unreadIn = (userId: string, roomId: string) =>
  listRoomsForUser(userId).find((room) => room.id === roomId)?.unread;

test('messages from others are unread until you read the chat; your own never are', () => {
  const roomId = createRoom({
    type: 'group',
    name: 'Reads',
    createdBy: ana.id,
    memberIds: [ben.id],
  });
  assert.equal(unreadIn(ben.id, roomId), 0);

  saveMessage(roomId, ana.id, 'one');
  saveMessage(roomId, ana.id, 'two');
  assert.equal(unreadIn(ben.id, roomId), 2);
  assert.equal(unreadIn(ana.id, roomId), 0, 'your own messages are read');

  markRead(roomId, ben.id);
  assert.equal(unreadIn(ben.id, roomId), 0);

  saveMessage(roomId, ben.id, 'reply');
  assert.equal(unreadIn(ana.id, roomId), 1);
  assert.equal(unreadIn(ben.id, roomId), 0);
});

test('marking read only moves forward, and strangers to the chat are ignored', () => {
  const roomId = createRoom({
    type: 'group',
    name: 'Reads 2',
    createdBy: ana.id,
    memberIds: [ben.id],
  });
  const first = saveMessage(roomId, ana.id, 'first');
  saveMessage(roomId, ana.id, 'second');
  markRead(roomId, ben.id);
  markRead(roomId, ben.id, first.id); // an older id doesn't make "second" unread again
  assert.equal(unreadIn(ben.id, roomId), 0);

  const stranger = createUser('reads-stranger', 'hash')!;
  markRead(roomId, stranger.id); // not a member: nothing is stored, nothing throws
  assert.equal(unreadIn(stranger.id, roomId), undefined);
});
