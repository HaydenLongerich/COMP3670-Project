import { Link } from 'react-router';
import type { GameInfo } from '../games/catalog';

// A soft pastel card for one game (Home and Play). Every game is played at a live table,
// so the card leads to Play, where you host or join one.
export default function GameCard({ game }: { game: GameInfo }) {
  return (
    <Link to="/play" className="game-card" style={{ background: game.tint }}>
      <span className="icon" aria-hidden="true">
        {game.icon}
      </span>
      <h3>{game.name}</h3>
      <p>{game.description}</p>
      <span className="points-chip" style={{ color: game.ink }}>
        +{game.points} series {game.points === 1 ? 'point' : 'points'}
      </span>
    </Link>
  );
}
