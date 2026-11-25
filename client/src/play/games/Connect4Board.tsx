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

  // Red on the left, yellow on the right, like the mockup.
  const redSeat = view.red;
  const yellowSeat: Seat = redSeat === 0 ? 1 : 0;
  const card = (seat: Seat) => (
    <div className={`player ${color(seat)}-player ${!over && view.turn === seat ? 'to-move' : ''}`}>
      <div className={`piece ${color(seat)}`}></div>
      <h2>{name(seat)}</h2>
      <p>
        {color(seat) === 'red' ? 'Red' : 'Yellow'}
        {seat === you ? ' (you)' : ''}
      </p>
    </div>
  );

  return (
    <div className="c4 live">
      <div className="game-container">
        {card(redSeat)}

        <div className="game">
          <h3 id="status" className={tone}>
            {status}
          </h3>
          <div id="board" onMouseLeave={() => setHoverCol(null)}>
            {view.grid.map((row, r) =>
              row.map((cell, c) => {
                const classes = [
                  'cell',
                  cell === null ? '' : color(cell),
                  onWinLine(r, c) ? 'winner' : '',
                  view.last?.row === r && view.last.col === c ? 'last' : '',
                  yourTurn && hoverCol === c ? 'hover-col' : '',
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

        {card(yellowSeat)}
      </div>
    </div>
  );
}
