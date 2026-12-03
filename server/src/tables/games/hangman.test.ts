import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hangmanLives, type HangmanOptions, type Seat } from '@group22/shared';
import { isWord } from './dictionary';
import { hangman, type HangmanState } from './hangman';

const ctx = { now: 0, random: () => 0 };
const live = { ...ctx, over: false };

function game(options: Partial<HangmanOptions> = {}): HangmanState {
  return hangman.create(ctx, { rounds: 1, order: 'alternate', first: 0, ...options });
}

function ok(state: HangmanState, seat: Seat, move: unknown) {
  const parsed = hangman.parseMove(move);
  assert.ok(parsed, `${JSON.stringify(move)} didn't parse`);
  const refused = hangman.move(state, seat, parsed, ctx);
  assert.equal(refused, null, `refused: ${refused?.error}`);
}

function guess(state: HangmanState, seat: Seat, letters: string) {
  for (const letter of letters) ok(state, seat, { type: 'guess', letter });
}

test('the dictionary knows real words and not nonsense', () => {
  for (const word of ['cat', 'ROUTER', 'Zebra', 'elephant']) assert.ok(isWord(word), word);
  for (const word of ['xyzzy', 'qwrtp', 'asdfgh']) assert.ok(!isWord(word), word);
});

test('shorter words allow more wrong guesses', () => {
  assert.equal(hangmanLives(3), 8);
  assert.equal(hangmanLives(6), 7);
  assert.equal(hangmanLives(8), 6);
  assert.equal(hangmanLives(12), 5);
});

test('options: defaults when missing, refused when malformed', () => {
  assert.deepEqual(hangman.parseOptions?.(undefined), {
    rounds: 1,
    order: 'alternate',
    first: 0,
  });
  assert.deepEqual(hangman.parseOptions?.({ rounds: 5, order: 'random', first: 1 }), {
    rounds: 5,
    order: 'random',
    first: 1,
  });
  for (const raw of [
    { rounds: 2, order: 'alternate', first: 0 },
    { rounds: 3, order: 'sometimes', first: 0 },
    { rounds: 3, order: 'alternate', first: 2 },
    'best of 3',
  ]) {
    assert.equal(hangman.parseOptions?.(raw), null, JSON.stringify(raw));
  }
});

test('only the picker picks, and the word must be a dictionary word of 3-12 letters', () => {
  const state = game({ first: 1 });
  assert.equal(hangman.view(state, 0, live).phase, 'picking');
  assert.equal(hangman.move(state, 0, { type: 'pick', word: 'cat' }, ctx)?.status, 409);
  for (const word of ['ab', 'abcdefghijklm', 'two words', 'r2d2', 'xyzzy']) {
    assert.equal(hangman.move(state, 1, { type: 'pick', word }, ctx)?.status, 400, word);
  }
  assert.match(hangman.move(state, 1, { type: 'pick', word: 'xyzzy' }, ctx)!.error, /dictionary/);
  ok(state, 1, { type: 'pick', word: ' Router ' });
  assert.equal(state.word, 'ROUTER');
  assert.equal(hangman.move(state, 1, { type: 'pick', word: 'cat' }, ctx)?.status, 409);
});

test('the guesser never sees the word; the picker always does', () => {
  const state = game();
  ok(state, 0, { type: 'pick', word: 'canada' });
  assert.equal(hangman.move(state, 0, { type: 'guess', letter: 'A' }, ctx)?.status, 409);
  guess(state, 1, 'a');
  const guesser = hangman.view(state, 1, live);
  assert.deepEqual(guesser.word, [null, 'A', null, 'A', null, 'A']);
  assert.equal(guesser.secret, null);
  assert.equal(guesser.lives, 7);
  assert.equal(hangman.view(state, 0, live).secret, 'CANADA');
  assert.equal(hangman.view(state, 1, { ...ctx, over: true }).secret, 'CANADA');
  assert.equal(hangman.move(state, 1, { type: 'guess', letter: 'A' }, ctx)?.status, 409);
});

