import { useNavigate } from 'react-router';
import './Battleship.css';

const SIZE = 10;

// Visual mockup only (neon design): both 10x10 boards before ships are placed. No game logic yet.
function OceanBoard({ id }: { id: string }) {
  return (
    <div className="board-frame">
      <div id={id} className="board">
        {Array.from({ length: SIZE * SIZE }, (_, i) => (
          <div key={i} className="cell" />
        ))}
      </div>
    </div>
  );
}

export default function Battleship() {
  const navigate = useNavigate();

  return (
    <div className="battleship">
      <h1>
        BATTLE<span>SHIP</span>
      </h1>
      <p className="reward">Winner earns +3 series points</p>

      <div id="status">Place Carrier - Length: 5</div>

      <div className="game-area">
        <div className="fleet-panel player-panel">
          <div className="panel-heading">
            <h2>YOUR FLEET</h2>
            <p>
              Ships Remaining: <span id="playerShips">5</span>
            </p>
          </div>
          <OceanBoard id="playerBoard" />
        </div>

        <div className="fleet-panel enemy-panel">
          <div className="panel-heading">
            <h2>ENEMY FLEET</h2>
            <p>
              Ships Remaining: <span id="enemyShips">5</span>
            </p>
          </div>
          <OceanBoard id="enemyBoard" />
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

      <div className="controls">
        <button type="button" id="rotate">
          Rotate Ship
        </button>
        <button type="button" id="random">
          Random Placement
        </button>
        <button type="button" id="start">
          Start Battle
        </button>
        <button type="button" id="reset">
          Reset Game
        </button>
        <button type="button" id="leave" onClick={() => navigate('/games')}>
          Leave Game
        </button>
      </div>

      <p className="instructions">
        Place your ships on the left board, then attack the enemy board on the right.
      </p>
    </div>
  );
}
