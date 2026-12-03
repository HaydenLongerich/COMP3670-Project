// The pieces of the table page: scoreboard, proposals, game picker, series log,
// invite card and the final scoreboard.
import { useState } from 'react';
import { Link } from 'react-router';
import {
  BATTLESHIP_SIZES,
  BATTLESHIP_SIZE_RULES,
  DEFAULT_BATTLESHIP_OPTIONS,
  HANGMAN_ROUNDS,
  DEFAULT_SOS_OPTIONS,
  SOS_SIZES,
  SOS_SIZE_RULES,
  TABLE_GAMES,
  TABLE_GAME_ORDER,
  describeBattleshipOptions,
  describeHangmanOptions,
  describeSosOptions,
  type BattleshipOptions,
  type HangmanOptions,
  type SosOptions,
  type Friend,
  type GameOptions,
  type Proposal,
  type Seat,
  type SeriesResult,
  type TableGame,
  type TableView,
} from '@group22/shared';
import { useFriends } from '../friends/useFriends';
import { api, toastError } from './api';
import { onThisComputer, useConnectionInfo } from './connection';
import { toast } from './toasts';
import { isPlayable } from './boards';
import { initials } from '../initials';

export const other = (seat: Seat): Seat => (seat === 0 ? 1 : 0);

/** A seat's name, "Player 2" for an empty seat. */
export function nameOf(table: TableView, seat: Seat): string {
  return table.players[seat]?.user.username ?? `Player ${seat + 1}`;
}

/** Series points per seat, counted from the results (still right if a player has left). */
export function seriesPoints(history: SeriesResult[]): [number, number] {
  const points: [number, number] = [0, 0];
  for (const result of history) if (result.winner !== null) points[result.winner] += result.points;
  return points;
}

const pts = (n: number) => `+${n} ${n === 1 ? 'point' : 'points'}`;

export function describeProposal(proposal: Proposal, table: TableView): string {
  if (proposal.kind === 'play') {
    const info = TABLE_GAMES[proposal.game];
    let setup = '';
    if (proposal.game === 'battleship' && proposal.options) {
      setup = `, ${describeBattleshipOptions(proposal.options)}`;
    } else if (proposal.game === 'sos' && proposal.options) {
      setup = `, ${describeSosOptions(proposal.options)}`;
    } else if (proposal.game === 'hangman' && proposal.options) {
      setup = `, ${describeHangmanOptions(proposal.options, (seat) => nameOf(table, seat))}`;
    }
    return `play ${info.name} (${pts(info.points)}${setup})`;
  }
  return proposal.kind === 'end' ? 'end the series' : 'start a new series';
}

/** "You won Connect 4 (+3 points)", "Draw", "mimi won Battleship by forfeit"... */
export function describeResult(table: TableView, result: SeriesResult): string {
  const game = TABLE_GAMES[result.game].name;
  if (result.reason === 'abandoned') return `${game} was stopped (series ended)`;
  if (result.winner === null) return `${game}: draw`;
  const who = result.winner === table.you ? 'You' : nameOf(table, result.winner);
  const how =
    result.reason === 'forfeit'
      ? ' by forfeit'
      : result.reason === 'disconnect'
        ? ' (opponent disconnected)'
        : '';
  return `${who} won ${game}${how} (${pts(result.points)})`;
}

export function Scoreboard({ table }: { table: TableView }) {
  const points = seriesPoints(table.history);
  return (
    <div className="scoreboard">
      {([0, 1] as const).map((seat) => {
        const player = table.players[seat];
        return (
          <div key={seat} className={`seat-card seat${seat} ${player ? '' : 'empty'}`}>
            <div className="avatar">{player ? initials(player.user.username) : '?'}</div>
            <h2>
              {player ? player.user.username : 'Empty seat'}
              {seat === table.you && <span className="you"> (you)</span>}
            </h2>
            <p className={`presence ${player?.online ? 'online' : 'offline'}`}>
              {player ? (player.online ? '● online' : '● offline') : 'waiting...'}
            </p>
            <div className="points">{points[seat]}</div>
            <span className="muted">series points</span>
          </div>
        );
      })}
    </div>
  );
}

