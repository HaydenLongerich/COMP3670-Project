import type { Seat } from '../tables';

// Battleship. Based on Adam's rules (GameDesign/Battleship/script.js), with setup choices:
//   - Board size: small (8x8), medium (10x10, Adam's original fleet) or large (12x12).
//   - Small ships: adds a few one-square ships, which makes games longer.
// Ships can't touch, not even corner to corner: there is always one square of sea between
// them. A hit lets you fire again; a miss passes the turn.

export type BattleshipSize = 'small' | 'medium' | 'large';

/** The choices made when the game is proposed. Both players see them before accepting. */
export interface BattleshipOptions {
  size: BattleshipSize;
  smallShips: boolean;
}

export const DEFAULT_BATTLESHIP_OPTIONS: BattleshipOptions = { size: 'medium', smallShips: false };

export const BATTLESHIP_SIZES: readonly BattleshipSize[] = ['small', 'medium', 'large'];

export interface ShipType {
  name: string;
  size: number;
}

interface SizeRules {
  label: string;
  /** Squares per side. */
  squares: number;
  fleet: ShipType[];
  /** How many one-square ships are added when small ships are on. */
  smallShips: number;
}

export const BATTLESHIP_SIZE_RULES: Record<BattleshipSize, SizeRules> = {
  small: {
    label: 'Small',
    squares: 8,
    fleet: [
      { name: 'Battleship', size: 4 },
      { name: 'Cruiser', size: 3 },
      { name: 'Destroyer', size: 2 },
      { name: 'Destroyer', size: 2 },
    ],
    smallShips: 2,
  },
  medium: {
    label: 'Medium',
    squares: 10,
    // Adam's fleet.
    fleet: [
      { name: 'Carrier', size: 5 },
      { name: 'Battleship', size: 4 },
      { name: 'Cruiser', size: 3 },
      { name: 'Submarine', size: 3 },
      { name: 'Destroyer', size: 2 },
    ],
    smallShips: 3,
  },
  large: {
    label: 'Large',
    squares: 12,
    fleet: [
      { name: 'Carrier', size: 5 },
      { name: 'Battleship', size: 4 },
      { name: 'Battleship', size: 4 },
      { name: 'Cruiser', size: 3 },
      { name: 'Submarine', size: 3 },
      { name: 'Destroyer', size: 2 },
      { name: 'Destroyer', size: 2 },
    ],
    smallShips: 4,
  },
};

const SMALL_SHIP: ShipType = { name: 'Patrol Boat', size: 1 };

/** Everything the board and the server need for one game: its size and fleet. */
export interface BattleshipRules {
  /** Squares per side. */
  size: number;
  /** Biggest first. A ship's position in this list is its id. */
  fleet: ShipType[];
}

export function battleshipRules(options: BattleshipOptions): BattleshipRules {
  const rules = BATTLESHIP_SIZE_RULES[options.size];
  const small = options.smallShips
    ? Array.from({ length: rules.smallShips }, () => SMALL_SHIP)
    : [];
  return { size: rules.squares, fleet: [...rules.fleet, ...small] };
}

/** Check options from the network. null if they don't make sense. */
export function parseBattleshipOptions(raw: unknown): BattleshipOptions | null {
  if (raw === undefined) return { ...DEFAULT_BATTLESHIP_OPTIONS };
  if (typeof raw !== 'object' || raw === null) return null;
  const { size, smallShips } = raw as Record<string, unknown>;
  if (typeof size !== 'string' || !(BATTLESHIP_SIZES as readonly string[]).includes(size)) {
    return null;
  }
  if (typeof smallShips !== 'boolean') return null;
  return { size: size as BattleshipSize, smallShips };
}

/** "Large board, small ships": shown in the proposal so the other player knows the setup. */
export function describeBattleshipOptions(options: BattleshipOptions): string {
  const board = `${BATTLESHIP_SIZE_RULES[options.size].label.toLowerCase()} board`;
  return options.smallShips ? `${board}, small ships` : board;
}

/** Where a ship goes: its first square, then it runs right (horizontal) or down. */
export interface ShipPlacement {
  row: number;
  col: number;
  horizontal: boolean;
}

/** A ship you're allowed to see: yours, or theirs once it has sunk (all of theirs at the end). */
export interface ShipView extends ShipPlacement {
  /** Position in the fleet. */
  ship: number;
  sunk: boolean;
}

/** One shot and whether it hit. */
export interface Shot {
  row: number;
  col: number;
  hit: boolean;
}

