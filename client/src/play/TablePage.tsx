import { useEffect, useRef, useState, type RefObject } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import {
  TABLE_GAMES,
  type GameMove,
  type Proposal,
  type TableReply,
  type Seat,
  type TableView,
} from '@group22/shared';
import { api, toastError } from './api';
import { gameOf, renderBoard, isPlayable } from './boards';
import { Invitations } from './Invitations';
import {
  FinalScoreboard,
  GamePicker,
  InviteCard,
  ProposalBanner,
  SeriesLog,
  describeResult,
  nameOf,
  other,
  seriesPoints,
} from './TableParts';
import { initials } from '../initials';
import PageBackground, { TABLE_GAME_BACKGROUNDS } from '../layout/PageBackground';
import { Toasts } from './toasts';
import { useTable } from './useTable';
import './play.css';
import './room.css';

/** /play/:code — one table: scoreboard, proposals, the game, End Series. */
export default function TablePage() {
  const { code = '' } = useParams();
  // key: going to another table starts a fresh screen (and a fresh join).
  return <TableScreen key={code} code={code.toUpperCase()} />;
}

/** The band's big title when no game is on the table. */
function statusTitle(table: TableView): string {
  switch (table.status) {
    case 'waiting':
      return 'Waiting for a player';
    case 'ended':
      return 'Series over';
    default:
      return 'Pick a game';
  }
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
          Room <span>{code}</span>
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

  const points = seriesPoints(view.history);
  const info = game ? TABLE_GAMES[game.game] : null;
  const title = info ? info.name : statusTitle(view);
  const subtitle = info
    ? game!.over
      ? 'final position'
      : `winner gets +${info.points}`
    : view.status === 'choosing'
      ? `${view.history.length} played so far`
      : '';

  // Broadcast layout: a scoreboard band, the game in the middle with the room's news beside it,
  // and the series and buttons along the bottom. Sized to the window, so nothing scrolls.
  return (
    <div className="page play table-page room">
      {/* While a game is on the table, show that game's background. */}
      {game && <PageBackground name={TABLE_GAME_BACKGROUNDS[game.game]} />}

      <header className="room-band" aria-label="Scoreboard">
        <SeatPanel table={view} seat={0} points={points[0]} />
        <div className="room-title">
          <small>
            Room {view.code}
            {view.history.length > 0 && view.status === 'playing'
              ? ` · game ${view.history.length + 1}`
              : ''}
          </small>
          <h1>{title}</h1>
          {subtitle && <span>{subtitle}</span>}
        </div>
        <SeatPanel table={view} seat={1} points={points[1]} />
      </header>

      <div className="room-main">
        <section className="room-stage">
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
        </section>

        <aside className="room-side" aria-label="Room news">
          {!connected && <div className="banner offline">Connection lost. Reconnecting...</div>}
          <p className="status-line">{statusLine(view)}</p>
          {view.status !== 'ended' && proposalBanner}
          <Invitations hideCode={view.code} />
          {view.status !== 'ended' && <SeriesLog table={view} />}
        </aside>
      </div>

      <footer className="room-bar">
        <ol className="room-series" aria-label="Series so far">
          {view.history.map((result, i) => (
            <li
              key={i}
              className={result.winner === null ? 'draw' : `seat${result.winner}`}
              title={describeResult(view, result)}
            >
              {TABLE_GAMES[result.game].name} ·{' '}
              {result.winner === null ? 'draw' : nameOf(view, result.winner)}
            </li>
          ))}
        </ol>
        <div className="room-actions">
          <Link to="/play" className="button-link">
            Lobby (keep my seat)
          </Link>
          {playing && (
            <button
              type="button"
              className="red"
              disabled={busy}
              onClick={() => confirmThen('forfeit', () => void run(api.forfeit))}
            >
              {confirming === 'forfeit' ? 'Click again to forfeit' : 'Forfeit'}
            </button>
          )}
          {opponentHere && (view.status === 'choosing' || playing) && (
            <button
              type="button"
              className="gold"
              disabled={busy || !!view.proposal}
              onClick={() => void run(() => api.propose({ kind: 'end' }))}
            >
              End series
            </button>
          )}
          <button
            type="button"
            className="red leave"
            disabled={busy}
            onClick={() => (playing ? confirmThen('leave', () => void leave()) : void leave())}
          >
            {confirming === 'leave' ? 'Click again: you lose this game' : 'Leave room'}
          </button>
        </div>
      </footer>
      <Toasts />
    </div>
  );
}

/** One side of the scoreboard band: avatar, name, online or not, series points. */
function SeatPanel({ table, seat, points }: { table: TableView; seat: Seat; points: number }) {
  const player = table.players[seat];
  return (
    <div className={`room-seat seat${seat} ${player ? '' : 'empty'}`}>
      <span className="avatar">{player ? initials(player.user.username) : '?'}</span>
      <span className="who">
        <strong>{player ? player.user.username : 'Empty seat'}</strong>
        <small>
          {seat === table.you
            ? 'You'
            : player
              ? player.online
                ? 'Online'
                : 'Offline'
              : 'Waiting for a player'}
        </small>
      </span>
      <strong className="points" aria-label={`${points} series points`}>
        {points}
      </strong>
    </div>
  );
}

/** The running (or last finished) game, drawn by that game's board. */
function GameArea({ table, onMove }: { table: TableView; onMove: (move: GameMove) => void }) {
  const ref = useRef<HTMLElement>(null);
  useFitToStage(ref);
  const game = gameOf(table);
  if (!game || !isPlayable(game.game)) return null;
  const info = TABLE_GAMES[game.game];
  return (
    <section ref={ref} className={`table-game ${game.over ? 'over' : ''}`}>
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

/** Below this a board gets too small to play, so the stage scrolls instead. */
const MIN_BOARD_SCALE = 0.5;

/**
 * Shrink a board that is bigger than the room's stage so the whole game fits without
 * scrolling, keeping its proportions (CSS zoom, so clicks and layout stay right). Re-checked
 * when the window resizes or the board changes (Battleship's placing and firing phases differ).
 */
function useFitToStage(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    const stage = el?.parentElement;
    if (!el || !stage) return;
    let frame = 0;

    const fit = () => {
      el.style.zoom = '1';
      const css = getComputedStyle(stage);
      const roomH = stage.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom);
      const roomW = stage.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
      const scale = Math.min(1, roomH / el.scrollHeight, roomW / el.scrollWidth);
      el.style.zoom = String(Math.max(MIN_BOARD_SCALE, scale));
    };
    const later = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(fit);
    };

    fit();
    const resized = new ResizeObserver(later);
    resized.observe(stage);
    const changed = new MutationObserver(later);
    changed.observe(el, { childList: true, subtree: true });
    return () => {
      cancelAnimationFrame(frame);
      resized.disconnect();
      changed.disconnect();
    };
  });
}