export function InviteCard({ table }: { table: TableView }) {
  const info = useConnectionInfo();
  const here = `${window.location.origin}/play/${table.code}`;
  // "localhost" only ever means this computer (Lect5 slides 22-23). In LAN mode (npm run lan)
  // the page comes straight from the game server, so a phone or laptop on the same Wi-Fi can
  // open the same port at this computer's LAN address instead. In npm run dev the page comes
  // from Vite, which only listens on this computer, so there's no link for other devices.
  const local = onThisComputer();
  const lanLinks =
    local && info && !info.viaProxy
      ? info.lanAddresses.map((ip) => `http://${ip}:${info.serverPort}/play/${table.code}`)
      : [];
  const link = lanLinks[0] ?? here;
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard only works on https or localhost. The link is on screen to copy by hand.
    }
  }

  return (
    <div className="card invite">
      <h2>Waiting for a second player</h2>
      <p>Tell them this room code:</p>
      <div className="code big">{table.code}</div>
      <p className="muted">
        They open <strong>Play</strong>, type the code and press Join. Or send them the link:
      </p>
      <p>
        <code className="link">{link}</code>{' '}
        <button type="button" onClick={copy}>
          {copied ? 'Copied!' : 'Copy link'}
        </button>
      </p>
      {lanLinks.length > 0 && (
        <p className="muted small">
          That link works on phones and laptops on the same Wi-Fi as this computer.
          {lanLinks.length > 1 && <> It might also be: {lanLinks.slice(1).join(', ')}.</>}
        </p>
      )}
      {local && info?.viaProxy && (
        <p className="muted small">
          This link only works on this computer. To play with a phone or another laptop on your
          Wi-Fi, stop <code>npm run dev</code> and run <code>npm run lan</code> instead.
        </p>
      )}
      <p className="muted small">
        Testing on one computer? Open a private (incognito) window
        {lanLinks.length > 0 && (
          <>
            {' '}
            at <code>{here}</code>
          </>
        )}
        , log in with a second account, add each other as friends (or pick "Anyone with the code"
        below), and join from there.
      </p>

      <WhoCanJoin table={table} />
      <FriendInvites table={table} />
    </div>
  );
}

/**
 * Friends only (the default) or anyone with the code. The server enforces it: anyone else
 * trying to sit down gets "403 · ... friends only", and the table isn't listed for them.
 */
function WhoCanJoin({ table }: { table: TableView }) {
  const [busy, setBusy] = useState(false);
  async function choose(friendsOnly: boolean) {
    setBusy(true);
    toastError(await api.privacy(friendsOnly));
    setBusy(false);
  }
  return (
    <div className="who-can-join">
      <p className="muted small">Who can join:</p>
      <div className="choice" role="group" aria-label="Who can join">
        <button
          type="button"
          className={table.friendsOnly ? 'chosen' : ''}
          aria-pressed={table.friendsOnly}
          disabled={busy || table.friendsOnly}
          onClick={() => void choose(true)}
        >
          Friends only
        </button>
        <button
          type="button"
          className={table.friendsOnly ? '' : 'chosen'}
          aria-pressed={!table.friendsOnly}
          disabled={busy || !table.friendsOnly}
          onClick={() => void choose(false)}
        >
          Anyone with the code
        </button>
      </div>
    </div>
  );
}

