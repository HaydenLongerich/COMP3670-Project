import type { Seat } from '../tables';

export type BattleshipSize = 'small' | 'medium' | 'large';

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
  squares: number;
  fleet: ShipType[];
  smallShips: number;
}

//Board sizes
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

export interface BattleshipRules {
  size: number;
  fleet: ShipType[];
}

export function battleshipRules(options: BattleshipOptions): BattleshipRules {
  const rules = BATTLESHIP_SIZE_RULES[options.size];
  const small = options.smallShips
    ? Array.from({ length: rules.smallShips }, () => SMALL_SHIP)
    : [];
  return { size: rules.squares, fleet: [...rules.fleet, ...small] };
}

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

export function describeBattleshipOptions(options: BattleshipOptions): string {
  const board = `${BATTLESHIP_SIZE_RULES[options.size].label.toLowerCase()} board`;
  return options.smallShips ? `${board}, small ships` : board;
}

export interface ShipPlacement {
  row: number;
  col: number;
  horizontal: boolean;
}

export interface ShipView extends ShipPlacement {
  ship: number;
  sunk: boolean;
}

export interface Shot {
  row: number;
  col: number;
  hit: boolean;
}

export type BattleshipPhase = 'placing' | 'battle';

export interface BattleshipView {
  options: BattleshipOptions;
  phase: BattleshipPhase;
  turn: Seat | null;
  finalTurn: boolean;
  mine: { ships: ShipView[] | null; shotsAt: Shot[]; shipsLeft: number };
  theirs: { ready: boolean; shots: Shot[]; ships: ShipView[]; shipsLeft: number };
  last: { by: Seat; row: number; col: number; hit: boolean; sunk: number | null } | null;
}

export type BattleshipMove =
  { type: 'place'; ships: ShipPlacement[] } | { type: 'fire'; row: number; col: number };

export const squareName = (row: number, col: number) =>
  `${String.fromCharCode(65 + row)}${col + 1}`;

//Placement rules
export function shipSquares(placement: ShipPlacement, size: number): [number, number][] {
  return Array.from({ length: size }, (_, i): [number, number] =>
    placement.horizontal ? [placement.row, placement.col + i] : [placement.row + i, placement.col],
  );
}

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

export function placementProblem(ships: ShipPlacement[], rules: BattleshipRules): string | null {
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

export function randomFleet(
  rules: BattleshipRules,
  random: () => number = Math.random,
): ShipPlacement[] {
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
