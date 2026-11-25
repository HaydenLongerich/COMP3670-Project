import type { Seat } from '@group22/shared';
import type { BoardProps } from '../boards';
// Hayden's styles from the Tic Tac Toe mockup page, so the live board looks the same.
import '../../games/TicTacToe.css';
import './tictactoe.css';

/** Live Tic Tac Toe: X (blue) and O (gold), like the mockup. */
export default function TicTacToeBoard({
  view,
  table,
  over,
  winner,
  send,
}: BoardProps<'tictactoe'>) {
  const you = table.you;
  const them: Seat = you === 0 ? 1 : 0;
  const mark = (seat: Seat) => (seat === view.x ? 'X' : 'O');
  const name = (seat: Seat) => table.players[seat]?.user.username ?? `Player ${seat + 1}`;
  const yourTurn = !over && view.turn === you;

  let status: string;
  if (over) {
    status = winner === you ? 'You win!' : winner === them ? `${name(them)} wins` : "It's a draw!";
  } else if (yourTurn) {
    status = `Your turn (you're ${mark(you)})`;
  } else {
    status = `Waiting for ${name(them)}...`;
  }

  const oSeat: Seat = view.x === 0 ? 1 : 0;
  const card = (seat: Seat) => (
    <div
      className={`player ${seat === view.x ? 'player1' : 'player2'} ${!over && view.turn === seat ? 'to-move' : ''}`}
    >
      <div className="avatar">{mark(seat)}</div>
      <h2>{name(seat)}</h2>
      <p>
        {seat === view.x ? 'Moves first' : 'Moves second'}
        {seat === you ? ' (you)' : ''}
      </p>
    </div>
  );

  return (
    <div className="ttt live">
      <div className="game-container">
        {card(view.x)}

        <div className="game">
          <h3 id="status" className={over ? 'done' : ''}>
            {status}
          </h3>
          <div className="board">
            {view.board.map((cell, square) => (
              <button
                key={square}
                type="button"
                className={[
                  'cell',
                  cell === null ? '' : mark(cell).toLowerCase(),
                  view.winLine?.includes(square) ? 'win' : '',
                ].join(' ')}
                aria-label={`Square ${square + 1}`}
                disabled={!yourTurn || cell !== null}
                onClick={() => send({ square })}
              >
                {cell === null ? '' : mark(cell)}
              </button>
            ))}
          </div>
        </div>

        {card(oSeat)}
      </div>
    </div>
  );
}
