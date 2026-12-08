// Battleship: each player places their fleet, then they take turns firing. A hit lets you
// fire again; a miss passes the turn. Sink the whole enemy fleet to win.
// The board size and whether there are one-square ships are chosen when the game is
// proposed (BattleshipOptions); ships can't touch, not even at the corners.
// Where the ships are is the hidden information: it stays on the server. Each player is only
// told their own fleet, where their shots landed, and which enemy ships have sunk. The rest
// of the enemy fleet is only sent once the game is over.
import {
  DEFAULT_BATTLESHIP_OPTIONS,
  battleshipRules,
  parseBattleshipOptions,
  placementProblem,
  shipSquares,
  squareName,
  type BattleshipMove,
  type BattleshipOptions,
  type BattleshipRules,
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
  /** Squares as row * size + col. */
  squares: number[];
}

export interface BattleshipState {
  options: BattleshipOptions;
  rules: BattleshipRules;
  fleets: [PlacedShip[] | null, PlacedShip[] | null];
  /** The squares each seat has fired at (in the other player's sea), as row * size + col. */
  shots: [number[], number[]];
  /** null while placing. Decided at random once both fleets are locked in. */
  turn: Seat | null;
  first: Seat | null;
  finalTurn: boolean;
  last: BattleshipView['last'];
  result: { winner: Seat | null } | null;
}

const square = (rules: BattleshipRules, row: number, col: number) => row * rules.size + col;

function place(rules: BattleshipRules, placements: ShipPlacement[]): PlacedShip[] {
  return placements.map((placement, ship) => ({
    ship,
    placement,
    squares: shipSquares(placement, rules.fleet[ship].size).map(([row, col]) =>
      square(rules, row, col),
    ),
  }));
}

const isSunk = (ship: PlacedShip, shotsAtIt: number[]) =>
  ship.squares.every((sq) => shotsAtIt.includes(sq));

const shipsLeft = (rules: BattleshipRules, fleet: PlacedShip[] | null, shotsAtIt: number[]) =>
  fleet ? fleet.filter((ship) => !isSunk(ship, shotsAtIt)).length : rules.fleet.length;

function shipView(ship: PlacedShip, shotsAtIt: number[]): ShipView {
  return { ship: ship.ship, ...ship.placement, sunk: isSunk(ship, shotsAtIt) };
}

function shotViews(rules: BattleshipRules, shots: number[], fleet: PlacedShip[] | null): Shot[] {
  return shots.map((sq) => ({
    row: Math.floor(sq / rules.size),
    col: sq % rules.size,
    hit: !!fleet?.some((ship) => ship.squares.includes(sq)),
  }));
}

/** Only the shape is checked here; whether it fits this board is placementProblem's job. */
function parsePlacement(raw: unknown): ShipPlacement | null {
  if (!isRecord(raw) || typeof raw.horizontal !== 'boolean') return null;
  if (!isIntIn(raw.row, 0, 99) || !isIntIn(raw.col, 0, 99)) return null;
  return { row: raw.row, col: raw.col, horizontal: raw.horizontal };
}

export const battleship: GameEngine<BattleshipState, BattleshipMove, BattleshipView> = {
  parseOptions(raw) {
    return parseBattleshipOptions(raw);
  },

  create(_ctx, options?: unknown) {
    const chosen = (options as BattleshipOptions | undefined) ?? DEFAULT_BATTLESHIP_OPTIONS;
    return {
      options: { ...chosen },
      rules: battleshipRules(chosen),
      fleets: [null, null],
      shots: [[], []],
      turn: null,
      first: null,
      finalTurn: false,
      last: null,
      result: null,
    };
  },

  parseMove(raw) {
    if (!isRecord(raw)) return null;
    if (raw.type === 'place') {
      if (!Array.isArray(raw.ships) || raw.ships.length > 50) return null;
      const ships = raw.ships.map(parsePlacement);
      return ships.every((ship): ship is ShipPlacement => ship !== null)
        ? { type: 'place', ships }
        : null;
    }
    if (raw.type === 'fire') {
      if (!isIntIn(raw.row, 0, 99) || !isIntIn(raw.col, 0, 99)) return null;
      return { type: 'fire', row: raw.row, col: raw.col };
    }
    return null;
  },

  move(state, seat, move, ctx) {
    const them = otherSeat(seat);
    const { rules } = state;

    if (state.result) return conflict('The game is over.');

    if (move.type === 'place') {
      if (state.fleets[seat]) return conflict('Your fleet is already locked in.');
      if (move.ships.length !== rules.fleet.length) {
        return badMove(`Place all ${rules.fleet.length} ships.`);
      }
      const problem = placementProblem(move.ships, rules);
      if (problem) return badMove(problem);
      state.fleets[seat] = place(rules, move.ships);
      // Both ready: the battle starts and a random player fires first.
      if (state.fleets[them]) {
        state.first = randomSeat(ctx.random);
        state.turn = state.first;
      }
      return null;
    }

    if (state.turn === null) {
      return conflict(
        state.fleets[seat] ? 'Wait until both fleets are locked in.' : 'Place your ships first.',
      );
    }
    if (state.turn !== seat) return notYourTurn();
    if (move.row >= rules.size || move.col >= rules.size) return badMove('That is off the board.');
    const sq = square(rules, move.row, move.col);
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
    if (enemyFleet.every((ship) => isSunk(ship, myShots))) {
      if (state.finalTurn) {
        state.result = { winner: null };
      } else if (seat === state.first) {
        state.finalTurn = true;
        state.turn = them;
      } else {
        state.result = { winner: seat };
      }
    } else if (!hitShip) {
      if (state.finalTurn) state.result = { winner: them };
      else state.turn = them;
    }
    return null;
  },

  view(state, seat, ctx) {
    const them = otherSeat(seat);
    const { rules } = state;
    const myFleet = state.fleets[seat];
    const theirFleet = state.fleets[them];
    const shotsAtMe = state.shots[them];
    const myShots = state.shots[seat];
    const over = ctx.over || state.result !== null;
    return {
      options: state.options,
      phase: state.turn === null ? 'placing' : 'battle',
      turn: state.turn,
      finalTurn: state.finalTurn && !over,
      mine: {
        ships: myFleet ? myFleet.map((ship) => shipView(ship, shotsAtMe)) : null,
        shotsAt: shotViews(rules, shotsAtMe, myFleet),
        shipsLeft: shipsLeft(rules, myFleet, shotsAtMe),
      },
      theirs: {
        ready: theirFleet !== null,
        shots: shotViews(rules, myShots, theirFleet),
        // Only sunk ships, until the game is over.
        ships: (theirFleet ?? [])
          .map((ship) => shipView(ship, myShots))
          .filter((ship) => over || ship.sunk),
        shipsLeft: shipsLeft(rules, theirFleet, myShots),
      },
      last: state.last,
    };
  },

  outcome(state) {
    return state.result;
  },
};
