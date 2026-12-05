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
  OpenSeats,
  ProposalBanner,
  describeResult,
  othersAt,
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
      return 'Waiting for someone to join.';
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
  /** The drawer's tab; until picked, Series once a game has been played, else Room. */
  const [drawerTab, setDrawerTab] = useState<'series' | 'room' | null>(null);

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
  // Gave up a game that goes on without you (Trivia with three or more): nothing to forfeit.
  const live = view.game;
  const out = playing && live?.game === 'trivia' && live.view.out[view.you] === true;
  const othersHere = othersAt(view).length > 0;
  const proposalBanner = (
    <ProposalBanner
      table={view}
      busy={busy}
      onRespond={(accept) => void run(() => api.respond(accept))}
      onCancel={() => void run(api.cancel)}
    />
  );

  const game = gameOf(view);

  const info = game ? TABLE_GAMES[game.game] : null;
  const title = info ? info.name : statusTitle(view);
  const subtitle = info
    ? game!.over
      ? 'final position'
      : `winner gets +${info.points}`
    : view.status === 'choosing'
      ? `${view.history.length} played so far`
      : '';

  const kicker = `Room ${view.code}${playing ? ` · game ${view.history.length + 1}` : ''}`;
  const tab = drawerTab ?? (view.history.length > 0 ? 'series' : 'room');

  // Rail and drawer: the players down a slim rail on the left, the game in the middle under
  // one header line, and the series and room details in a drawer on the right. Sized to the
  // window, so the page never scrolls; only a game too big for its space scrolls inside it.
  return (
    <div className="page play table-page room">
      {/* While a game is on the table, show that game's background. */}
      {game && <PageBackground name={TABLE_GAME_BACKGROUNDS[game.game]} />}

      <nav className="room-rail" aria-label="Players">
        {view.players.map((player, seat) => (
          <RailSeat key={seat} table={view} seat={seat} />
        ))}
        <button
          type="button"
          className="red leave"
          disabled={busy}
          onClick={() => (playing ? confirmThen('leave', () => void leave()) : void leave())}
        >
          {confirming === 'leave' ? 'Sure? You lose' : 'Leave'}
        </button>
      </nav>

      <main className="room-main">
        <header className="room-head">
          <div className="room-heading">
            <small>{kicker}</small>
            <h1>
              {title}
              {subtitle && <span> · {subtitle}</span>}
            </h1>
          </div>
          <div className="room-actions">
            <Link to="/play" className="button-link">
              Lobby
            </Link>
            {playing && !out && (
              <button
                type="button"
                className="red"
                disabled={busy}
                onClick={() => confirmThen('forfeit', () => void run(api.forfeit))}
              >
                {confirming === 'forfeit' ? 'Click again to forfeit' : 'Forfeit'}
              </button>
            )}
            {othersHere && (view.status === 'choosing' || playing) && (
              <button
                type="button"
                className="gold"
                disabled={busy || !!view.proposal}
                onClick={() => void run(() => api.propose({ kind: 'end' }))}
              >
                End series
              </button>
            )}
          </div>
        </header>

        {!connected && <div className="banner offline">Connection lost. Reconnecting...</div>}
        {view.status !== 'ended' && proposalBanner}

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
          {(view.status === 'waiting' || (view.status === 'ended' && !othersHere)) && (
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
      </main>

      <aside className="room-drawer" aria-label="Series and room">
        <div className="room-tabs" role="tablist">
          {(['series', 'room'] as const).map((name) => (
            <button
              key={name}
              type="button"
              role="tab"
              aria-selected={tab === name}
              onClick={() => setDrawerTab(name)}
            >
              {name === 'series' ? 'Series' : 'Room'}
            </button>
          ))}
        </div>

        {tab === 'series' ? (
          <div className="room-panel" role="tabpanel">
            <p className="status-line">{statusLine(view)}</p>
            {view.history.length === 0 ? (
              <p className="muted">Your first game shows up here.</p>
            ) : (
              <ol className="room-series">
                {view.history.map((result, i) => (
                  <li
                    key={i}
                    className={
                      result.winner !== null
                        ? `seat${result.winner}`
                        : result.winnerName === null
                          ? 'draw'
                          : 'gone'
                    }
                  >
                    <span>{TABLE_GAMES[result.game].name}</span>
                    <strong title={describeResult(view, result)}>
                      {result.winnerName ?? 'Draw'}
                      {result.winnerName && ` +${result.points}`}
                    </strong>
                  </li>
                ))}
              </ol>
            )}
          </div>
        ) : (
          <div className="room-panel" role="tabpanel">
            <OpenSeats table={view} />
            <Invitations hideCode={view.code} />
          </div>
        )}

        <div className="room-code">
          <small>Room code</small>
          <strong>{view.code}</strong>
        </div>
      </aside>

      <Toasts />
    </div>
  );
}

const SEAT_COLORS = ['seat0', 'seat1', 'seat2', 'seat3'];

/** One seat in the rail: an avatar with the series points on it, or a dashed open seat. */
function RailSeat({ table, seat }: { table: TableView; seat: Seat }) {
  const player = table.players[seat];
  if (!player) {
    return (
      <span className="rail-seat open" title="Open seat">
        <span className="avatar" aria-hidden="true">
          +
        </span>
        <small>Open</small>
      </span>
    );
  }
  const name = player.user.username;
  const you = seat === table.you;
  const state = you ? 'you' : player.online ? 'online' : 'offline';
  return (
    <span
      className={`rail-seat ${SEAT_COLORS[seat]} ${you ? 'you' : ''} ${player.online ? '' : 'away'}`}
      title={`${name} (${state}) · ${player.points} series points`}
    >
      <span className="avatar">
        {initials(name)}
        <span className="badge" aria-label={`${player.points} series points`}>
          {player.points}
        </span>
      </span>
      <small>{you ? 'You' : name}</small>
    </span>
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
