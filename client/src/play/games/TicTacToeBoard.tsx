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
  // Player cards from the mockup: X on the left (pink card), O on the right (blue card).
  const card = (seat: Seat) => {
    const x = seat === view.x;
    return (
      <div
        className={`player-card ${x ? 'x-card' : 'o-card'} ${!over && view.turn === seat ? 'to-move' : ''}`}
      >
        <div className={`player-symbol ${x ? 'x-symbol' : 'o-symbol'}`}>{mark(seat)}</div>
        <h3 title={name(seat)}>{name(seat)}</h3>
        <p>
          {x ? 'Moves first' : 'Moves second'}
          {seat === you ? ' (you)' : ''}
        </p>
      </div>
    );
  };

  return (
    <div className="ttt live">
      <div className="game-area">
        {card(view.x)}

        <div className="center-area">
          <div id="status" className={over ? 'done' : ''}>
            {status}
          </div>
          <p className="instructions">Get three in a row to win!</p>
          <div className="board-frame">
            <div id="board">
              {view.board.map((cell, square) => (
                <button
                  key={square}
                  type="button"
                  className={[
                    'cell',
                    cell === null ? '' : `${mark(cell).toLowerCase()} pop`,
                    view.winLine?.includes(square) ? 'winning' : '',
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
        </div>

        {card(oSeat)}
      </div>
    </div>
  );
}
