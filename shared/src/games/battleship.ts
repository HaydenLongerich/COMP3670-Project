import type { Seat } from '../tables';

// Battleship, with Adam's rules (GameDesign/Battleship/script.js): a 10x10 sea, five ships
// that can touch but not overlap, and one shot per turn, hit or miss.

export const BATTLESHIP_SIZE = 10;

/** Adam's fleet, biggest first. A ship's position in this list is its id. */
export const FLEET = [
  { name: 'Carrier', size: 5 },
  { name: 'Battleship', size: 4 },
  { name: 'Cruiser', size: 3 },
  { name: 'Submarine', size: 3 },
  { name: 'Destroyer', size: 2 },
] as const;

/** Where a ship goes: its first square, then it runs right (horizontal) or down. */
export interface ShipPlacement {
  row: number;
  col: number;
  horizontal: boolean;
}

/** A ship you're allowed to see: yours, or theirs once it has sunk (all of theirs at the end). */
export interface ShipView extends ShipPlacement {
  /** Position in FLEET. */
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
  phase: BattleshipPhase;
  /** Whose turn it is to fire (null while the fleets are being placed). */
  turn: Seat | null;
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
 * Why these ships (in FLEET order) can't go on the board, or null if they can: every square
 * on the board and no two ships on the same square. Both the placing screen and the server
 * use this, and the server always checks again.
 */
export function placementProblem(ships: ShipPlacement[]): string | null {
  const taken = new Set<string>();
  for (const [i, placement] of ships.entries()) {
    const { name, size } = FLEET[i] ?? { name: 'ship', size: 0 };
    for (const [row, col] of shipSquares(placement, size)) {
      if (row < 0 || col < 0 || row >= BATTLESHIP_SIZE || col >= BATTLESHIP_SIZE) {
        return `The ${name} doesn't fit there.`;
      }
      const key = `${row},${col}`;
      if (taken.has(key)) return `The ${name} overlaps another ship.`;
      taken.add(key);
    }
  }
  return null;
}

/** A random legal fleet (Adam's "Random Placement"). */
export function randomFleet(random: () => number = Math.random): ShipPlacement[] {
  const ships: ShipPlacement[] = [];
  while (ships.length < FLEET.length) {
    const candidate = {
      row: Math.floor(random() * BATTLESHIP_SIZE),
      col: Math.floor(random() * BATTLESHIP_SIZE),
      horizontal: random() < 0.5,
    };
    if (placementProblem([...ships, candidate]) === null) ships.push(candidate);
  }
  return ships;
}
