import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HANGMAN_LIVES, type Seat } from '@group22/shared';
import { WORDS, hangman, type HangmanState } from './hangman';

const ctx = { now: 0, random: () => 0 };
const live = { ...ctx, over: false };

/** A game with a chosen word. */
function game(word = 'CANADA'): HangmanState {
  const state = hangman.create(ctx);
  state.word = word;
  return state;
}

function guess(state: HangmanState, seat: Seat, letters: string) {
  for (const letter of letters) {
    const refused = hangman.move(state, seat, { letter }, ctx);
    assert.equal(refused, null, `${letter} was refused: ${refused?.error}`);
  }
}

test('every word is plain capital letters with a category', () => {
  for (const { word, category } of WORDS) {
    assert.match(word, /^[A-Z]+$/);
    assert.ok(category);
  }
});

test('both players get the same word, but only see their own letters', () => {
  const state = game('CANADA');
  guess(state, 0, 'A');
  const mine = hangman.view(state, 0, live);
  const theirs = hangman.view(state, 1, live);
  assert.deepEqual(mine.word, [null, 'A', null, 'A', null, 'A']);
  assert.deepEqual(theirs.word, [null, null, null, null, null, null]);
  assert.equal(theirs.opponent.found, 3); // just a count, not the letters
});

test('the word stays secret until the game is over', () => {
  const state = game('PIZZA');
  assert.equal(hangman.view(state, 0, live).answer, null);
  guess(state, 0, 'PIZA');
  assert.equal(hangman.view(state, 1, live).answer, 'PIZZA');
});

test('the word is shown when the game ends some other way (a forfeit)', () => {
  const state = game('PIZZA');
  guess(state, 0, 'P');
  assert.equal(hangman.view(state, 1, { ...ctx, over: true }).answer, 'PIZZA');
});

test('first to uncover the whole word wins', () => {
  const state = game('PIZZA');
  guess(state, 1, 'PI');
  guess(state, 0, 'PIZA');
  assert.deepEqual(hangman.outcome(state), { winner: 0 });
});

test('six wrong guesses and you are out, but the other player can still win', () => {
  const state = game('PIZZA');
  guess(state, 0, 'QWERTY'.slice(0, HANGMAN_LIVES));
  assert.equal(hangman.view(state, 0, live).status, 'out');
  assert.equal(hangman.move(state, 0, { letter: 'P' }, ctx)?.status, 409);
  assert.equal(hangman.outcome(state), null); // not over: seat 1 is still guessing
  guess(state, 1, 'PIZA');
  assert.deepEqual(hangman.outcome(state), { winner: 1 });
});

test('both out is a draw', () => {
  const state = game('PIZZA');
  guess(state, 0, 'BCDEFG');
  guess(state, 1, 'BCDEFG');
  assert.deepEqual(hangman.outcome(state), { winner: null });
});

test('guessing the same letter twice is refused (409) and costs nothing', () => {
  const state = game('CANADA');
  guess(state, 0, 'X');
  assert.equal(hangman.move(state, 0, { letter: 'X' }, ctx)?.status, 409);
  assert.equal(state.players[0].mistakes, 1);
});

test('letters are checked: one A-Z letter, lower case is fine', () => {
  for (const raw of [
    null,
    {},
    { letter: '' },
    { letter: 'AB' },
    { letter: '1' },
    { letter: 'é' },
  ]) {
    assert.equal(hangman.parseMove(raw), null, JSON.stringify(raw));
  }
  assert.deepEqual(hangman.parseMove({ letter: 'q' }), { letter: 'Q' });
});
