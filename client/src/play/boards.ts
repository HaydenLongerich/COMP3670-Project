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

export interface BoardProps<G extends PlayableGame> {
  view: GameViewMap[G];
  table: TableView;
  over: boolean;
  winner: Seat | null;
  send: (move: GameMoveMap[G]) => void;
}

//board per game
export const BOARDS: { [G in PlayableGame]: ComponentType<BoardProps<G>> } = {
  battleship: BattleshipBoard,
  connect4: Connect4Board,
  hangman: HangmanBoard,
  sos: SosBoard,
  tictactoe: TicTacToeBoard,
  trivia: TriviaBoard,
};

export const isPlayable = (game: TableGame): boolean => game in BOARDS;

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

export function renderBoard(game: TableGame, props: AnyBoardProps): ReactNode {
  const Board = anyBoards[game];
  return Board ? createElement(Board, props) : null;
}
