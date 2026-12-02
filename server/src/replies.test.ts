import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TableReply } from '@group22/shared';
import { RequestError, reply } from './replies';

const user = { id: '1', username: 'ayush' };

/** Run reply() and return what the browser would get back. */
function answer<T>(work: () => T): TableReply<T> {
  let got: TableReply<T> | undefined;
  const log = console.log;
  const error = console.error;
  console.log = () => {};
  console.error = () => {};
  try {
    reply(user, 'test:event', (r: TableReply<T>) => (got = r), work);
  } finally {
    console.log = log;
    console.error = error;
  }
  return got!;
}

test('success is 200 with the data', () => {
  assert.deepEqual(
    answer(() => 42),
    { ok: true, status: 200, data: 42 },
  );
});

test('a refused request keeps its status code and message', () => {
  assert.deepEqual(
    answer(() => {
      throw new RequestError(409, 'Already done.');
    }),
    { ok: false, status: 409, error: 'Already done.' },
  );
});

test('any other error is a plain 500 that hides the details', () => {
  const got = answer(() => {
    throw new Error('secret internals');
  });
  assert.equal(got.status, 500);
  assert.ok(!got.ok && !got.error.includes('secret'));
});

test('a request with no reply callback is fine', () => {
  const log = console.log;
  console.log = () => {};
  try {
    assert.doesNotThrow(() => reply(user, 'test:event', undefined, () => 1));
  } finally {
    console.log = log;
  }
});
