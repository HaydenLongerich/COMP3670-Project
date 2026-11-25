import { useNavigate } from 'react-router';
import './TicTacToe.css';

// Visual mockup only (neon design): an empty board at the start of a game. No game logic yet.
export default function TicTacToe() {
  const navigate = useNavigate();

  return (
    <div className="ttt">
      <h1>
        TIC TAC <span>TOE</span>
      </h1>
      <p className="reward">Winner earns +1 series point</p>

      <div className="game-area">
        <div className="player-card x-card">
          <div className="player-symbol x-symbol">X</div>
          <h3>Player 1</h3>
          <p>Wins</p>
          <h2 id="xWins">0</h2>
        </div>

        <div className="center-area">
          <div id="status">Player X's Turn</div>

          <p className="instructions">Get three in a row to win!</p>

          <div className="board-frame">
            <div id="board">
              {Array.from({ length: 9 }, (_, i) => (
                <button key={i} type="button" className="cell" />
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

        <div className="player-card o-card">
          <div className="player-symbol o-symbol">O</div>
          <h3>Player 2</h3>
          <p>Wins</p>
          <h2 id="oWins">0</h2>
        </div>
      </div>
    </div>
  );
}
