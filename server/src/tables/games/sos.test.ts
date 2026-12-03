import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sosLinesThrough, type Seat, type SosLetter, type SosOptions } from '@group22/shared';
import { sos, type SosState } from './sos';

const ctx = { now: 0, random: () => 0 }; // seat 0 goes first
const live = { ...ctx, over: false };

function game(options: Partial<SosOptions> = {}): SosState {
  return sos.create(ctx, { size: 'small', mode: 'most', bonus: true, ...options });
}

/** Play moves like "S@0" (letter @ square), checking each is accepted. */
function play(state: SosState, seat: Seat, ...moves: string[]) {
  for (const text of moves) {
    const [letter, square] = text.split('@');
    const move = sos.parseMove({ square: Number(square), letter });
    assert.ok(move, `${text} didn't parse`);
    const refused = sos.move(state, seat, move, ctx);
    assert.equal(refused, null, `${text} refused: ${refused?.error}`);
  }
}

test('options: defaults when missing, refused when malformed', () => {
  assert.deepEqual(sos.parseOptions?.(undefined), { size: 'medium', mode: 'most', bonus: true });
  for (const raw of [
    { size: 'huge', mode: 'most', bonus: true },
    { size: 'small', mode: 'fastest', bonus: true },
    { size: 'small', mode: 'most', bonus: 'yes' },
    7,
  ]) {
    assert.equal(sos.parseOptions?.(raw), null, JSON.stringify(raw));
  }
  assert.equal(game({ size: 'large' }).board.length, 81);
});

test('SOS lines are found across, down and both diagonals, with the new letter anywhere', () => {
  const n = 5;
  const board = (letters: Record<number, SosLetter>) => {
    const b = Array<SosLetter | null>(n * n).fill(null);
    for (const [i, l] of Object.entries(letters)) b[Number(i)] = l;
    return b;
  };
  assert.deepEqual(sosLinesThrough(board({ 0: 'S', 1: 'O', 2: 'S' }), n, 2), [[0, 1, 2]]);
  assert.deepEqual(sosLinesThrough(board({ 0: 'S', 1: 'O', 2: 'S' }), n, 1), [[0, 1, 2]]);
  assert.deepEqual(sosLinesThrough(board({ 0: 'S', 5: 'O', 10: 'S' }), n, 0), [[0, 5, 10]]);
  assert.deepEqual(sosLinesThrough(board({ 0: 'S', 6: 'O', 12: 'S' }), n, 12), [[0, 6, 12]]);
  assert.deepEqual(sosLinesThrough(board({ 4: 'S', 8: 'O', 12: 'S' }), n, 8), [[4, 8, 12]]);
  // No wrapping from the end of one row to the next.
  assert.deepEqual(sosLinesThrough(board({ 3: 'S', 4: 'O', 5: 'S' }), n, 5), []);
  // One O in the middle of a cross makes two at once.
  const cross = board({ 6: 'S', 7: 'O', 8: 'S', 2: 'S', 12: 'S' });
  assert.equal(sosLinesThrough(cross, n, 7).length, 2);
});

test('turns: an SOS earns another go (with the bonus on), anything else passes the turn', () => {
  const state = game();
  play(state, 0, 'S@0');
  assert.equal(sos.move(state, 0, { square: 1, letter: 'O' }, ctx)?.status, 403);
  play(state, 1, 'O@1');
  play(state, 0, 'S@2'); // makes S-O-S
  assert.deepEqual(state.score, [1, 0]);
  assert.equal(state.turn, 0);
  assert.deepEqual(sos.view(state, 1, live).lines, [{ cells: [0, 1, 2], seat: 0 }]);
  assert.equal(sos.move(state, 0, { square: 2, letter: 'S' }, ctx)?.status, 409);
  assert.equal(sos.move(state, 0, { square: 25, letter: 'S' }, ctx)?.status, 409);
});

test('with the bonus off, the turn passes even after an SOS', () => {
  const state = game({ bonus: false });
  play(state, 0, 'S@0');
  play(state, 1, 'O@1');
  play(state, 0, 'S@2');
  assert.equal(state.turn, 1);
});

test('first SOS wins mode ends at the first SOS', () => {
  const state = game({ mode: 'first' });
  play(state, 0, 'S@0');
  play(state, 1, 'O@1');
  assert.equal(sos.outcome(state), null);
  play(state, 0, 'S@2');
  assert.deepEqual(sos.outcome(state), { winner: 0 });
  assert.equal(sos.move(state, 1, { square: 3, letter: 'S' }, ctx)?.status, 409);
});

test('most SOSs wins once the grid is full; equal scores are a draw', () => {
  // Fill a 5x5 grid with O only: no SOS anywhere, so it ends in a draw.
  const state = game();
  for (let square = 0; square < 25; square++) play(state, state.turn, `O@${square}`);
  assert.deepEqual(sos.outcome(state), { winner: null });

  const won = game();
  play(won, 0, 'S@0');
  play(won, 1, 'O@1');
  play(won, 0, 'S@2'); // 1-0, seat 0 goes again
  for (let square = 3; square < 25; square++) play(won, won.turn, `O@${square}`);
  assert.deepEqual(won.score, [1, 0]);
  assert.deepEqual(sos.outcome(won), { winner: 0 });
});

test('malformed moves are refused', () => {
  for (const raw of [
    null,
    { square: 1 },
    { square: 1, letter: 's' },
    { square: -1, letter: 'S' },
  ]) {
    assert.equal(sos.parseMove(raw), null, JSON.stringify(raw));
  }
});
