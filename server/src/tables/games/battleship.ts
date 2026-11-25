// Battleship with Adam's rules: each player places five ships, then they take turns firing
// one shot each, hit or miss. Sink the whole enemy fleet to win.
// Where the ships are is the hidden information: it stays on the server. Each player is only
// told their own fleet, where their shots landed, and which enemy ships have sunk. The rest
// of the enemy fleet is only sent once the game is over.
import {
  BATTLESHIP_SIZE,
  FLEET,
  placementProblem,
  shipSquares,
  squareName,
  type BattleshipMove,
  type BattleshipView,
  type Seat,
  type ShipPlacement,
  type ShipView,
  type Shot,
} from '@group22/shared';
import {
  badMove,
  conflict,
  isIntIn,
  isRecord,
  notYourTurn,
  otherSeat,
  randomSeat,
  type GameEngine,
} from '../engine';

interface PlacedShip {
  ship: number;
  placement: ShipPlacement;
  /** Squares as row * 10 + col. */
  squares: number[];
}

export interface BattleshipState {
  fleets: [PlacedShip[] | null, PlacedShip[] | null];
  /** The squares each seat has fired at (in the other player's sea), as row * 10 + col. */
  shots: [number[], number[]];
  /** null while placing. Decided at random once both fleets are locked in. */
  turn: Seat | null;
  last: BattleshipView['last'];
  winner: Seat | null;
}

const square = (row: number, col: number) => row * BATTLESHIP_SIZE + col;

function place(placements: ShipPlacement[]): PlacedShip[] {
  return placements.map((placement, ship) => ({
    ship,
    placement,
    squares: shipSquares(placement, FLEET[ship].size).map(([row, col]) => square(row, col)),
  }));
}

const isSunk = (ship: PlacedShip, shotsAtIt: number[]) =>
  ship.squares.every((sq) => shotsAtIt.includes(sq));

const shipsLeft = (fleet: PlacedShip[] | null, shotsAtIt: number[]) =>
  fleet ? fleet.filter((ship) => !isSunk(ship, shotsAtIt)).length : FLEET.length;

function shipView(ship: PlacedShip, shotsAtIt: number[]): ShipView {
  return { ship: ship.ship, ...ship.placement, sunk: isSunk(ship, shotsAtIt) };
}

function shotViews(shots: number[], fleet: PlacedShip[] | null): Shot[] {
  return shots.map((sq) => ({
    row: Math.floor(sq / BATTLESHIP_SIZE),
    col: sq % BATTLESHIP_SIZE,
    hit: !!fleet?.some((ship) => ship.squares.includes(sq)),
  }));
}

function parsePlacement(raw: unknown): ShipPlacement | null {
  if (!isRecord(raw) || typeof raw.horizontal !== 'boolean') return null;
  const last = BATTLESHIP_SIZE - 1;
  if (!isIntIn(raw.row, 0, last) || !isIntIn(raw.col, 0, last)) return null;
  return { row: raw.row, col: raw.col, horizontal: raw.horizontal };
}

export const battleship: GameEngine<BattleshipState, BattleshipMove, BattleshipView> = {
  create() {
    return { fleets: [null, null], shots: [[], []], turn: null, last: null, winner: null };
  },

  parseMove(raw) {
    if (!isRecord(raw)) return null;
    if (raw.type === 'place') {
      if (!Array.isArray(raw.ships) || raw.ships.length !== FLEET.length) return null;
      const ships = raw.ships.map(parsePlacement);
      return ships.every((ship): ship is ShipPlacement => ship !== null)
        ? { type: 'place', ships }
        : null;
    }
    if (raw.type === 'fire') {
      const last = BATTLESHIP_SIZE - 1;
      if (!isIntIn(raw.row, 0, last) || !isIntIn(raw.col, 0, last)) return null;
      return { type: 'fire', row: raw.row, col: raw.col };
    }
    return null;
  },

  move(state, seat, move, ctx) {
    const them = otherSeat(seat);

    if (move.type === 'place') {
      if (state.fleets[seat]) return conflict('Your fleet is already locked in.');
      const problem = placementProblem(move.ships);
      if (problem) return badMove(problem);
      state.fleets[seat] = place(move.ships);
      // Both ready: the battle starts and a random player fires first.
      if (state.fleets[them]) state.turn = randomSeat(ctx.random);
      return null;
    }

    if (state.turn === null) {
      return conflict(
        state.fleets[seat] ? 'Wait until both fleets are locked in.' : 'Place your ships first.',
      );
    }
    if (state.turn !== seat) return notYourTurn();
    const sq = square(move.row, move.col);
    const myShots = state.shots[seat];
    if (myShots.includes(sq))
      return conflict(`You already fired at ${squareName(move.row, move.col)}.`);

    myShots.push(sq);
    const enemyFleet = state.fleets[them]!;
    const hitShip = enemyFleet.find((ship) => ship.squares.includes(sq));
    state.last = {
      by: seat,
      row: move.row,
      col: move.col,
      hit: !!hitShip,
      sunk: hitShip && isSunk(hitShip, myShots) ? hitShip.ship : null,
    };
    if (enemyFleet.every((ship) => isSunk(ship, myShots))) state.winner = seat;
    else state.turn = them; // one shot per turn, hit or miss (Adam's rule)
    return null;
  },

  view(state, seat, ctx) {
    const them = otherSeat(seat);
    const myFleet = state.fleets[seat];
    const theirFleet = state.fleets[them];
    const shotsAtMe = state.shots[them];
    const myShots = state.shots[seat];
    const over = ctx.over || state.winner !== null;
    return {
      phase: state.turn === null ? 'placing' : 'battle',
      turn: state.turn,
      mine: {
        ships: myFleet ? myFleet.map((ship) => shipView(ship, shotsAtMe)) : null,
        shotsAt: shotViews(shotsAtMe, myFleet),
        shipsLeft: shipsLeft(myFleet, shotsAtMe),
      },
      theirs: {
        ready: theirFleet !== null,
        shots: shotViews(myShots, theirFleet),
        // Only sunk ships, until the game is over.
        ships: (theirFleet ?? [])
          .map((ship) => shipView(ship, myShots))
          .filter((ship) => over || ship.sunk),
        shipsLeft: shipsLeft(theirFleet, myShots),
      },
      last: state.last,
    };
  },

  outcome(state) {
    return state.winner === null ? null : { winner: state.winner };
  },
};
