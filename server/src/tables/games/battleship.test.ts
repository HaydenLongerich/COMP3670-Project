import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BATTLESHIP_SIZES,
  battleshipRules,
  placementProblem,
  randomFleet,
  shipOutline,
  shipSquares,
  type Seat,
  type ShipPlacement,
} from '@group22/shared';
import { battleship } from './battleship';

const ctx = (random = 0.1) => ({ now: 0, random: () => random });
const live = { ...ctx(), over: false };
const MEDIUM = battleshipRules({ size: 'medium', smallShips: false });

/** Every ship along the left edge: rows A, C, E, G and I (a row of sea between each). */
const LEFT: ShipPlacement[] = [0, 2, 4, 6, 8].map((row) => ({ row, col: 0, horizontal: true }));

/** Both fleets placed (default options: medium, no small ships); `first` fires first. */
function started(first: Seat = 0) {
  const state = battleship.create(ctx());
  battleship.move(state, 0, { type: 'place', ships: LEFT }, ctx());
  battleship.move(state, 1, { type: 'place', ships: LEFT }, ctx(first === 0 ? 0.1 : 0.9));
  return state;
}

const fire = (state: ReturnType<typeof started>, seat: Seat, row: number, col: number) =>
  battleship.move(state, seat, { type: 'fire', row, col }, ctx());

