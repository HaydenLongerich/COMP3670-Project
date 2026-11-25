import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LINES, ticTacToe, type TicTacToeState } from './tictactoe';

const ctx = (random = 0.1) => ({ now: 0, random: () => random });

/** A new game where seat 0 is X (moves first). */
const newGame = (): TicTacToeState => ticTacToe.create(ctx(0.1));

/** Play squares in order, alternating turns. Fails the test if any move is refused. */
function play(state: TicTacToeState, squares: number[]) {
  for (const square of squares) {
    const refused = ticTacToe.move(state, state.turn, { square }, ctx());
    assert.equal(refused, null, `square ${square} was refused: ${refused?.error}`);
  }
}

test('X moves first, and who is X is random', () => {
  assert.equal(ticTacToe.create(ctx(0.1)).x, 0);
  assert.equal(ticTacToe.create(ctx(0.9)).x, 1);
  const state = newGame();
  assert.equal(state.turn, state.x);
});

test('every row, column and diagonal wins', () => {
  for (const line of LINES) {
    const state = newGame();
    // X takes the line; O plays the first squares not on it.
    const others = [0, 1, 2, 3, 4, 5, 6, 7, 8].filter((sq) => !line.includes(sq));
    play(state, [line[0], others[0], line[1], others[1], line[2]]);
    assert.deepEqual(ticTacToe.outcome(state), { winner: 0 }, `line ${line}`);
    assert.deepEqual(state.winLine, line);
  }
});

test('a full board with no line is a draw', () => {
  const state = newGame();
  // X O X / X O O / O X X
  play(state, [0, 1, 2, 4, 3, 5, 7, 6, 8]);
  assert.equal(state.winner, null);
  assert.deepEqual(ticTacToe.outcome(state), { winner: null });
});

test('moving out of turn is 403, a taken square is 409', () => {
  const state = newGame();
  assert.equal(ticTacToe.move(state, 1, { square: 0 }, ctx())?.status, 403);
  play(state, [4]);
  assert.equal(ticTacToe.move(state, state.turn, { square: 4 }, ctx())?.status, 409);
});

test('bad moves are rejected before they reach the rules', () => {
  for (const raw of [null, {}, { square: -1 }, { square: 9 }, { square: 1.5 }, { square: '4' }]) {
    assert.equal(ticTacToe.parseMove(raw), null, JSON.stringify(raw));
  }
  assert.deepEqual(ticTacToe.parseMove({ square: 8 }), { square: 8 });
});
