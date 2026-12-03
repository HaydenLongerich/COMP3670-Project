import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import {
  TABLE_GAMES,
  type GameMove,
  type Proposal,
  type TableReply,
  type TableView,
} from '@group22/shared';
import { api, toastError } from './api';
import { gameOf, renderBoard, isPlayable } from './boards';
import ConnectionPanel from './ConnectionPanel';
import { Invitations } from './Invitations';
import {
  FinalScoreboard,
  GamePicker,
  InviteCard,
  ProposalBanner,
  Scoreboard,
  SeriesLog,
  describeResult,
  other,
} from './TableParts';
import PageBackground, { TABLE_GAME_BACKGROUNDS } from '../layout/PageBackground';
import { Toasts } from './toasts';
import { useTable } from './useTable';
import './play.css';

/** /play/:code — one table: scoreboard, proposals, the game, End Series. */
export default function TablePage() {
  const { code = '' } = useParams();
  // key: going to another table starts a fresh screen (and a fresh join).
  return <TableScreen key={code} code={code.toUpperCase()} />;
}

function statusLine(table: TableView): string {
  const last = table.history.at(-1);
  switch (table.status) {
    case 'waiting':
      return 'Waiting for a second player.';
    case 'choosing':
      return last ? `${describeResult(table, last)}. Pick the next game.` : 'Pick a game to start.';
    case 'playing': {
      const game = gameOf(table);
      return game ? `Playing ${TABLE_GAMES[game.game].name}.` : 'Playing.';
    }
    case 'ended':
      return 'Series over.';
  }
}

function TableScreen({ code }: { code: string }) {
  const navigate = useNavigate();
  const { view, error, connected } = useTable(code);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState<'forfeit' | 'leave' | null>(null);

  /** Send a request; buttons are disabled until the reply comes back. */
  async function run<T>(request: () => Promise<TableReply<T>>): Promise<TableReply<T>> {
    setBusy(true);
    try {
      const reply = await request();
      toastError(reply);
      return reply;
    } finally {
      setBusy(false);
    }
  }

  async function leave() {
    const reply = await run(api.leave);
    if (reply.ok) navigate('/play');
  }

  /** Two clicks for anything you can't undo. */
  function confirmThen(action: 'forfeit' | 'leave', doIt: () => void) {
    if (confirming === action) {
      setConfirming(null);
      doIt();
    } else {
      setConfirming(action);
      setTimeout(() => setConfirming((current) => (current === action ? null : current)), 3000);
    }
  }

  if (!view) {
    return (
      <div className="page play table-page">
        <h1>
          Table <span>{code}</span>
        </h1>
        {error ? (
          <div className="card">
            <p className="error">
              {error.status} · {error.message}
            </p>
            <Link to="/play">Back to the lobby</Link>
          </div>
        ) : (
          <p className="muted">Sitting down...</p>
        )}
        <Toasts />
      </div>
    );
  }

  const playing = view.status === 'playing';
  const opponentHere = view.players[other(view.you)] !== null;
  const proposalBanner = (
    <ProposalBanner
      table={view}
      busy={busy}
      onRespond={(accept) => void run(() => api.respond(accept))}
      onCancel={() => void run(api.cancel)}
    />
  );

  const game = gameOf(view);

  return (
    <div className="page play table-page">
      {/* While a game is on the table, show that game's background. */}
      {game && <PageBackground name={TABLE_GAME_BACKGROUNDS[game.game]} />}
      <h1>
        Table <span>{view.code}</span>
      </h1>
      {!connected && <div className="banner offline">Connection lost. Reconnecting...</div>}
      <Invitations hideCode={view.code} />

      <Scoreboard table={view} />
      <p className="status-line">{statusLine(view)}</p>
      {view.status !== 'ended' && proposalBanner}

      {view.status === 'ended' && (
        <FinalScoreboard
          table={view}
          busy={busy}
          onRestart={() => void run(() => api.propose({ kind: 'restart' }))}
          onLeave={() => void leave()}
          proposalBanner={proposalBanner}
        />
      )}
      {(view.status === 'waiting' || (view.status === 'ended' && !opponentHere)) && (
        <InviteCard table={view} />
      )}

      <GameArea table={view} onMove={(move) => void api.move(move).then(toastError)} />

      {view.status === 'choosing' && (
        <GamePicker
          table={view}
          busy={busy}
          onPropose={(game, options) =>
            void run(() => api.propose({ kind: 'play', game, options } as Proposal))
          }
        />
      )}

      <div className="controls">
        {opponentHere && (view.status === 'choosing' || playing) && (
          <button
            type="button"
            className="gold"
            disabled={busy || !!view.proposal}
            onClick={() => void run(() => api.propose({ kind: 'end' }))}
          >
            End Series
          </button>
        )}
        {playing && (
          <button
            type="button"
            className="red"
            disabled={busy}
            onClick={() => confirmThen('forfeit', () => void run(api.forfeit))}
          >
            {confirming === 'forfeit' ? 'Click again to forfeit' : 'Forfeit game'}
          </button>
        )}
        <button
          type="button"
          className="red"
          disabled={busy}
          onClick={() => (playing ? confirmThen('leave', () => void leave()) : void leave())}
        >
          {confirming === 'leave' ? 'Click again: you lose this game' : 'Leave table'}
        </button>
        <Link to="/play" className="button-link">
          Lobby (keep my seat)
        </Link>
      </div>

      {view.status !== 'ended' && <SeriesLog table={view} />}
      <ConnectionPanel />
      <Toasts />
    </div>
  );
}

/** The running (or last finished) game, drawn by that game's board. */
function GameArea({ table, onMove }: { table: TableView; onMove: (move: GameMove) => void }) {
  const game = gameOf(table);
  if (!game || !isPlayable(game.game)) return null;
  const info = TABLE_GAMES[game.game];
  return (
    <section className={`table-game ${game.over ? 'over' : ''}`}>
      <h2>
        {info.name}
        {game.over ? ' · final position' : ` · winner gets +${info.points}`}
      </h2>
      {renderBoard(game.game, {
        key: game.id,
        view: game.view,
        table,
        over: game.over,
        winner: game.winner,
        send: (move) => onMove({ gameId: game.id, game: game.game, move } as GameMove),
      })}
    </section>
  );
}