export type BattleshipPhase = 'placing' | 'battle';

export interface BattleshipView {
  /** The setup both players agreed to. battleshipRules(options) gives the board and fleet. */
  options: BattleshipOptions;
  phase: BattleshipPhase;
  /** Whose turn it is to fire (null while the fleets are being placed). */
  turn: Seat | null;
  finalTurn: boolean;
  /** Your fleet (null until you lock it in) and the shots fired at it. */
  mine: { ships: ShipView[] | null; shotsAt: Shot[]; shipsLeft: number };
  /**
   * Their sea: your shots, their sunk ships, and whether they've locked in their fleet.
   * Ships that are still afloat never leave the server until the game is over.
   */
  theirs: { ready: boolean; shots: Shot[]; ships: ShipView[]; shipsLeft: number };
  /** The latest shot, for the "MISS!" / "HIT!" message. sunk = the ship it sank. */
  last: { by: Seat; row: number; col: number; hit: boolean; sunk: number | null } | null;
}

export type BattleshipMove =
  { type: 'place'; ships: ShipPlacement[] } | { type: 'fire'; row: number; col: number };

/** "C7": the row letter and column number shown on the board. */
export const squareName = (row: number, col: number) =>
  `${String.fromCharCode(65 + row)}${col + 1}`;

/** The squares a ship covers, as [row, col]. */
export function shipSquares(placement: ShipPlacement, size: number): [number, number][] {
  return Array.from({ length: size }, (_, i): [number, number] =>
    placement.horizontal ? [placement.row, placement.col + i] : [placement.row + i, placement.col],
  );
}

/**
 * The ring of sea around a ship (corners included) that no other ship may use, clipped to
 * the board. The placing screen highlights it, and it's shown around sunk ships too, since
 * those squares are known to be empty.
 */
export function shipOutline(
  placement: ShipPlacement,
  size: number,
  boardSize: number,
): [number, number][] {
  const own = new Set(shipSquares(placement, size).map(([r, c]) => `${r},${c}`));
  const ring = new Map<string, [number, number]>();
  for (const [row, col] of shipSquares(placement, size)) {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const r = row + dr;
        const c = col + dc;
        const key = `${r},${c}`;
        if (r < 0 || c < 0 || r >= boardSize || c >= boardSize || own.has(key)) continue;
        ring.set(key, [r, c]);
      }
    }
  }
  return [...ring.values()];
}

/**
 * Why these ships (in fleet order) can't go on the board, or null if they can: every square
 * on the board, and at least one square of sea between any two ships (corners count). Both
 * the placing screen and the server use this, and the server always checks again.
 */
export function placementProblem(ships: ShipPlacement[], rules: BattleshipRules): string | null {
  // Square -> index of the ship on it.
  const taken = new Map<string, number>();
  for (const [i, placement] of ships.entries()) {
    const { name, size } = rules.fleet[i] ?? { name: 'ship', size: 0 };
    const squares = shipSquares(placement, size);
    for (const [row, col] of squares) {
      if (row < 0 || col < 0 || row >= rules.size || col >= rules.size) {
        return `The ${name} doesn't fit there.`;
      }
      if (taken.has(`${row},${col}`)) return `The ${name} overlaps another ship.`;
    }
    for (const [row, col] of shipOutline(placement, size, rules.size)) {
      if (taken.has(`${row},${col}`)) return `The ${name} is touching another ship.`;
    }
    for (const [row, col] of squares) taken.set(`${row},${col}`, i);
  }
  return null;
}

/** A random legal fleet (Adam's "Random Placement"). */
export function randomFleet(
  rules: BattleshipRules,
  random: () => number = Math.random,
): ShipPlacement[] {
  // Ships can't touch, so a fleet can paint itself into a corner. Start again if it does.
  for (;;) {
    const ships: ShipPlacement[] = [];
    let tries = 0;
    while (ships.length < rules.fleet.length && tries < 500) {
      tries++;
      const length = rules.fleet[ships.length].size;
      const horizontal = random() < 0.5;
      const candidate = {
        row: Math.floor(random() * (horizontal ? rules.size : rules.size - length + 1)),
        col: Math.floor(random() * (horizontal ? rules.size - length + 1 : rules.size)),
        horizontal,
      };
      if (placementProblem([...ships, candidate], rules) === null) ships.push(candidate);
    }
    if (ships.length === rules.fleet.length) return ships;
  }
}
