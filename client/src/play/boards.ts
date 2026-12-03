import { createElement, type ComponentType, type ReactNode } from 'react';
import BattleshipBoard from './games/BattleshipBoard';
import Connect4Board from './games/Connect4Board';
import HangmanBoard from './games/HangmanBoard';
import SosBoard from './games/SosBoard';
import TicTacToeBoard from './games/TicTacToeBoard';
import TriviaBoard from './games/TriviaBoard';
import type {
  GameMoveMap,
  GameViewMap,
  PlayableGame,
  Seat,
  TableGame,
  TableView,
} from '@group22/shared';

/** What every live game board gets from the table page. */
export interface BoardProps<G extends PlayableGame> {
  view: GameViewMap[G];
  table: TableView;
  /** The game has finished: show the final position, no more moves. */
  over: boolean;
  /** Once over: who won (null = draw). */
  winner: Seat | null;
  send: (move: GameMoveMap[G]) => void;
}

/** The live board for each game. Each game's step adds one line here. */
export const BOARDS: { [G in PlayableGame]: ComponentType<BoardProps<G>> } = {
  battleship: BattleshipBoard,
  connect4: Connect4Board,
  hangman: HangmanBoard,
  sos: SosBoard,
  tictactoe: TicTacToeBoard,
  trivia: TriviaBoard,
};

export const isPlayable = (game: TableGame): boolean => game in BOARDS;

/** The table's current game without its per-game types, for code that handles any game. */
export interface AnyGame {
  game: TableGame;
  id: number;
  view: unknown;
  over: boolean;
  winner: Seat | null;
}

export const gameOf = (table: TableView): AnyGame | null => table.game as AnyGame | null;

interface AnyBoardProps {
  key: number;
  view: unknown;
  table: TableView;
  over: boolean;
  winner: Seat | null;
  send: (move: unknown) => void;
}

const anyBoards = BOARDS as unknown as Partial<Record<TableGame, ComponentType<AnyBoardProps>>>;

/** Draw the board for any game, or nothing if that game isn't built yet. */
export function renderBoard(game: TableGame, props: AnyBoardProps): ReactNode {
  const Board = anyBoards[game];
  return Board ? createElement(Board, props) : null;
}
