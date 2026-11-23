import { useNavigate } from 'react-router-dom';
import './Battleship.css';

const SIZE = 10;

// Visual mockup only: both 10x10 boards before ships are placed. No game logic yet.
function OceanBoard({ id }: { id: string }) {
  return (
    <div id={id} className="board">
      {Array.from({ length: SIZE * SIZE }, (_, i) => (
        <div key={i} className="cell" />
      ))}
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

      <h3 id="status">Place your ships</h3>

      <div className="game-container">
        <div className="panel">
          <h2>Your Fleet</h2>
          <p>
            Ships remaining: <span id="playerShips">5</span>
          </p>
          <OceanBoard id="playerBoard" />
        </div>

        <div className="panel">
          <h2>Enemy Fleet</h2>
          <p>
            Ships remaining: <span id="enemyShips">5</span>
          </p>
          <OceanBoard id="enemyBoard" />
        </div>
      </div>

      <div className="legend">
        <span className="ship-label">■ Ship</span>
        <span className="hit-label">✕ Hit</span>
        <span className="miss-label">● Miss</span>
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
    </div>
  );
}
