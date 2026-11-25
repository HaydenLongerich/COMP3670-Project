import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Seat } from '@group22/shared';
import { connect4, type Connect4State } from './connect4';

const ctx = (random = 0.1) => ({ now: 0, random: () => random });

/** A new game where seat 0 is red (moves first). */
function newGame(): Connect4State {
  return connect4.create(ctx(0.1));
}

/** Play columns in order, alternating turns. Fails the test if any move is refused. */
function play(state: Connect4State, columns: number[]) {
  for (const column of columns) {
    const refused = connect4.move(state, state.turn, { column }, ctx());
    assert.equal(refused, null, `column ${column} was refused: ${refused?.error}`);
  }
}

test('red moves first, and who is red is random', () => {
  assert.equal(connect4.create(ctx(0.1)).red, 0);
  assert.equal(connect4.create(ctx(0.9)).red, 1);
  const state = newGame();
  assert.equal(state.turn, state.red);
});

test('discs fall to the bottom and stack', () => {
  const state = newGame();
  play(state, [3, 3]);
  assert.equal(state.grid[5][3], 0);
  assert.equal(state.grid[4][3], 1);
  assert.deepEqual(state.last, { row: 4, col: 3 });
});

test('four in a row wins: horizontal, vertical and both diagonals', () => {
  const horizontal = newGame();
  play(horizontal, [0, 0, 1, 1, 2, 2, 3]);
  assert.deepEqual(connect4.outcome(horizontal), { winner: 0 });
  assert.equal(horizontal.winLine?.length, 4);

  const vertical = newGame();
  play(vertical, [0, 1, 0, 1, 0, 1, 0]);
  assert.deepEqual(connect4.outcome(vertical), { winner: 0 });

  const diagonal = newGame(); // red builds / from (5,0) to (2,3)
  play(diagonal, [0, 1, 1, 2, 2, 3, 2, 3, 3, 6, 3]);
  assert.deepEqual(connect4.outcome(diagonal), { winner: 0 });

  const antiDiagonal = newGame(); // red builds \ from (2,0) to (5,3)
  play(antiDiagonal, [3, 2, 2, 1, 1, 0, 1, 0, 0, 6, 0]);
  assert.deepEqual(connect4.outcome(antiDiagonal), { winner: 0 });
});

test('moving out of turn is 403, a full column is 409', () => {
  const state = newGame();
  assert.equal(connect4.move(state, 1, { column: 0 }, ctx())?.status, 403);
  play(state, [0, 0, 0, 0, 0, 0]);
  assert.equal(connect4.move(state, state.turn, { column: 0 }, ctx())?.status, 409);
});

test('a full board with no four in a row is a draw', () => {
  const state = newGame();
  // A known drawn position (A = seat 0, B = seat 1) with only the top-right cell empty.
  const rows = ['AABBAA.', 'BBAABBA', 'AABBAAB', 'BBAABBA', 'AABBAAB', 'BBAABBA'];
  state.grid = rows.map((row) => [...row].map((ch) => (ch === '.' ? null : ch === 'A' ? 0 : 1)));
  state.turn = 1;
  play(state, [6]);
  assert.equal(state.winner, null);
  assert.deepEqual(connect4.outcome(state), { winner: null });
});

test('bad moves are rejected before they reach the rules', () => {
  for (const raw of [null, {}, { column: -1 }, { column: 7 }, { column: 2.5 }, { column: '3' }]) {
    assert.equal(connect4.parseMove(raw), null, JSON.stringify(raw));
  }
  assert.deepEqual(connect4.parseMove({ column: 6 }), { column: 6 });
});

test('the view is a copy, so a player can never change the real board', () => {
  const state = newGame();
  const view = connect4.view(state, 0 as Seat, { ...ctx(), over: false });
  view.grid[5][0] = 1;
  assert.equal(state.grid[5][0], null);
});
