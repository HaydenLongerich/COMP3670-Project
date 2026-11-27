import { useEffect, useState } from 'react';
import {
  BATTLESHIP_SIZE,
  FLEET,
  placementProblem,
  randomFleet,
  shipSquares,
  squareName,
  type Seat,
  type ShipPlacement,
} from '@group22/shared';
import type { BoardProps } from '../boards';
// Hayden's styles from the Battleship mockup, so the live boards look the same.
import '../../games/Battleship.css';
import './battleship.css';

const ROW_NAMES = 'ABCDEFGHIJ'.split('');
const COL_NAMES = Array.from({ length: BATTLESHIP_SIZE }, (_, i) => String(i + 1));
const keyOf = (row: number, col: number) => `${row},${col}`;

/** What to draw on each square: CSS classes and a mark (× hit, • miss). */
type Paint = Map<string, { classes: string[]; mark?: string }>;

function paint(map: Paint, row: number, col: number, className: string, mark?: string) {
  if (row < 0 || col < 0 || row >= BATTLESHIP_SIZE || col >= BATTLESHIP_SIZE) return;
  const square = map.get(keyOf(row, col)) ?? { classes: [] };
  square.classes.push(className);
  if (mark) square.mark = mark;
  map.set(keyOf(row, col), square);
}

function paintShip(map: Paint, ship: ShipPlacement & { ship: number }, className: string) {
  for (const [row, col] of shipSquares(ship, FLEET[ship.ship].size))
    paint(map, row, col, className);
}

interface SeaProps {
  id: string;
  label: string;
  squares: Paint;
  canClick: (row: number, col: number) => boolean;
  onClick: (row: number, col: number) => void;
  onHover?: (square: [number, number] | null) => void;
}

/** One 10x10 board with A-J down the side and 1-10 across the top. */
function Sea({ id, label, squares, canClick, onClick, onHover }: SeaProps) {
  return (
    <div className="sea">
      <div className="cols">
        {COL_NAMES.map((name) => (
          <span key={name}>{name}</span>
        ))}
      </div>
      <div className="rows">
        {ROW_NAMES.map((name) => (
          <span key={name}>{name}</span>
        ))}
      </div>
      <div className="board-frame">
        <div id={id} className="board" onMouseLeave={() => onHover?.(null)}>
          {Array.from({ length: BATTLESHIP_SIZE * BATTLESHIP_SIZE }, (_, i) => {
            const row = Math.floor(i / BATTLESHIP_SIZE);
            const col = i % BATTLESHIP_SIZE;
            const square = squares.get(keyOf(row, col));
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

  // Placing is done in the browser; the fleet is only sent once you press Start Battle.
  const [placed, setPlaced] = useState<ShipPlacement[]>([]);
  const [horizontal, setHorizontal] = useState(true);
  const [hover, setHover] = useState<[number, number] | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const placing = !over && view.mine.ships === null;
  const nextShip = placed.length < FLEET.length ? placed.length : null;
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
    const fleet = [...placed, { row, col, horizontal }];
    if (placementProblem(fleet)) {
      setNote('Ship does not fit here!');
      return;
    }
    setPlaced(fleet);
    setNote(null);
  }

  // ---- What each sea shows ----

  const mySea: Paint = new Map();
  if (placing) {
    placed.forEach((ship, i) => paintShip(mySea, { ...ship, ship: i }, 'ship'));
    if (hover && nextShip !== null) {
      const ship = { row: hover[0], col: hover[1], horizontal };
      const fits = placementProblem([...placed, ship]) === null;
      paintShip(mySea, { ...ship, ship: nextShip }, fits ? 'preview' : 'preview bad');
    }
  } else {
    for (const ship of view.mine.ships ?? [])
      paintShip(mySea, ship, ship.sunk ? 'ship sunk' : 'ship');
    for (const shot of view.mine.shotsAt) {
      paint(mySea, shot.row, shot.col, shot.hit ? 'hit' : 'miss', shot.hit ? '×' : '•');
    }
  }

  const enemySea: Paint = new Map();
  for (const ship of view.theirs.ships) {
    paintShip(enemySea, ship, ship.sunk ? 'ship sunk' : 'ship revealed');
  }
  for (const shot of view.theirs.shots) {
    paint(enemySea, shot.row, shot.col, shot.hit ? 'hit' : 'miss', shot.hit ? '×' : '•');
  }

  const last = view.last;
  if (last) paint(last.by === you ? enemySea : mySea, last.row, last.col, 'last');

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
    } else {
      status = winner === you ? 'You win!' : winner === them ? `${name(them)} wins.` : 'Game over.';
    }
    tone = winner === you ? 'win' : 'lose';
    turnLine = view.theirs.ships.some((ship) => !ship.sunk)
      ? `${name(them)}'s ships that were still afloat are shown on their board.`
      : '';
  } else if (placing) {
    status =
      note ??
      (nextShip !== null
        ? `Place ${FLEET[nextShip].name} - Length: ${FLEET[nextShip].size}`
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
          ? `SHIP SUNK! ${last.by === you ? 'Their' : 'Your'} ${FLEET[last.sunk].name}`
          : 'HIT!';
      status =
        last.by === you ? `${where}: ${result}` : `${name(them)} fired at ${where}: ${result}`;
      tone = last.hit ? 'hit' : 'miss';
    } else {
      status = myTurn ? 'Battle stations! You fire first.' : `${name(them)} fires first.`;
    }
    turnLine = myTurn ? 'Your Turn - Select a target' : `${name(them)} is aiming...`;
  }

  const yourBoardActive = !over && view.phase === 'battle' && !myTurn;
  const theirBoardWaiting = view.phase === 'placing' && !over;

  return (
    <div className="battleship live">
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
            canClick={(row, col) => myTurn && !firedAt.has(keyOf(row, col))}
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
                setPlaced(randomFleet());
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
            Place your ships on the left board, then attack the enemy board on the right.
          </p>
        </>
      )}
    </div>
  );
}
