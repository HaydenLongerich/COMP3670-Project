import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  FLEET,
  placementProblem,
  randomFleet,
  shipSquares,
  type Seat,
  type ShipPlacement,
} from '@group22/shared';
import { battleship } from './battleship';

const ctx = (random = 0.1) => ({ now: 0, random: () => random });
const live = { ...ctx(), over: false };

/** Every ship along the left edge: rows A, C, E, G and I. */
const LEFT: ShipPlacement[] = [0, 2, 4, 6, 8].map((row) => ({ row, col: 0, horizontal: true }));

/** Both fleets placed; `first` fires first. */
function started(first: Seat = 0) {
  const state = battleship.create(ctx());
  battleship.move(state, 0, { type: 'place', ships: LEFT }, ctx());
  battleship.move(state, 1, { type: 'place', ships: LEFT }, ctx(first === 0 ? 0.1 : 0.9));
  return state;
}

const fire = (state: ReturnType<typeof started>, seat: Seat, row: number, col: number) =>
  battleship.move(state, seat, { type: 'fire', row, col }, ctx());

test('ships must fit on the board without overlapping', () => {
  assert.equal(placementProblem(LEFT), null);
  const offEdge = [{ row: 0, col: 6, horizontal: true }, ...LEFT.slice(1)];
  assert.match(placementProblem(offEdge) ?? '', /Carrier doesn't fit/);
  const overlap = [LEFT[0], { row: 0, col: 2, horizontal: false }, ...LEFT.slice(2)];
  assert.match(placementProblem(overlap) ?? '', /Battleship overlaps/);

  const state = battleship.create(ctx());
  const ships = [{ row: 9, col: 9, horizontal: false }, ...LEFT.slice(1)];
  assert.equal(battleship.move(state, 0, { type: 'place', ships }, ctx())?.status, 400);
  assert.equal(state.fleets[0], null);
});

test('random placement always gives a legal fleet', () => {
  for (let i = 0; i < 200; i++) {
    const fleet = randomFleet();
    assert.equal(fleet.length, FLEET.length);
    assert.equal(placementProblem(fleet), null);
  }
});

test('nobody fires until both fleets are locked in, and a locked fleet stays put', () => {
  const state = battleship.create(ctx());
  assert.equal(fire(state, 0, 0, 0)?.status, 409);
  battleship.move(state, 0, { type: 'place', ships: LEFT }, ctx());
  assert.equal(fire(state, 0, 0, 0)?.status, 409);
  assert.equal(battleship.move(state, 0, { type: 'place', ships: LEFT }, ctx())?.status, 409);
  assert.equal(battleship.view(state, 0, live).phase, 'placing');
  assert.equal(battleship.view(state, 1, live).theirs.ready, true);
  assert.equal(battleship.view(state, 0, live).theirs.ready, false);
});

test('a random player fires first, then turns alternate, hit or miss', () => {
  assert.equal(started(0).turn, 0);
  assert.equal(started(1).turn, 1);
  const state = started(0);
  assert.equal(fire(state, 1, 5, 5)?.status, 403);
  assert.equal(fire(state, 0, 0, 0), null); // a hit still ends your turn
  assert.equal(state.turn, 1);
  assert.equal(fire(state, 1, 9, 9), null);
  assert.equal(state.turn, 0);
});

test('enemy ships stay hidden: you see your shots, and their ships only once sunk', () => {
  const state = started(0);
  fire(state, 0, 8, 0); // hits the Destroyer (I1-I2)
  let view = battleship.view(state, 0, live);
  assert.deepEqual(view.theirs.ships, []);
  assert.deepEqual(view.theirs.shots, [{ row: 8, col: 0, hit: true }]);
  assert.deepEqual(view.last, { by: 0, row: 8, col: 0, hit: true, sunk: null });
  assert.equal(view.theirs.shipsLeft, 5);

  fire(state, 1, 9, 9);
  fire(state, 0, 8, 1); // sinks it
  view = battleship.view(state, 0, live);
  assert.deepEqual(view.theirs.ships, [{ ship: 4, row: 8, col: 0, horizontal: true, sunk: true }]);
  assert.deepEqual(view.last, { by: 0, row: 8, col: 1, hit: true, sunk: 4 });
  assert.equal(view.theirs.shipsLeft, 4);

  // The other player sees their whole fleet and every shot fired at it.
  const defender = battleship.view(state, 1, live);
  assert.equal(defender.mine.ships?.length, 5);
  assert.equal(defender.mine.shipsLeft, 4);
  assert.deepEqual(
    defender.mine.shotsAt.map((shot) => shot.hit),
    [true, true],
  );
});

test('firing at the same square twice is refused (409) and you keep your turn', () => {
  const state = started(0);
  fire(state, 0, 3, 3);
  fire(state, 1, 3, 3);
  const again = fire(state, 0, 3, 3);
  assert.equal(again?.status, 409);
  assert.match(again?.error ?? '', /D4/);
  assert.equal(state.turn, 0);
});

test('sinking the whole fleet wins', () => {
  const state = started(0);
  const targets = LEFT.flatMap((placement, i) => shipSquares(placement, FLEET[i].size));
  const misses = [9, 7].flatMap((row) => Array.from({ length: 10 }, (_, col) => [row, col]));
  for (const [row, col] of targets) {
    assert.equal(battleship.outcome(state), null);
    fire(state, 0, row, col);
    const [missRow, missCol] = misses.shift()!;
    if (state.winner === null) fire(state, 1, missRow, missCol);
  }
  assert.deepEqual(battleship.outcome(state), { winner: 0 });
  assert.equal(battleship.view(state, 1, live).mine.shipsLeft, 0);
});

test('once the game is over, however it ended, the whole enemy fleet is shown', () => {
  const state = started(0);
  assert.deepEqual(battleship.view(state, 0, live).theirs.ships, []);
  const ended = battleship.view(state, 0, { ...ctx(), over: true }); // e.g. after a forfeit
  assert.equal(ended.theirs.ships.length, 5);
  assert.ok(ended.theirs.ships.every((ship) => !ship.sunk));
});

test('moves from the network are checked', () => {
  for (const raw of [
    null,
    {},
    { type: 'nuke' },
    { type: 'fire' },
    { type: 'fire', row: 10, col: 0 },
    { type: 'fire', row: 1.5, col: 0 },
    { type: 'place', ships: LEFT.slice(1) },
    { type: 'place', ships: [...LEFT.slice(1), { row: 0, col: 0 }] },
  ]) {
    assert.equal(battleship.parseMove(raw), null, JSON.stringify(raw));
  }
  assert.deepEqual(battleship.parseMove({ type: 'fire', row: 2, col: 3, extra: 1 }), {
    type: 'fire',
    row: 2,
    col: 3,
  });
  assert.deepEqual(battleship.parseMove({ type: 'place', ships: LEFT }), {
    type: 'place',
    ships: LEFT,
  });
});
