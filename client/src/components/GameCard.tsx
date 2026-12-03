import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router';
import type { GameInfo } from '../games/catalog';
import GameIcon from './GameIcon';

// A frosted tile for one game (Home and Play): a colourful wallpaper panel with the game's
// drawn logo on a glass tile and its series points, then the name and blurb underneath.
// With onPick it is a button (the Play page opens a table with it); otherwise it links to Play.
export default function GameCard({
  game,
  onPick,
  disabled,
}: {
  game: GameInfo;
  onPick?: () => void;
  disabled?: boolean;
}) {
  const colours = {
    '--tint': game.tint,
    '--deep': game.deep,
    '--wall-a': game.wall[0],
    '--wall-b': game.wall[1],
  } as CSSProperties;

  const inside: ReactNode = (
    <>
      <div className="game-art">
        <span className="blob a" aria-hidden="true" />
        <span className="blob b" aria-hidden="true" />
        <span className="glass-icon" aria-hidden="true" style={{ color: game.ink }}>
          <GameIcon game={game.key} size={34} />
        </span>
        <span className="points-chip" style={{ color: game.ink }}>
          +{game.points} {game.points === 1 ? 'pt' : 'pts'}
        </span>
      </div>
      <div className="game-info">
        <h3>{game.name}</h3>
        <p>{game.description}</p>
      </div>
    </>
  );

  return onPick ? (
    <button
      type="button"
      className="game-card"
      style={colours}
      onClick={onPick}
      disabled={disabled}
      aria-label={`Open a room to play ${game.name}`}
    >
      {inside}
    </button>
  ) : (
    <Link to="/play" className="game-card" style={colours}>
      {inside}
    </Link>
  );
}
