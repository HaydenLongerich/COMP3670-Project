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
  points: number;
  blurb: string;
  maxPlayers: number;
}

//table games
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

export const TABLE_GAME_ORDER: readonly TableGame[] = (
  Object.keys(TABLE_GAMES) as TableGame[]
).sort((a, b) => TABLE_GAMES[a].points - TABLE_GAMES[b].points);

export type ErrorStatus = 400 | 403 | 404 | 409 | 500;

export type TableReply<T = undefined> =
  { ok: true; status: 200; data: T } | { ok: false; status: ErrorStatus; error: string };

export type TableAck<T = undefined> = (reply: TableReply<T>) => void;

export type Seat = number;

export const MAX_SEATS = 4;

export interface TablePlayer {
  seat: Seat;
  user: PublicUser;
  online: boolean;
  points: number;
}

export interface GameOptionsMap {
  battleship: BattleshipOptions;
  hangman: HangmanOptions;
  sos: SosOptions;
}

export type GameOptions = GameOptionsMap[keyof GameOptionsMap];

//proposals
export type PlayProposal = {
  [G in TableGame]: {
    kind: 'play';
    game: G;
    options?: G extends keyof GameOptionsMap ? GameOptionsMap[G] : never;
  };
}[TableGame];

export type Proposal = PlayProposal | { kind: 'end' } | { kind: 'restart' };

export interface PendingProposal {
  by: Seat;
  proposal: Proposal;
  accepted: Seat[];
}

export type ResultReason = 'win' | 'draw' | 'forfeit' | 'disconnect' | 'abandoned';

export interface SeriesResult {
  game: TableGame;
  winner: Seat | null;
  winnerName: string | null;
  points: number;
  reason: ResultReason;
}

export interface GameViewMap {
  battleship: BattleshipView;
  connect4: Connect4View;
  hangman: HangmanView;
  sos: SosView;
  tictactoe: TicTacToeView;
  trivia: TriviaView;
}

export interface GameMoveMap {
  battleship: BattleshipMove;
  connect4: Connect4Move;
  hangman: HangmanMove;
  sos: SosMove;
  tictactoe: TicTacToeMove;
  trivia: TriviaMove;
}

export type PlayableGame = keyof GameViewMap & TableGame;

export type CurrentGame = {
  [G in PlayableGame]: {
    game: G;
    id: number;
    view: GameViewMap[G];
    over: boolean;
    winner: Seat | null;
    reason: ResultReason | null;
  };
}[PlayableGame];

export type GameMove = {
  [G in PlayableGame]: { gameId: number; game: G; move: GameMoveMap[G] };
}[PlayableGame];

export type TableStatus = 'waiting' | 'choosing' | 'playing' | 'ended';

//table views
export interface TableView {
  code: string;
  seq: number;
  you: Seat;
  players: (TablePlayer | null)[];
  status: TableStatus;
  friendsOnly: boolean;
  proposal: PendingProposal | null;
  history: SeriesResult[];
  game: CurrentGame | null;
}

export interface TableSummary {
  code: string;
  players: PublicUser[];
  status: TableStatus;
  game: TableGame | null;
  friendsOnly: boolean;
}

export interface TableInvite {
  from: PublicUser;
  code: string;
}

export interface Notice {
  text: string;
  tone: 'info' | 'good' | 'bad';
}

export interface Endpoint {
  address: string;
  port: number;
}

export interface ConnectionInfo {
  client: Endpoint;
  server: Endpoint;
  viaProxy: boolean;
  transport: string;
  lanAddresses: string[];
  serverPort: number;
}
