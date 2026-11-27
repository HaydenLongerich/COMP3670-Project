import { Link } from 'react-router';
import { GAMES, pointsLabel } from '../games/catalog';

export default function GamesPage() {
  return (
    <>
      <h1>
        ALL <span>GAMES</span>
      </h1>
      <p className="subtitle">Pick a game to play with your group.</p>

      <div className="game-grid">
        {GAMES.map((game) => (
          <Link key={game.path} to={game.path} className="card game-card">
            <div className="icon">{game.icon}</div>
            <h2>{game.name}</h2>
            <p className="muted">{game.description}</p>
            <p className="muted">{game.players}</p>
            <p className="points">{pointsLabel(game.points)}</p>
          </Link>
        ))}
      </div>
    </>
  );
}
