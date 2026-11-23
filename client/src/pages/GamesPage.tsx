import { Link } from 'react-router-dom';
import { GAMES } from '../games/catalog';

export default function GamesPage() {
  return (
    <>
      <h1>
        ALL <span>GAMES</span>
      </h1>
      <p className="muted">Pick a game to play with your group.</p>

      <div className="game-grid">
        {GAMES.map((game) => (
          <Link key={game.path} to={game.path} className="card game-card">
            <div className="icon">{game.icon}</div>
            <h2>{game.name}</h2>
            <p className="muted">{game.players}</p>
            {game.reward && <p>Winner earns {game.reward}</p>}
          </Link>
        ))}
      </div>
    </>
  );
}
