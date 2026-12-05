// The pieces of the table page: scoreboard, proposals, game picker, series log,
// invite card and the final scoreboard.
import { useState } from 'react';
import {
  BATTLESHIP_SIZES,
  BATTLESHIP_SIZE_RULES,
  DEFAULT_BATTLESHIP_OPTIONS,
  HANGMAN_ROUNDS,
  DEFAULT_SOS_OPTIONS,
  MAX_SEATS,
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
  type TableGame,
  type SeriesResult,
  type TablePlayer,
  type TableView,
} from '@group22/shared';
import { useFriends } from '../friends/useFriends';
import { api, toastError } from './api';
import { onThisComputer, useConnectionInfo } from './connection';
import { toast } from './toasts';
import { isPlayable } from './boards';
import { initials } from '../initials';

/** A seat's name, "Player 2" for an empty seat. */
export function nameOf(table: TableView, seat: Seat): string {
  return table.players[seat]?.user.username ?? `Player ${seat + 1}`;
}

/** Everyone sitting at the table, in seat order. */
export function seatedPlayers(table: TableView): TablePlayer[] {
  return table.players.filter((player) => player !== null);
}

/** Everyone at the table except you. */
export function othersAt(table: TableView): TablePlayer[] {
  return seatedPlayers(table).filter((player) => player.seat !== table.you);
}

/** "mimi", "mimi and drew", "mimi, drew and sam". */
export function listNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/**
 * Series points by name, best first: everyone seated, plus anyone who won something and has
 * since left (their wins are kept by name).
 */
export function standings(table: TableView): { name: string; seat: Seat | null; points: number }[] {
  const rows = new Map<string, { name: string; seat: Seat | null; points: number }>();
  for (const player of seatedPlayers(table)) {
    rows.set(player.user.username, { name: player.user.username, seat: player.seat, points: 0 });
  }
  for (const result of table.history) {
    if (result.winnerName === null) continue;
    const row = rows.get(result.winnerName) ?? { name: result.winnerName, seat: null, points: 0 };
    row.points += result.points;
    rows.set(result.winnerName, row);
  }
  return [...rows.values()].sort((a, b) => b.points - a.points);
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
  if (result.winnerName === null) return `${game}: draw`;
  const who = result.winner === table.you ? 'You' : result.winnerName;
  const how =
    result.reason === 'forfeit'
      ? ' by forfeit'
      : result.reason === 'disconnect'
        ? ' (opponent disconnected)'
        : '';
  return `${who} won ${game}${how} (${pts(result.points)})`;
}

/** The link to this room that works for others: the LAN address in LAN mode. */
function useRoomLink(table: TableView): string {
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
  return lanLinks[0] ?? here;
}

function CopyLink({ table }: { table: TableView }) {
  const link = useRoomLink(table);
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard only works on https or localhost. The room code is on screen instead.
    }
  }

  return (
    <button type="button" className="invite-copy" onClick={copy} title={link}>
      {copied ? 'Copied!' : 'Copy link'}
    </button>
  );
}

export function InviteCard({ table }: { table: TableView }) {
  return (
    <div className="invite-card">
      <div className="invite-code" aria-label={`Room code ${table.code}`}>
        {Array.from(table.code).map((letter, i) => (
          <span key={i} aria-hidden="true">
            {letter}
          </span>
        ))}
      </div>
      <div className="invite-actions">
        <CopyLink table={table} />
        <WhoCanJoin table={table} />
      </div>
      <FriendInvites table={table} />
    </div>
  );
}

