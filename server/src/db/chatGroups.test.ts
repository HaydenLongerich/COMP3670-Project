import '../friends/memory-db';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRoom, createUser, getRecentMessages, isRoomMember, saveMessage } from '.';
import { acceptRequest, addRequest } from '../friends/store';
import { changeChatGroup, getChatGroup } from './chatGroups';

const owner = createUser('group-owner', 'hash')!;
const admin = createUser('group-admin', 'hash')!;
const member = createUser('group-member', 'hash')!;
const friend = createUser('group-friend', 'hash')!;

function createGroup() {
  return createRoom({
    type: 'group',
    name: 'Game night',
    createdBy: owner.id,
    memberIds: [admin.id, member.id],
  });
}

test('only the owner appoints admins, and revoked admins lose management access', () => {
  const roomId = createGroup();
  assert.throws(() => getChatGroup(roomId, friend.id), { status: 404 });
  assert.throws(
    () => changeChatGroup(roomId, admin.id, { action: 'rename', name: 'Weekly games' }),
    { status: 403 },
  );
  assert.throws(
    () => changeChatGroup(roomId, member.id, { action: 'role', userId: member.id, role: 'admin' }),
    { status: 403 },
  );
  changeChatGroup(roomId, owner.id, { action: 'role', userId: admin.id, role: 'admin' });
  changeChatGroup(roomId, admin.id, { action: 'rename', name: 'Weekly games' });
  assert.equal(getChatGroup(roomId, member.id).name, 'Weekly games');
  assert.equal(
    getChatGroup(roomId, member.id).members.find((user) => user.id === admin.id)?.role,
    'admin',
  );
  assert.throws(
    () => changeChatGroup(roomId, admin.id, { action: 'role', userId: member.id, role: 'admin' }),
    { status: 403 },
  );
  changeChatGroup(roomId, owner.id, { action: 'role', userId: admin.id, role: 'member' });
  assert.throws(() => changeChatGroup(roomId, admin.id, { action: 'rename', name: 'New name' }), {
    status: 403,
  });
});

test('admins can add accepted friends and remove members, while the owner is protected', () => {
  const roomId = createGroup();
  changeChatGroup(roomId, owner.id, { action: 'role', userId: admin.id, role: 'admin' });
  assert.throws(() => changeChatGroup(roomId, admin.id, { action: 'add', userId: friend.id }), {
    status: 403,
  });
  addRequest(admin.id, friend.id);
  acceptRequest(admin.id, friend.id);
  assert.ok(
    changeChatGroup(roomId, admin.id, { action: 'add', userId: friend.id }).includes(friend.id),
  );
  assert.throws(() => changeChatGroup(roomId, admin.id, { action: 'remove', userId: owner.id }), {
    status: 403,
  });
  assert.throws(() => changeChatGroup(roomId, owner.id, { action: 'remove', userId: owner.id }), {
    status: 403,
  });
  assert.ok(
    changeChatGroup(roomId, admin.id, { action: 'remove', userId: member.id }).includes(member.id),
  );
  assert.equal(isRoomMember(roomId, member.id), false);
  changeChatGroup(roomId, friend.id, { action: 'remove', userId: friend.id });
  assert.equal(isRoomMember(roomId, friend.id), false);
});

test('deletion is owner-only and clears the group history without reusing its ID', () => {
  const roomId = createGroup();
  saveMessage(roomId, member.id, 'Hello!');
  changeChatGroup(roomId, owner.id, { action: 'role', userId: admin.id, role: 'admin' });
  assert.throws(() => changeChatGroup(roomId, admin.id, { action: 'delete' }), { status: 403 });
  assert.equal(getRecentMessages(roomId).length, 1);
  assert.deepEqual(
    new Set(changeChatGroup(roomId, owner.id, { action: 'delete' })),
    new Set([owner.id, admin.id, member.id]),
  );
  assert.deepEqual(getRecentMessages(roomId), []);
  assert.throws(() => getChatGroup(roomId, owner.id), { status: 404 });
  assert.notEqual(createGroup(), roomId);
});
