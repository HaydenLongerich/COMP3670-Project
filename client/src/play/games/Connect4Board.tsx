import { useState } from 'react';
import type { Seat } from '@group22/shared';
import type { BoardProps } from '../boards';
// Hayden's styles from the Connect 4 mockup page, so the live board looks the same.
import '../../games/Connect4.css';
import './connect4.css';

/** Live Connect 4: click any cell in a column to drop your disc there. */
export default function Connect4Board({ view, table, over, winner, send }: BoardProps<'connect4'>) {
  const [hoverCol, setHoverCol] = useState<number | null>(null);
  const you = table.you;
  const them: Seat = you === 0 ? 1 : 0;
  const color = (seat: Seat) => (seat === view.red ? 'red' : 'yellow');
  const name = (seat: Seat) => table.players[seat]?.user.username ?? `Player ${seat + 1}`;
  const yourTurn = !over && view.turn === you;
  const onWinLine = (r: number, c: number) =>
    view.winLine?.some(([wr, wc]) => wr === r && wc === c) ?? false;

  let status: string;
  let tone: string;
  if (over) {
    status = winner === you ? 'You win!' : winner === them ? `${name(them)} wins` : 'Draw!';
    tone = 'done';
  } else if (yourTurn) {
    status = `Your turn (you're ${color(you) === 'red' ? 'Red' : 'Yellow'})`;
    tone = `${color(you)}-turn`;
  } else {
    status = `Waiting for ${name(them)}...`;
    tone = `${color(them)}-turn`;
  }

  // Where your disc would land in the column you're pointing at: the lowest empty row.
  const landing = (c: number) => {
    for (let r = view.grid.length - 1; r >= 0; r--) if (view.grid[r][c] === null) return r;
    return -1;
  };
  const previewRow = yourTurn && hoverCol !== null ? landing(hoverCol) : -1;

  // Red on the left (pink card), yellow on the right (blue card), like the mockup.
  const redSeat = view.red;
  const yellowSeat: Seat = redSeat === 0 ? 1 : 0;
  const card = (seat: Seat) => (
    <div
      className={`player-card ${color(seat)}-card ${!over && view.turn === seat ? 'to-move' : ''}`}
    >
      <div className={`player-piece ${color(seat)}`}></div>
      <h3 title={name(seat)}>{name(seat)}</h3>
      <p>
        {color(seat) === 'red' ? 'Red' : 'Yellow'}
        {seat === you ? ' (you)' : ''}
      </p>
    </div>
  );

  return (
    <div className="c4 live">
      <div className="game-area">
        {card(redSeat)}

        <div className="center-area">
          <div id="status" className={tone}>
            {status}
          </div>
          <p className="instructions">Connect four pieces in a row to win!</p>
          <div className="board-frame">
            <div id="board" onMouseLeave={() => setHoverCol(null)}>
              {view.grid.map((row, r) =>
                row.map((cell, c) => {
                  const last = view.last?.row === r && view.last.col === c;
                  const classes = [
                    'cell',
                    cell === null ? '' : `${color(cell)}-piece`,
                    onWinLine(r, c) ? 'winning' : '',
                    last ? 'last drop' : '',
                    yourTurn && hoverCol === c ? 'selected' : '',
                    r === previewRow && c === hoverCol ? `preview-${color(you)}` : '',
                  ];
                  return (
                    <button
                      key={`${r}-${c}`}
                      type="button"
                      className={classes.join(' ')}
                      aria-label={`Drop in column ${c + 1}`}
                      disabled={!yourTurn}
                      onMouseEnter={() => setHoverCol(c)}
                      onClick={() => send({ column: c })}
                    />
                  );
                }),
              )}
            </div>
          </div>
        </div>

        {card(yellowSeat)}
      </div>
    </div>
  );
}
