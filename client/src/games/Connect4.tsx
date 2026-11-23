import { useNavigate } from 'react-router-dom';
import './Connect4.css';

const ROWS = 6;
const COLS = 7;

// Visual mockup only: an empty 6x7 board at the start of a game. No game logic yet.
export default function Connect4() {
  const navigate = useNavigate();

  return (
    <div className="c4">
      <h1>
        CONNECT <span>4</span>
      </h1>

      <div className="game-container">
        <div className="player red-player">
          <div className="piece red"></div>
          <h2>Player 1</h2>
          <p>Red Team</p>
          <hr />
          <p>
            Wins: <span id="redWins">0</span>
          </p>
        </div>

        <div className="game">
          <h3 id="status">Red Player's Turn</h3>
          <div id="board">
            {Array.from({ length: ROWS * COLS }, (_, i) => (
              <div key={i} className="cell" />
            ))}
          </div>
        </div>

        <div className="player yellow-player">
          <div className="piece yellow"></div>
          <h2>Player 2</h2>
          <p>Yellow Team</p>
          <hr />
          <p>
            Wins: <span id="yellowWins">0</span>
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