/** Beside the game, while a room of 2 or 3 still has seats: the code, a link and friends. */
export function OpenSeats({ table }: { table: TableView }) {
  const free = MAX_SEATS - seatedPlayers(table).length;
  if (free <= 0) return null;
  return (
    <div className="open-seats">
      <p>
        <strong>{free} more can join</strong> with code <span className="code">{table.code}</span>
      </p>
      <div className="invite-actions">
        <CopyLink table={table} />
        <WhoCanJoin table={table} />
      </div>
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
    <div className="invite-privacy" role="group" aria-label="Who can join">
      <button
        type="button"
        aria-pressed={table.friendsOnly}
        disabled={busy || table.friendsOnly}
        onClick={() => void choose(true)}
      >
        Friends
      </button>
      <button
        type="button"
        aria-pressed={!table.friendsOnly}
        disabled={busy || !table.friendsOnly}
        onClick={() => void choose(false)}
      >
        Anyone
      </button>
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

  // Nobody to invite: say nothing (the code and link are enough).
  if (online.length === 0) return null;
  return (
    <ul className="invite-friends" aria-label="Invite a friend">
      {online.map((friend) => {
        const here = friend.table?.code === table.code;
        return (
          <li key={friend.user.id}>
            <span className="avatar" aria-hidden="true">
              {initials(friend.user.username)}
            </span>
            <span className="name">{friend.user.username}</span>
            <button type="button" disabled={busy || here} onClick={() => void invite(friend)}>
              {here ? 'Here' : 'Invite'}
            </button>
          </li>
        );
      })}
    </ul>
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

  // Everyone except whoever asked has to say yes.
  const toAnswer = seatedPlayers(table).filter(
    (player) => player.seat !== pending.by && !pending.accepted.includes(player.seat),
  );
  const waitingFor = listNames(
    toAnswer.filter((p) => p.seat !== table.you).map((p) => p.user.username),
  );

  if (pending.by === table.you) {
    return (
      <div className="banner outgoing">
        Waiting for {waitingFor || 'the others'} to answer:{' '}
        {describeProposal(pending.proposal, table)}
        <button type="button" disabled={busy} onClick={onCancel}>
          Cancel
        </button>
      </div>
    );
  }

  if (pending.accepted.includes(table.you)) {
    return (
      <div className="banner outgoing">
        You said yes to {describeProposal(pending.proposal, table)}. Waiting for {waitingFor}.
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
  const seated = seatedPlayers(table).length;
  // Hangman's "who picks first" is between you and your one opponent.
  const opponent = othersAt(table)[0]?.seat ?? table.you;
  // Battleship's setup, kept here so "Play again" reuses it.
  const [battleship, setBattleship] = useState<BattleshipOptions>(DEFAULT_BATTLESHIP_OPTIONS);
  const [hangman, setHangman] = useState<HangmanSetupChoice>(DEFAULT_HANGMAN_CHOICE);
  const [sos, setSos] = useState<SosOptions>(DEFAULT_SOS_OPTIONS);
  const setupFor = (game: TableGame): GameOptions | undefined => {
    if (game === 'battleship') return battleship;
    if (game === 'sos') return sos;
    if (game === 'hangman') {
      const first = hangman.first === 'me' ? table.you : opponent;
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
          const fits = seated <= info.maxPlayers;
          const ready = isPlayable(game) && fits;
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
                  them={nameOf(table, opponent)}
                  onChange={setHangman}
                />
              )}
              <button
                type="button"
                className="gold"
                disabled={!ready || busy || waitingOnMe}
                onClick={() => onPropose(game, setupFor(game))}
              >
                {!fits
                  ? `${info.maxPlayers} players only`
                  : !ready
                    ? 'Coming soon'
                    : lastGame === game
                      ? 'Play again'
                      : 'Propose'}
              </button>
            </div>
          );
        })}
      </div>
      <p className="muted small">
        {seated > 2
          ? 'Everyone has to accept before a game starts.'
          : 'The other player has to accept before a game starts.'}
      </p>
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
  const rows = standings(table);
  const othersHere = othersAt(table).length > 0;
  const [top, next] = rows;
  const myName = table.players[table.you]?.user.username;
  const headline =
    !top || (next && next.points === top.points)
      ? "It's a tie!"
      : top.name === myName
        ? 'You won the series!'
        : `${top.name} won the series`;

  const card = (
    <div className="card final">
      <h2>SERIES OVER</h2>
      <p className="headline">{headline}</p>
      <div className={`final-scores ${rows.length > 2 ? 'many' : ''}`}>
        {rows.map((row, i) => (
          <div key={row.name} className="final-row">
            {i > 0 && rows.length === 2 && <span className="dash">-</span>}
            <div>
              <span className="name">
                {row.name === myName ? 'You' : row.seat === null ? `${row.name} (left)` : row.name}
              </span>
              <span className={`score ${row.name === myName ? 'seat-me' : 'seat-them'}`}>
                {row.points}
              </span>
            </div>
          </div>
        ))}
      </div>
      <SeriesLog table={table} />
      {proposalBanner}
      <div className="controls">
        {othersHere && (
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

  if (!othersHere) return card;
  return (
    <div className="overlay" role="dialog" aria-label="Final scoreboard">
      {card}
    </div>
  );
}
