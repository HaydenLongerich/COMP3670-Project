// Local multiplayer: two players at a "table" on the same server
// (two windows on one laptop, or laptops/phones on the same Wi-Fi).
//
// This is a small application-layer protocol on top of Socket.IO (WebSocket over TCP),
// built the way the lectures describe protocols:
//   - Client-server (Lect2 slide 4): the host's server is the referee; browsers are clients.
//   - Request/reply with status codes (HTTP, Lect2 slide 23): every request gets a reply like
//     { status: 200 } or { status: 403, error: "Not your turn" }.
//   - Sequence numbers (TCP, Lect4 slides 29-30): every state message is numbered, so a
//     client never shows an older state after a newer one.
//
// Series rules come from Adam's game design doc: Tic Tac Toe 1 pt, Hangman 2, Connect 4 3,
// Battleship 3, Trivia Royale 5 (SOS, added later, is 2). Both players must agree to start a
// game, replay one, or end the series. Each game adds its own view + move types to the two
// maps below.
import type { BattleshipMove, BattleshipOptions, BattleshipView } from './games/battleship';
import type { Connect4Move, Connect4View } from './games/connect4';
import type { HangmanMove, HangmanOptions, HangmanView } from './games/hangman';
import type { SosMove, SosOptions, SosView } from './games/sos';
import type { TicTacToeMove, TicTacToeView } from './games/tictactoe';
import type { TriviaMove, TriviaView } from './games/trivia';
import type { GameType, PublicUser } from './models';

export type TableGame = Extract<
  GameType,
  'tictactoe' | 'connect4' | 'hangman' | 'battleship' | 'trivia' | 'sos'
>;

export interface TableGameInfo {
  name: string;
  /** Series points the winner gets. */
  points: number;
  blurb: string;
  /** Most players one game can take. Every game needs at least 2. */
  maxPlayers: number;
}

/** Written in order of points (fewest first); ties keep the order they are written in. */
export const TABLE_GAMES: Record<TableGame, TableGameInfo> = {
  tictactoe: { name: 'Tic Tac Toe', points: 1, blurb: 'Get three in a row.', maxPlayers: 2 },
  hangman: {
    name: 'Hangman',
    points: 2,
    blurb: 'One picks a word, the other guesses it.',
    maxPlayers: 2,
  },
  sos: { name: 'SOS', points: 2, blurb: 'Write S or O and spell out S-O-S lines.', maxPlayers: 2 },
  connect4: { name: 'Connect 4', points: 3, blurb: 'Drop discs and connect four.', maxPlayers: 2 },
  battleship: {
    name: 'Battleship',
    points: 3,
    blurb: 'Hide your fleet and sink theirs.',
    maxPlayers: 2,
  },
  trivia: {
    name: 'Trivia Royale',
    points: 5,
    blurb: '10 questions, 15 seconds each.',
    maxPlayers: 4,
  },
};

/**
 * The order games appear everywhere (Home, the Play lobby, the game picker, profiles): by
 * series points, fewest first. Sorted here so a new game lands in the right place by itself.
 */
export const TABLE_GAME_ORDER: readonly TableGame[] = (
  Object.keys(TABLE_GAMES) as TableGame[]
).sort((a, b) => TABLE_GAMES[a].points - TABLE_GAMES[b].points);

// ---- Replies: an HTTP-style status code plus data or an error (Lect2 slide 23) -----------
// The slide shows a few sample codes (200, 301, 400, 404, 505); 403, 409 and 500 are
// standard HTTP codes too.

export type ErrorStatus =
  | 400 // Bad Request: the request doesn't make sense (bad move, unknown game)
  | 403 // Forbidden: not allowed right now (not your turn, not your proposal)
  | 404 // Not Found: no such table
  | 409 // Conflict: clashes with the current state (seat taken, game already over)
  | 500; // Internal Server Error

export type TableReply<T = undefined> =
  { ok: true; status: 200; data: T } | { ok: false; status: ErrorStatus; error: string };

export type TableAck<T = undefined> = (reply: TableReply<T>) => void;

// ---- Tables, series and proposals ---------------------------------------------------------

/**
 * Seat 0 hosted the room; the others joined it, in order. A room seats up to MAX_SEATS. When a
 * new game starts the players move up to fill any empty seat, so a game always uses seats
 * 0, 1, ... with no gaps, and two-player games always use seats 0 and 1.
 */
export type Seat = number;

/** Most players one room can seat. */
export const MAX_SEATS = 4;

export interface TablePlayer {
  seat: Seat;
  user: PublicUser;
  online: boolean;
  /** Series points so far. */
  points: number;
}

/** Setup choices a game can be proposed with (Battleship's board, Hangman's rounds). */
export interface GameOptionsMap {
  battleship: BattleshipOptions;
  hangman: HangmanOptions;
  sos: SosOptions;
}

