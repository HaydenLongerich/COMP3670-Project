import { useEffect, useState, type CSSProperties } from 'react';
import {
  battleshipRules,
  describeBattleshipOptions,
  placementProblem,
  randomFleet,
  shipOutline,
  shipSquares,
  squareName,
  type BattleshipRules,
  type Seat,
  type ShipPlacement,
} from '@group22/shared';
import type { BoardProps } from '../boards';
import { ToyShip } from './ToyShip';
// Hayden's styles from the Battleship mockup, so the live boards look the same.
import '../../games/Battleship.css';
import './battleship.css';

const keyOf = (row: number, col: number) => `${row},${col}`;

/** How a ship is drawn: afloat, sunk, an enemy ship shown at the end, or one being placed. */
type ShipLook = 'afloat' | 'sunk' | 'revealed' | 'fit' | 'bad';

interface DrawnShip extends ShipPlacement {
  length: number;
  look: ShipLook;
}

const LOOKS: Record<string, ShipLook> = {
  ship: 'afloat',
  'ship sunk': 'sunk',
  'ship revealed': 'revealed',
  preview: 'fit',
  'preview bad': 'bad',
};

/**
 * What to draw on each square (CSS classes and a mark: × hit, • miss), and the ships drawn
 * over the squares.
 */
class Paint {
  readonly squares = new Map<string, { classes: string[]; mark?: string }>();
  readonly ships: DrawnShip[] = [];
  constructor(readonly rules: BattleshipRules) {}

  add(row: number, col: number, className: string, mark?: string) {
    const size = this.rules.size;
    if (row < 0 || col < 0 || row >= size || col >= size) return;
    const square = this.squares.get(keyOf(row, col)) ?? { classes: [] };
    square.classes.push(...className.split(' '));
    if (mark) square.mark = mark;
    this.squares.set(keyOf(row, col), square);
  }

  ship(ship: ShipPlacement & { ship: number }, className: string) {
    const length = this.rules.fleet[ship.ship].size;
    // The squares under a ship keep a class (they go see-through so the ship shows).
    for (const [row, col] of shipSquares(ship, length)) this.add(row, col, className);
    const { row, col, horizontal } = ship;
    this.ships.push({ row, col, horizontal, length, look: LOOKS[className] ?? 'afloat' });
  }

  /** The one-square gap around a ship, where no other ship may go. */
  outline(ship: ShipPlacement & { ship: number }, className: string, mark?: string) {
    const { fleet, size } = this.rules;
    for (const [row, col] of shipOutline(ship, fleet[ship.ship].size, size)) {
      // Never cover a ship that is already there (a bad preview's ring can reach one).
      if (!this.has(row, col, 'ship')) this.add(row, col, className, mark);
    }
  }

  has(row: number, col: number, className: string) {
    return !!this.squares.get(keyOf(row, col))?.classes.includes(className);
  }
}

interface SeaProps {
  id: string;
  label: string;
  squares: Paint;
  canClick: (row: number, col: number) => boolean;
  onClick: (row: number, col: number) => void;
  onHover?: (square: [number, number] | null) => void;
}