test('ships must fit on the board without overlapping', () => {
  assert.equal(placementProblem(LEFT, MEDIUM), null);
  const offEdge = [{ row: 0, col: 6, horizontal: true }, ...LEFT.slice(1)];
  assert.match(placementProblem(offEdge, MEDIUM) ?? '', /Carrier doesn't fit/);
  const overlap = [LEFT[0], { row: 0, col: 2, horizontal: false }, ...LEFT.slice(2)];
  assert.match(placementProblem(overlap, MEDIUM) ?? '', /Battleship overlaps/);

  const state = battleship.create(ctx());
  const ships = [{ row: 9, col: 9, horizontal: false }, ...LEFT.slice(1)];
  assert.equal(battleship.move(state, 0, { type: 'place', ships }, ctx())?.status, 400);
  assert.equal(state.fleets[0], null);
});

test('ships need a square of sea between them, corners included', () => {
  // Side by side (rows A and B) and corner to corner (A1-E1 and B6) both touch.
  const sideBySide = [LEFT[0], { row: 1, col: 0, horizontal: true }, ...LEFT.slice(2)];
  assert.match(placementProblem(sideBySide, MEDIUM) ?? '', /Battleship is touching/);
  const corner = [LEFT[0], { row: 1, col: 5, horizontal: false }, ...LEFT.slice(2)];
  assert.match(placementProblem(corner, MEDIUM) ?? '', /touching/);
  // One square further away is fine.
  const apart = [LEFT[0], { row: 0, col: 6, horizontal: true }, ...LEFT.slice(2)];
  assert.equal(placementProblem(apart, MEDIUM), null);

  const state = battleship.create(ctx());
  assert.equal(battleship.move(state, 0, { type: 'place', ships: sideBySide }, ctx())?.status, 400);
});

test("a ship's outline is the ring of squares around it, clipped to the board", () => {
  // A one-square ship in the corner: 3 neighbours. In the middle: 8.
  assert.equal(shipOutline({ row: 0, col: 0, horizontal: true }, 1, 10).length, 3);
  assert.equal(shipOutline({ row: 5, col: 5, horizontal: true }, 1, 10).length, 8);
  // A 3-long ship in open sea: 5 x 3 box minus its own 3 squares.
  assert.equal(shipOutline({ row: 4, col: 4, horizontal: false }, 3, 10).length, 12);
});

test('random placement always gives a legal fleet, for every setup', () => {
  for (const size of BATTLESHIP_SIZES) {
    for (const smallShips of [false, true]) {
      const rules = battleshipRules({ size, smallShips });
      for (let i = 0; i < 50; i++) {
        const fleet = randomFleet(rules);
        assert.equal(fleet.length, rules.fleet.length);
        assert.equal(placementProblem(fleet, rules), null);
      }
    }
  }
});

test('board size and small ships change the board and the fleet', () => {
  assert.deepEqual(
    BATTLESHIP_SIZES.map((size) => battleshipRules({ size, smallShips: false }).size),
    [8, 10, 12],
  );
  const large = battleshipRules({ size: 'large', smallShips: true });
  assert.equal(large.fleet.filter((ship) => ship.size === 1).length, 4);
  assert.equal(MEDIUM.fleet.filter((ship) => ship.size === 1).length, 0);

  const state = battleship.create(ctx(), { size: 'large', smallShips: true });
  assert.deepEqual(battleship.view(state, 0, live).options, { size: 'large', smallShips: true });
  // A medium fleet isn't the whole large fleet.
  assert.equal(battleship.move(state, 0, { type: 'place', ships: LEFT }, ctx())?.status, 400);
  const fleet = randomFleet(large);
  assert.equal(battleship.move(state, 0, { type: 'place', ships: fleet }, ctx()), null);
  // Squares past the medium board exist on a large one.
  battleship.move(state, 1, { type: 'place', ships: randomFleet(large) }, ctx(0.1));
  assert.equal(battleship.move(state, 0, { type: 'fire', row: 11, col: 11 }, ctx()), null);
});

test('setup options from the network are checked', () => {
  assert.deepEqual(battleship.parseOptions!(undefined), { size: 'medium', smallShips: false });
  assert.deepEqual(battleship.parseOptions!({ size: 'small', smallShips: true }), {
    size: 'small',
    smallShips: true,
  });
  for (const raw of [null, 'large', { size: 'huge', smallShips: false }, { size: 'small' }]) {
    assert.equal(battleship.parseOptions!(raw), null, JSON.stringify(raw));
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

test('a random player fires first; a hit fires again, a miss passes the turn', () => {
  assert.equal(started(0).turn, 0);
  assert.equal(started(1).turn, 1);
  const state = started(0);
  assert.equal(fire(state, 1, 5, 5)?.status, 403);
  assert.equal(fire(state, 0, 0, 0), null); // hit: still your turn
  assert.equal(state.turn, 0);
  assert.equal(fire(state, 0, 0, 1), null); // hit again
  assert.equal(state.turn, 0);
  assert.equal(fire(state, 0, 9, 9), null); // miss
  assert.equal(state.turn, 1);
  assert.equal(fire(state, 1, 9, 9), null); // miss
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

  fire(state, 0, 8, 1); // a hit fires again: this one sinks it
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
  fire(state, 0, 3, 3); // miss
  fire(state, 1, 3, 3); // miss
  const again = fire(state, 0, 3, 3);
  assert.equal(again?.status, 409);
  assert.match(again?.error ?? '', /D4/);
  assert.equal(state.turn, 0);
});

const fleetTargets = LEFT.flatMap((placement, i) => shipSquares(placement, MEDIUM.fleet[i].size));

test('when the starting player sinks the fleet, the other player can fire until a miss', () => {
  const state = started(0);
  for (const [row, col] of fleetTargets) {
    assert.equal(fire(state, 0, row, col), null);
  }

  assert.equal(battleship.outcome(state), null);
  assert.equal(battleship.view(state, 0, live).finalTurn, true);
  const reply = battleship.view(state, 1, live);
  assert.equal(reply.finalTurn, true);
  assert.equal(reply.turn, 1);
  assert.equal(reply.mine.shipsLeft, 0);
  assert.deepEqual(reply.theirs.ships, []);
  assert.equal(fire(state, 0, 9, 9)?.status, 403);

  assert.equal(fire(state, 1, 0, 0), null);
  assert.equal(state.turn, 1);
  assert.equal(battleship.outcome(state), null);
  assert.equal(fire(state, 1, 0, 0)?.status, 409);
  assert.equal(battleship.outcome(state), null);
  assert.equal(fire(state, 1, 9, 9), null);
  assert.deepEqual(battleship.outcome(state), { winner: 0 });
  assert.equal(battleship.view(state, 1, live).finalTurn, false);
});

test('sinking both fleets results in a draw even when seat 1 fires first', () => {
  const state = started(1);
  const lastTarget = fleetTargets.at(-1)!;

  for (const [row, col] of fleetTargets.slice(0, -1)) {
    assert.equal(fire(state, 1, row, col), null);
  }
  assert.equal(fire(state, 1, 9, 9), null);
  for (const [row, col] of fleetTargets.slice(0, -1)) {
    assert.equal(fire(state, 0, row, col), null);
  }
  assert.equal(fire(state, 0, 9, 9), null);

  assert.equal(fire(state, 1, ...lastTarget), null);
  assert.equal(battleship.outcome(state), null);
  assert.equal(battleship.view(state, 0, live).finalTurn, true);
  assert.equal(fire(state, 0, ...lastTarget), null);
  assert.deepEqual(battleship.outcome(state), { winner: null });
  assert.equal(battleship.view(state, 0, live).finalTurn, false);
  assert.equal(fire(state, 0, 9, 8)?.status, 409);
});

test('the second player wins immediately if they sink the fleet first', () => {
  const state = started(0);
  assert.equal(fire(state, 0, 9, 9), null);
  for (const [row, col] of fleetTargets) {
    assert.equal(fire(state, 1, row, col), null);
  }

  assert.deepEqual(battleship.outcome(state), { winner: 1 });
  assert.equal(battleship.view(state, 0, live).finalTurn, false);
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
    { type: 'fire', row: -1, col: 0 },
    { type: 'fire', row: 1.5, col: 0 },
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
  // Off a medium board: well formed, but refused when fired.
  const state = started(0);
  assert.equal(fire(state, 0, 10, 0)?.status, 400);
  // Too few ships: refused when placed.
  const fresh = battleship.create(ctx());
  const few = battleship.move(fresh, 0, { type: 'place', ships: LEFT.slice(1) }, ctx());
  assert.equal(few?.status, 400);
});
