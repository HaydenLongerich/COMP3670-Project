import { useNavigate } from 'react-router-dom';
import './TicTacToe.css';

// Visual mockup only: an empty board at the start of a game. No game logic yet.
export default function TicTacToe() {
  const navigate = useNavigate();

  return (
    <div className="ttt">
      <h1>
        TIC <span>TAC</span> TOE
      </h1>

      <div className="game-container">
        <div className="player player1">
          <div className="avatar">X</div>
          <h2>Player 1</h2>
          <p>Blue Team</p>
          <hr />
          <p>
            Wins: <span id="winsX">0</span>
          </p>
        </div>

        <div className="game">
          <h3 id="status">Player X's Turn</h3>

          <div className="board">
            {Array.from({ length: 9 }, (_, i) => (
              <button key={i} type="button" className="cell" />
            ))}
          </div>
        </div>

        <div className="player player2">
          <div className="avatar">O</div>
          <h2>Player 2</h2>
          <p>Gold Team</p>
          <hr />
          <p>
            Wins: <span id="winsO">0</span>
          </p>
        </div>
      </div>

      <div className="controls">
        <button type="button" id="reset">
          Reset Game
        </button>
        <button type="button" id="leave" onClick={() => navigate('/games')}>
          Leave Game
        </button>
      </div>
    </div>
  );
}