test('guessing the word wins the round; running out gives it to the picker', () => {
  const solved = game();
  ok(solved, 0, { type: 'pick', word: 'cat' });
  guess(solved, 1, 'TAC');
  assert.deepEqual(hangman.outcome(solved), { winner: 1 });
  assert.equal(hangman.view(solved, 1, live).status, 'solved');

  const hanged = game();
  ok(hanged, 0, { type: 'pick', word: 'cat' });
  guess(hanged, 1, 'BDEFGHIJ'); // 8 misses for a 3-letter word
  assert.deepEqual(hangman.outcome(hanged), { winner: 0 });
  assert.equal(hangman.view(hanged, 1, live).secret, 'CAT');
});

test('best of 3, taking turns: the picker swaps and two rounds take it', () => {
  const state = game({ rounds: 3, first: 1 });
  ok(state, 1, { type: 'pick', word: 'dog' });
  guess(state, 0, 'DOG');
  assert.deepEqual(state.score, [1, 0]);

  // The word stays up for both until both press Next round.
  const reveal = hangman.view(state, 0, live);
  assert.equal(reveal.phase, 'reveal');
  assert.equal(reveal.secret, 'DOG');
  assert.equal(hangman.move(state, 1, { type: 'pick', word: 'cat' }, ctx)?.status, 409);
  ok(state, 0, { type: 'next' });
  assert.equal(hangman.move(state, 0, { type: 'next' }, ctx)?.status, 409);
  assert.deepEqual(hangman.view(state, 1, live).ready, [true, false]);
  assert.equal(state.round, 1);
  ok(state, 1, { type: 'next' });
  assert.equal(state.round, 2);
  assert.equal(state.picker, 0);
  const view = hangman.view(state, 1, live);
  assert.equal(view.phase, 'picking');
  assert.deepEqual(view.last, { round: 1, picker: 1, word: 'DOG', solved: true });
  assert.equal(hangman.outcome(state), null);

  ok(state, 0, { type: 'pick', word: 'cat' });
  guess(state, 1, 'BDEFGHIJ');
  assert.deepEqual(state.score, [2, 0]);
  assert.deepEqual(hangman.outcome(state), { winner: 0 });
  assert.equal(hangman.move(state, 1, { type: 'pick', word: 'cat' }, ctx)?.status, 409);
});

test('random order draws the picker each round', () => {
  let n = 0;
  const flip = { now: 0, random: () => (n++ % 2 ? 0.9 : 0.1) };
  const state = hangman.create(flip, { rounds: 5, order: 'random', first: 1 });
  assert.equal(state.picker, 0); // first draw 0.1, whatever `first` says
  hangman.move(state, 0, { type: 'pick', word: 'cat' }, flip);
  for (const letter of 'CAT') hangman.move(state, 1, { type: 'guess', letter }, flip);
  hangman.move(state, 0, { type: 'next' }, flip);
  hangman.move(state, 1, { type: 'next' }, flip);
  assert.equal(state.picker, 1); // second draw 0.9
});

test('Next round only works between rounds, and the last round goes straight to the end', () => {
  const state = game();
  assert.equal(hangman.move(state, 0, { type: 'next' }, ctx)?.status, 409);
  ok(state, 0, { type: 'pick', word: 'cat' });
  guess(state, 1, 'CAT');
  assert.equal(hangman.view(state, 0, live).phase, 'guessing'); // over, not 'reveal'
  assert.deepEqual(hangman.outcome(state), { winner: 1 });
});

test('malformed moves are refused', () => {
  for (const raw of [null, 'A', { type: 'guess', letter: 'AB' }, { type: 'guess', letter: '1' }]) {
    assert.equal(hangman.parseMove(raw), null);
  }
  assert.equal(hangman.parseMove({ type: 'pick', word: 5 }), null);
});
