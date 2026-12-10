import type { GameMoveMap, GameViewMap, PlayableGame, TableGame } from '@group22/shared';
import type { GameEngine } from './engine';
import { battleship } from './games/battleship';
import { connect4 } from './games/connect4';
import { hangman } from './games/hangman';
import { sos } from './games/sos';
import { ticTacToe } from './games/tictactoe';
import { trivia } from './games/trivia';

type EngineFor<G extends PlayableGame> = GameEngine<unknown, GameMoveMap[G], GameViewMap[G]>;
export type AnyEngine = GameEngine<unknown, unknown, unknown>;

//All engines
const ENGINES: { [G in PlayableGame]: EngineFor<G> } = {
  battleship,
  connect4,
  hangman,
  sos,
  tictactoe: ticTacToe,
  trivia,
};

export function engineFor(game: TableGame): AnyEngine | undefined {
  return (ENGINES as Partial<Record<TableGame, AnyEngine>>)[game];
}
