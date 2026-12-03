import { useState, type CSSProperties } from 'react';
import { useNavigate } from 'react-router';
import { api, toastError } from './api';
import ConnectionPanel from './ConnectionPanel';
import GameCard from '../components/GameCard';
import { GAMES } from '../games/catalog';
import { Invitations } from './Invitations';
import { Toasts } from './toasts';
import './play.css';
import './lobby.css';

const CODE_LENGTH = 4;

/** Keep only what a room code can contain (letters and digits), upper-cased. */
const cleanCode = (raw: string) =>
  raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, CODE_LENGTH);

/**
 * /play — type a friend's room code to join, host a room of your own, or pick a game card to
 * open a room. (If you're already in a room, the strip under the top bar says so.)
 */
export default function LobbyPage() {
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  async function host() {
    if (busy) return;
    setBusy(true);
    const reply = await api.host();
    setBusy(false);
    toastError(reply);
    if (reply.ok) navigate(`/play/${reply.data.code}`);
  }

  function join(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (code.length === CODE_LENGTH) navigate(`/play/${code}`);
  }

  return (
    <div className="page play lobby">
      <div className="page-head">
        <h1>
          Play <span>together</span>
        </h1>
        <p className="muted">
          Host a room and give your friend the code, or type their code to join theirs.
        </p>
      </div>

      <Invitations />

      {/* The big box: four letter boxes for a friend's code, then Join and Host. */}
      <form className="card lobby-console" onSubmit={join}>
        <label className="code-slots">
          <input
            aria-label="Room code"
            value={code}
            maxLength={CODE_LENGTH}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            onChange={(event) => setCode(cleanCode(event.target.value))}
          />
          {Array.from({ length: CODE_LENGTH }, (_, i) => (
            <span
              key={i}
              aria-hidden="true"
              className={`slot${code[i] ? ' filled' : ''}${i === code.length ? ' next' : ''}`}
            >
              {code[i] ?? ''}
            </span>
          ))}
        </label>

        <div className="console-buttons">
          <button type="submit" className="console-btn join" disabled={code.length !== CODE_LENGTH}>
            Join
          </button>
          <button type="button" className="console-btn host" disabled={busy} onClick={host}>
            Host a room
          </button>
        </div>
      </form>

      {/* The games as a hand of cards. Pick one to open a room. */}
      <div className="card-fan" style={{ '--count': GAMES.length } as CSSProperties}>
        {GAMES.map((game, index) => {
          // Spread the hand over at most 30 degrees, however many games there are.
          const offset = index - (GAMES.length - 1) / 2;
          const step = GAMES.length > 1 ? Math.min(6, 30 / (GAMES.length - 1)) : 0;
          const fan = {
            '--rot': `${offset * step}deg`,
            '--drop': `${Math.abs(offset) * step * 2.2}px`,
          } as CSSProperties;
          return (
            <div key={game.key} className="fan-slot" style={fan}>
              <GameCard game={game} onPick={host} disabled={busy} />
            </div>
          );
        })}
      </div>
      <p className="fan-hint muted">Pick a card to open a room.</p>

      <ConnectionPanel />
      <Toasts />
    </div>
  );
}