/** One board with letters down the side and numbers across the top (A-J, 1-10 on medium). */
function Sea({ id, label, squares, canClick, onClick, onHover }: SeaProps) {
  const size = squares.rules.size;
  const names = Array.from({ length: size }, (_, i) => i);
  return (
    <div className="sea">
      <div className="cols">
        {names.map((i) => (
          <span key={i}>{i + 1}</span>
        ))}
      </div>
      <div className="rows">
        {names.map((i) => (
          <span key={i}>{String.fromCharCode(65 + i)}</span>
        ))}
      </div>
      <div className="board-frame">
        <div id={id} className="board" onMouseLeave={() => onHover?.(null)}>
          {squares.ships.map((ship) => (
            <div
              key={`${ship.row},${ship.col},${ship.horizontal}`}
              className={`ship-layer ${ship.horizontal ? '' : 'vertical'} ${ship.look}`}
              style={{ '--r': ship.row, '--c': ship.col, '--len': ship.length } as CSSProperties}
            >
              <ToyShip length={ship.length} sunk={ship.look === 'sunk'} />
            </div>
          ))}
          {Array.from({ length: size * size }, (_, i) => {
            const row = Math.floor(i / size);
            const col = i % size;
            const square = squares.squares.get(keyOf(row, col));
            return (
              <button
                key={i}
                type="button"
                className={['cell', ...(square?.classes ?? [])].join(' ')}
                aria-label={`${label} ${squareName(row, col)}`}
                disabled={!canClick(row, col)}
                onClick={() => onClick(row, col)}
                onMouseEnter={() => onHover?.([row, col])}
              >
                {square?.mark ?? ''}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** Live Battleship: place your fleet, then take turns firing at theirs. */
export default function BattleshipBoard({
  view,
  table,
  over,
  winner,
  send,
}: BoardProps<'battleship'>) {
  const you = table.you;
  const them: Seat = you === 0 ? 1 : 0;
  const name = (seat: Seat) => table.players[seat]?.user.username ?? `Player ${seat + 1}`;
  const rules = battleshipRules(view.options);
  const fleet = rules.fleet;

  // Placing is done in the browser; the fleet is only sent once you press Start Battle.
  const [placed, setPlaced] = useState<ShipPlacement[]>([]);
  const [horizontal, setHorizontal] = useState(true);
  const [hover, setHover] = useState<[number, number] | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const placing = !over && view.mine.ships === null;
  const nextShip = placed.length < fleet.length ? placed.length : null;
  const myTurn = !over && view.phase === 'battle' && view.turn === you;

  // R rotates the ship you're placing (Adam's Rotate Ship button).
  useEffect(() => {
    if (!placing) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA'].includes(target.tagName)) return;
      if (event.key === 'r' || event.key === 'R') setHorizontal((h) => !h);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [placing]);

  function placeAt(row: number, col: number) {
    if (nextShip === null) return;
    const ships = [...placed, { row, col, horizontal }];
    const problem = placementProblem(ships, rules);
    if (problem) {
      setNote(
        problem.includes('touching')
          ? 'Too close! Ships need one square of sea between them.'
          : 'Ship does not fit here!',
      );
      return;
    }
    setPlaced(ships);
    setNote(null);
  }

  // ---- What each sea shows ----

  // While placing, each ship's outline (the gap no other ship may use) is highlighted. Once
  // a ship sinks its outline is shown too: with the gap rule those squares must be empty, so
  // they look just like misses ('cleared').
  const mySea = new Paint(rules);
  if (placing) {
    placed.forEach((ship, i) => mySea.outline({ ...ship, ship: i }, 'zone'));
    placed.forEach((ship, i) => mySea.ship({ ...ship, ship: i }, 'ship'));
    if (hover && nextShip !== null) {
      const ship = { row: hover[0], col: hover[1], horizontal, ship: nextShip };
      const fits = placementProblem([...placed, ship], rules) === null;
      mySea.outline(ship, fits ? 'zone-preview' : 'zone-preview bad');
      mySea.ship(ship, fits ? 'preview' : 'preview bad');
    }
  } else {
    for (const ship of view.mine.ships ?? []) {
      if (ship.sunk) mySea.outline(ship, 'zone cleared', '•');
      mySea.ship(ship, ship.sunk ? 'ship sunk' : 'ship');
    }
    for (const shot of view.mine.shotsAt) {
      mySea.add(shot.row, shot.col, shot.hit ? 'hit' : 'miss', shot.hit ? '×' : '•');
    }
  }

  const enemySea = new Paint(rules);
  for (const ship of view.theirs.ships) {
    if (ship.sunk) enemySea.outline(ship, 'zone cleared', '•');
    enemySea.ship(ship, ship.sunk ? 'ship sunk' : 'ship revealed');
  }
  for (const shot of view.theirs.shots) {
    enemySea.add(shot.row, shot.col, shot.hit ? 'hit' : 'miss', shot.hit ? '×' : '•');
  }

  const last = view.last;
  if (last) (last.by === you ? enemySea : mySea).add(last.row, last.col, 'last');

  const firedAt = new Set(view.theirs.shots.map((shot) => keyOf(shot.row, shot.col)));

  // ---- Status lines (Adam's messages) ----

  let status: string;
  let tone = '';
  let turnLine: string;
  if (over) {
    const reason = table.game?.reason;
    if (reason === 'win') {
      status =
        winner === you
          ? 'VICTORY! You destroyed the enemy fleet!'
          : 'DEFEAT! Your fleet was destroyed.';
    } else if (reason === 'draw') {
      status = 'Draw! Both fleets were sunk.';
    } else {
      status = winner === you ? 'You win!' : winner === them ? `${name(them)} wins.` : 'Game over.';
    }
    tone = winner === null ? '' : winner === you ? 'win' : 'lose';
    turnLine = view.theirs.ships.some((ship) => !ship.sunk)
      ? `${name(them)}'s ships that were still afloat are shown on their board.`
      : '';
  } else if (placing) {
    status =
      note ??
      (nextShip !== null
        ? `Place ${fleet[nextShip].name} - Length: ${fleet[nextShip].size}`
        : 'Fleet ready! Start Battle.');
    tone = note ? 'hit' : '';
    turnLine = `${horizontal ? 'Horizontal' : 'Vertical'} placement. Press R or Rotate Ship to turn it.`;
  } else if (view.phase === 'placing') {
    status = 'Fleet locked in.';
    turnLine = `Waiting for ${name(them)} to place their ships...`;
  } else {
    if (last) {
      const where = squareName(last.row, last.col);
      const result = !last.hit
        ? 'MISS!'
        : last.sunk !== null
          ? `SHIP SUNK! ${last.by === you ? 'Their' : 'Your'} ${fleet[last.sunk].name}`
          : 'HIT!';
      status =
        last.by === you ? `${where}: ${result}` : `${name(them)} fired at ${where}: ${result}`;
      tone = last.hit ? 'hit' : 'miss';
    } else {
      status = myTurn ? 'Battle stations! You fire first.' : `${name(them)} fires first.`;
    }
    if (view.finalTurn) {
      turnLine = myTurn
        ? 'Final turn. Keep hitting to sink the enemy fleet and draw.'
        : `${name(them)} has one final turn to sink your fleet and draw.`;
    } else {
      const again = last?.hit === true;
      turnLine = myTurn
        ? again
          ? 'Hit! Fire again - Select a target'
          : 'Your Turn - Select a target'
        : again
          ? `${name(them)} hit, so they fire again...`
          : `${name(them)} is aiming...`;
    }
  }

  const yourBoardActive = !over && view.phase === 'battle' && !myTurn;
  const theirBoardWaiting = view.phase === 'placing' && !over;

  return (
    <div
      className={`battleship live size-${view.options.size} ${placing ? 'placing' : ''}`}
      style={{ '--squares': rules.size } as CSSProperties}
    >
      <p className="setup-line">
        {describeBattleshipOptions(view.options)} · {fleet.length} ships · a hit fires again
      </p>
      <div id="status" className={tone}>
        {status}
      </div>
      <p className={`turn ${myTurn || placing ? 'you' : ''}`}>{turnLine}</p>

      <div className="game-area">
        <div className={`fleet-panel player-panel ${yourBoardActive ? 'active' : ''}`}>
          <div className="panel-heading">
            <h2>YOUR FLEET</h2>
            <p>
              Ships Remaining: <span id="playerShips">{view.mine.shipsLeft}</span>
            </p>
          </div>
          <Sea
            id="playerBoard"
            label="Your sea"
            squares={mySea}
            canClick={() => placing && nextShip !== null}
            onClick={placeAt}
            onHover={placing ? setHover : undefined}
          />
        </div>

        <div
          className={`fleet-panel enemy-panel ${myTurn ? 'active' : ''} ${theirBoardWaiting ? 'waiting' : ''}`}
        >
          <div className="panel-heading">
            <h2>ENEMY FLEET</h2>
            <p>
              {theirBoardWaiting ? (
                view.theirs.ready ? (
                  <>{name(them)} is ready</>
                ) : (
                  <>{name(them)} is placing their ships...</>
                )
              ) : (
                <>
                  Ships Remaining: <span id="enemyShips">{view.theirs.shipsLeft}</span>
                </>
              )}
            </p>
          </div>
          <Sea
            id="enemyBoard"
            label="Enemy sea"
            squares={enemySea}
            canClick={(row, col) =>
              myTurn && !firedAt.has(keyOf(row, col)) && !enemySea.has(row, col, 'zone')
            }
            onClick={(row, col) => send({ type: 'fire', row, col })}
          />
        </div>
      </div>

      <div className="legend">
        <span>
          <i className="legend-ship"></i> Ship
        </span>
        <span>
          <i className="legend-hit"></i> Hit
        </span>
        <span>
          <i className="legend-miss"></i> Miss
        </span>
        <span>
          <i className="legend-zone"></i> Gap (no ships)
        </span>
      </div>

      {placing && (
        <>
          <div className="controls">
            <button type="button" id="rotate" onClick={() => setHorizontal((h) => !h)}>
              Rotate Ship
            </button>
            <button
              type="button"
              id="random"
              onClick={() => {
                setPlaced(randomFleet(rules));
                setNote(null);
              }}
            >
              Random Placement
            </button>
            <button
              type="button"
              id="clear"
              disabled={placed.length === 0}
              onClick={() => {
                setPlaced([]);
                setNote(null);
              }}
            >
              Clear Ships
            </button>
            <button
              type="button"
              id="start"
              disabled={nextShip !== null}
              onClick={() => send({ type: 'place', ships: placed })}
            >
              Start Battle
            </button>
          </div>
          <p className="instructions">
            Place your ships on the left board, then attack the enemy board on the right. Ships
            can&apos;t touch, not even at the corners: the shaded squares around a ship must stay
            empty.
          </p>
        </>
      )}
    </div>
  );
}