export type GameOptions = GameOptionsMap[keyof GameOptionsMap];

/** Start a game (or replay the last one). `options` = that game's setup, if it has one. */
export type PlayProposal = {
  [G in TableGame]: {
    kind: 'play';
    game: G;
    options?: G extends keyof GameOptionsMap ? GameOptionsMap[G] : never;
  };
}[TableGame];

/** Something one player asks and the other has to accept. */
export type Proposal =
  | PlayProposal
  | { kind: 'end' } // End Series
  | { kind: 'restart' }; // new series after one ended

export interface PendingProposal {
  by: Seat;
  proposal: Proposal;
  /** Who has said yes so far. It goes ahead once everyone else at the table has. */
  accepted: Seat[];
}

export type ResultReason = 'win' | 'draw' | 'forfeit' | 'disconnect' | 'abandoned';

/** One finished game in the series. */
export interface SeriesResult {
  game: TableGame;
  /** null = nobody won (draw, or abandoned by End Series), or the winner has since left. */
  winner: Seat | null;
  /** The winner's name, kept after they leave. null = nobody won. */
  winnerName: string | null;
  /** Series points the winner got for it. */
  points: number;
  reason: ResultReason;
}

/** What each player may see of a game, keyed by game. Hidden information stays on the server. */
export interface GameViewMap {
  battleship: BattleshipView;
  connect4: Connect4View;
  hangman: HangmanView;
  sos: SosView;
  tictactoe: TicTacToeView;
  trivia: TriviaView;
}

/** The moves each game accepts, keyed by game. */
export interface GameMoveMap {
  battleship: BattleshipMove;
  connect4: Connect4Move;
  hangman: HangmanMove;
  sos: SosMove;
  tictactoe: TicTacToeMove;
  trivia: TriviaMove;
}

/** Games that are implemented so far (they have a view type). */
export type PlayableGame = keyof GameViewMap & TableGame;

export type CurrentGame = {
  [G in PlayableGame]: {
    game: G;
    /** Goes up by one every time a game starts at this table. */
    id: number;
    view: GameViewMap[G];
    over: boolean;
    /** Only meaningful once `over` is true. null = draw / no winner. */
    winner: Seat | null;
    reason: ResultReason | null;
  };
}[PlayableGame];

/**
 * A move. `gameId` and `game` let the server reject a late move meant for a game
 * that has already finished (409) instead of applying it to the next one.
 */
export type GameMove = {
  [G in PlayableGame]: { gameId: number; game: G; move: GameMoveMap[G] };
}[PlayableGame];

export type TableStatus =
  | 'waiting' // only one player at the table
  | 'choosing' // two or more seated, no game running
  | 'playing' // a game is running
  | 'ended'; // series over, final scoreboard showing

/** Everything one player sees of their table. Sent again after every change. */
export interface TableView {
  code: string;
  /**
   * Goes up by one with every change at this table. A client keeps the highest seq it has
   * seen and ignores anything older, like TCP uses sequence numbers to keep data in order.
   */
  seq: number;
  you: Seat;
  /** Index = seat, MAX_SEATS long. null = empty seat. */
  players: (TablePlayer | null)[];
  status: TableStatus;
  /**
   * Only friends of the player sitting here can take the free seat (the default). Either
   * player can switch the table to "anyone with the code".
   */
  friendsOnly: boolean;
  proposal: PendingProposal | null;
  history: SeriesResult[];
  /** The running game, or the last finished one (so its final board stays visible). */
  game: CurrentGame | null;
}

/** One row in the lobby's list of tables. */
export interface TableSummary {
  code: string;
  players: PublicUser[];
  status: TableStatus;
  /** Game being played right now, if any. */
  game: TableGame | null;
  /** A friends-only table is only listed for the friends of the players sitting there. */
  friendsOnly: boolean;
}

/** A friend asked you to sit at their table. */
export interface TableInvite {
  from: PublicUser;
  code: string;
}

export interface Notice {
  text: string;
  tone: 'info' | 'good' | 'bad';
}

// ---- Connection details for the "your connection" panel ------------------------------------

export interface Endpoint {
  address: string;
  port: number;
}

/**
 * Your connection as the server sees it. A TCP connection is identified by the 4-tuple
 * (client IP, client port, server IP, server port) (TCP demux, Lect4 slides 17-18).
 */
export interface ConnectionInfo {
  client: Endpoint;
  server: Endpoint;
  /** True when the Vite dev server sits in between, forwarding your connection (npm run dev). */
  viaProxy: boolean;
  /** "websocket", or "polling" before the upgrade. */
  transport: string;
  /** This server's LAN IPv4 addresses (Lect5 slides 22-23), e.g. 192.168.1.23. */
  lanAddresses: string[];
  /** The port the game server listens on. */
  serverPort: number;
}