/** Your online friends, each with an Invite button. The invite pops up on their screen. */
function FriendInvites({ table }: { table: TableView }) {
  const { view } = useFriends();
  const [busy, setBusy] = useState(false);
  if (view === null) return null;
  const online = view.friends.filter((friend) => friend.online);

  async function invite(friend: Friend) {
    setBusy(true);
    const reply = await api.invite(friend.user.id);
    setBusy(false);
    if (reply.ok) toast(`Invited ${friend.user.username}.`, 'good');
    else toastError(reply);
  }

  return (
    <div className="friend-invites">
      <h3>Invite a friend</h3>
      {online.length === 0 ? (
        <p className="muted small">
          None of your friends are online. <Link to="/friends">Add friends</Link>
        </p>
      ) : (
        <ul>
          {online.map((friend) => {
            const here = friend.table?.code === table.code;
            return (
              <li key={friend.user.id}>
                <span className="name">{friend.user.username}</span>
                <span className="muted small">
                  {here ? 'in this room' : friend.table ? 'in another room' : 'online'}
                </span>
                <button type="button" disabled={busy || here} onClick={() => void invite(friend)}>
                  Invite
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function ProposalBanner({
  table,
  busy,
  onRespond,
  onCancel,
}: {
  table: TableView;
  busy: boolean;
  onRespond: (accept: boolean) => void;
  onCancel: () => void;
}) {
  const pending = table.proposal;
  if (!pending) return null;

  if (pending.by === table.you) {
    return (
      <div className="banner outgoing">
        Waiting for {nameOf(table, other(table.you))} to answer:{' '}
        {describeProposal(pending.proposal, table)}
        <button type="button" disabled={busy} onClick={onCancel}>
          Cancel
        </button>
      </div>
    );
  }

  return (
    <div className="banner incoming">
      <strong>{nameOf(table, pending.by)}</strong> wants to{' '}
      {describeProposal(pending.proposal, table)}.
      <span className="actions">
        <button type="button" className="green" disabled={busy} onClick={() => onRespond(true)}>
          Accept
        </button>
        <button type="button" className="red" disabled={busy} onClick={() => onRespond(false)}>
          Decline
        </button>
      </span>
    </div>
  );
}

export function GamePicker({
  table,
  busy,
  onPropose,
}: {
  table: TableView;
  busy: boolean;
  onPropose: (game: TableGame, options?: GameOptions) => void;
}) {
  const lastGame = table.history.at(-1)?.game;
  const waitingOnMe = !!table.proposal;
  // Battleship's setup, kept here so "Play again" reuses it.
  const [battleship, setBattleship] = useState<BattleshipOptions>(DEFAULT_BATTLESHIP_OPTIONS);
  const [hangman, setHangman] = useState<HangmanSetupChoice>(DEFAULT_HANGMAN_CHOICE);
  const [sos, setSos] = useState<SosOptions>(DEFAULT_SOS_OPTIONS);
  const setupFor = (game: TableGame): GameOptions | undefined => {
    if (game === 'battleship') return battleship;
    if (game === 'sos') return sos;
    if (game === 'hangman') {
      const first = hangman.first === 'me' ? table.you : other(table.you);
      return { rounds: hangman.rounds, order: hangman.order, first };
    }
    return undefined;
  };
  return (
    <div className="picker">
      <h2>{table.history.length === 0 ? 'Pick the first game' : 'Pick the next game'}</h2>
      <div className="picks">
        {TABLE_GAME_ORDER.map((game) => {
          const info = TABLE_GAMES[game];
          const ready = isPlayable(game);
          return (
            <div key={game} className={`pick ${ready ? '' : 'soon'}`}>
              <h3>{info.name}</h3>
              <p className="reward">{pts(info.points)}</p>
              <p className="muted">{info.blurb}</p>
              {game === 'battleship' && ready && (
                <BattleshipSetup options={battleship} onChange={setBattleship} />
              )}
              {game === 'sos' && ready && <SosSetup options={sos} onChange={setSos} />}
              {game === 'hangman' && ready && (
                <HangmanSetup
                  choice={hangman}
                  them={nameOf(table, other(table.you))}
                  onChange={setHangman}
                />
              )}
              <button
                type="button"
                className="gold"
                disabled={!ready || busy || waitingOnMe}
                onClick={() => onPropose(game, setupFor(game))}
              >
                {!ready ? 'Coming soon' : lastGame === game ? 'Play again' : 'Propose'}
              </button>
            </div>
          );
        })}
      </div>
      <p className="muted small">The other player has to accept before a game starts.</p>
    </div>
  );
}

/** Battleship's setup on its picker card: board size and the one-square ships. */
function BattleshipSetup({
  options,
  onChange,
}: {
  options: BattleshipOptions;
  onChange: (options: BattleshipOptions) => void;
}) {
  return (
    <div className="game-setup">
      <div className="setup-sizes" role="radiogroup" aria-label="Board size">
        {BATTLESHIP_SIZES.map((size) => {
          const rules = BATTLESHIP_SIZE_RULES[size];
          return (
            <button
              key={size}
              type="button"
              role="radio"
              aria-checked={options.size === size}
              className={options.size === size ? 'chosen' : ''}
              title={`${rules.squares}x${rules.squares}, ${rules.fleet.length} ships`}
              onClick={() => onChange({ ...options, size })}
            >
              {rules.label}
            </button>
          );
        })}
      </div>
      <label className="setup-toggle">
        <input
          type="checkbox"
          checked={options.smallShips}
          onChange={(event) => onChange({ ...options, smallShips: event.target.checked })}
        />
        <span title="One-square boats: longer games">
          Small ships (+{BATTLESHIP_SIZE_RULES[options.size].smallShips})
        </span>
      </label>
    </div>
  );
}

/** SOS's setup on its picker card: grid size, how to win, and the extra turn. */
function SosSetup({
  options,
  onChange,
}: {
  options: SosOptions;
  onChange: (options: SosOptions) => void;
}) {
  const first = options.mode === 'first';
  return (
    <div className="game-setup">
      <Choice
        label="Grid size"
        value={options.size}
        options={SOS_SIZES.map((size) => {
          const n = SOS_SIZE_RULES[size].squares;
          return { value: size, label: SOS_SIZE_RULES[size].label, title: `${n}x${n} grid` };
        })}
        onChange={(size) => onChange({ ...options, size })}
      />
      <Choice
        label="How to win"
        value={options.mode}
        options={[
          { value: 'most', label: 'Most SOSs', title: 'Play until the grid is full' },
          { value: 'first', label: 'First SOS', title: 'The first SOS wins straight away' },
        ]}
        onChange={(mode) => onChange({ ...options, mode })}
      />
      <label className="setup-toggle">
        <input
          type="checkbox"
          checked={options.bonus && !first}
          disabled={first}
          onChange={(event) => onChange({ ...options, bonus: event.target.checked })}
        />
        <span title="Making an SOS gives you another turn">Extra turn for an SOS</span>
      </label>
    </div>
  );
}

/** Hangman's setup as the proposer sees it: "me" / "them" rather than seats. */
interface HangmanSetupChoice {
  rounds: HangmanOptions['rounds'];
  order: HangmanOptions['order'];
  first: 'me' | 'them';
}

const DEFAULT_HANGMAN_CHOICE: HangmanSetupChoice = { rounds: 1, order: 'alternate', first: 'me' };

/** A row of buttons where one is chosen. */
function Choice<T extends string | number>({
  label,
  caption,
  value,
  options,
  disabled = false,
  onChange,
}: {
  label: string;
  /** Short text in front of the buttons, like "Rounds". */
  caption?: string;
  value: T;
  options: { value: T; label: string; title?: string }[];
  disabled?: boolean;
  onChange: (value: T) => void;
}) {
  return (
    <div className="setup-sizes" role="radiogroup" aria-label={label}>
      {caption && <span className="setup-caption">{caption}</span>}
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          className={value === option.value ? 'chosen' : ''}
          title={option.title}
          disabled={disabled}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** Hangman's setup on its picker card: rounds, how the word picker is chosen, who goes first. */
function HangmanSetup({
  choice,
  them,
  onChange,
}: {
  choice: HangmanSetupChoice;
  them: string;
  onChange: (choice: HangmanSetupChoice) => void;
}) {
  const random = choice.order === 'random';
  return (
    <div className="game-setup">
      <Choice
        label="Rounds"
        caption="Rounds"
        value={choice.rounds}
        options={HANGMAN_ROUNDS.map((rounds) => ({
          value: rounds,
          label: String(rounds),
          title: rounds === 1 ? 'One round' : `Best of ${rounds} rounds`,
        }))}
        onChange={(rounds) => onChange({ ...choice, rounds })}
      />
      <Choice
        label="Who picks the word"
        value={choice.order}
        options={[
          { value: 'alternate', label: 'Take turns', title: 'The word picker swaps each round' },
          { value: 'random', label: 'Random', title: 'The word picker is drawn each round' },
        ]}
        onChange={(order) => onChange({ ...choice, order })}
      />
      <Choice
        label="Who picks first"
        value={choice.first}
        disabled={random}
        options={[
          { value: 'me', label: 'Me first', title: 'You pick the first word' },
          { value: 'them', label: 'Them first', title: `${them} picks the first word` },
        ]}
        onChange={(first) => onChange({ ...choice, first })}
      />
    </div>
  );
}

export function SeriesLog({ table }: { table: TableView }) {
  if (table.history.length === 0) return null;
  return (
    <div className="series-log">
      <h3>This series</h3>
      <ol>
        {table.history.map((result, i) => (
          <li key={i}>{describeResult(table, result)}</li>
        ))}
      </ol>
    </div>
  );
}

/**
 * The final scoreboard. When both players agreed to End Series it pops up in the middle
 * of the screen (Adam's design). When the opponent left, it sits inline above the
 * invite card instead, so a new opponent can join.
 */
export function FinalScoreboard({
  table,
  busy,
  onRestart,
  onLeave,
  proposalBanner,
}: {
  table: TableView;
  busy: boolean;
  onRestart: () => void;
  onLeave: () => void;
  proposalBanner: React.ReactNode;
}) {
  const points = seriesPoints(table.history);
  const me = table.you;
  const them = other(me);
  const opponentHere = table.players[them] !== null;
  const headline =
    points[me] === points[them]
      ? "It's a tie!"
      : points[me] > points[them]
        ? 'You won the series!'
        : `${opponentHere ? nameOf(table, them) : 'Your opponent'} won the series`;

  const card = (
    <div className="card final">
      <h2>SERIES OVER</h2>
      <p className="headline">{headline}</p>
      <div className="final-scores">
        <div>
          <span className="name">You</span>
          <span className="score seat-me">{points[me]}</span>
        </div>
        <span className="dash">-</span>
        <div>
          <span className="name">{opponentHere ? nameOf(table, them) : 'Opponent (left)'}</span>
          <span className="score seat-them">{points[them]}</span>
        </div>
      </div>
      <SeriesLog table={table} />
      {proposalBanner}
      <div className="controls">
        {opponentHere && (
          <button
            type="button"
            className="gold"
            disabled={busy || !!table.proposal}
            onClick={onRestart}
          >
            New series
          </button>
        )}
        <button type="button" className="red" disabled={busy} onClick={onLeave}>
          Leave room
        </button>
      </div>
    </div>
  );

  if (!opponentHere) return card;
  return (
    <div className="overlay" role="dialog" aria-label="Final scoreboard">
      {card}
    </div>
  );
}
