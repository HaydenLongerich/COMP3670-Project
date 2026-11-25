import { useNavigate } from 'react-router';
import './Connect4.css';

const ROWS = 6;
const COLS = 7;

// Visual mockup only (neon design): an empty 6x7 board at the start of a game. No game logic yet.
// Adam's neon Connect 4 HTML wasn't updated, so this markup follows his new Connect 4
// styles, which use the same layout as Tic Tac Toe.
export default function Connect4() {
  const navigate = useNavigate();

  return (
    <div className="c4">
      <h1>
        CONNECT <span>4</span>
      </h1>
      <p className="reward">Winner earns +3 series points</p>

      <div className="game-area">
        <div className="player-card red-card">
          <div className="player-piece red"></div>
          <h3>Player 1</h3>
          <p>Wins</p>
          <h2 id="redWins">0</h2>
        </div>

        <div className="center-area">
          <div id="status">Red Player's Turn</div>

          <p className="instructions">Connect four pieces in a row to win!</p>

          <div className="board-frame">
            <div id="board">
              {Array.from({ length: ROWS * COLS }, (_, i) => (
                <div key={i} className="cell" />
              ))}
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

        <div className="player-card yellow-card">
          <div className="player-piece yellow"></div>
          <h3>Player 2</h3>
          <p>Wins</p>
          <h2 id="yellowWins">0</h2>
        </div>
      </div>
    </div>
  );
}
