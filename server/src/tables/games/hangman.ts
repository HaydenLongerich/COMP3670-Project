// Hangman, one against one: the picker chooses a secret word (it must be in the dictionary) and
// the other player guesses it a letter at a time. Shorter words allow more wrong guesses
// (hangmanLives). A match is 1, 3 or 5 rounds; the picker alternates or is drawn at random each
// round. Guess the word and the round is yours; run out of guesses and it goes to the picker.
// The word never reaches the guesser until the round is over.
import {
  hangmanLives,
  hangmanWordProblem,
  parseHangmanOptions,
  DEFAULT_HANGMAN_OPTIONS,
  type HangmanMove,
  type HangmanOptions,
  type HangmanRoundResult,
  type HangmanStatus,
  type HangmanView,
  type Seat,
} from '@group22/shared';
import {
  badMove,
  conflict,
  isRecord,
  otherSeat,
  randomSeat,
  type EngineContext,
  type GameEngine,
  type MoveError,
} from '../engine';
import { isWord } from './dictionary';

export interface HangmanState {
  options: HangmanOptions;
  round: number;
  score: [number, number];
  picker: Seat;
  /** null while the picker is still choosing. */
  word: string | null;
  guessed: string[];
  mistakes: number;
  last: HangmanRoundResult | null;
  /** The round is over and its word is on show until both players press Next round. */
  reveal: boolean;
  ready: [boolean, boolean];
  winner: Seat | null;
}

const lives = (state: HangmanState) => (state.word ? hangmanLives(state.word.length) : 0);

function statusOf(state: HangmanState): HangmanStatus {
  if (!state.word) return 'guessing';
  if ([...state.word].every((letter) => state.guessed.includes(letter))) return 'solved';
  return state.mistakes >= lives(state) ? 'out' : 'guessing';
}

/** Rounds needed to take the match: 1 of 1, 2 of 3, 3 of 5. */
const toWin = (state: HangmanState) => Math.ceil(state.options.rounds / 2);

function firstPicker(options: HangmanOptions, ctx: EngineContext): Seat {
  return options.order === 'random' ? randomSeat(ctx.random) : options.first;
}

/** The round just ended: score it, then end the match or show the word until both are ready. */
function endRound(state: HangmanState) {
  const word = state.word as string;
  const solved = statusOf(state) === 'solved';
  const roundWinner = solved ? otherSeat(state.picker) : state.picker;
  state.score[roundWinner] += 1;
  state.last = { round: state.round, picker: state.picker, word, solved };
  if (state.score[roundWinner] >= toWin(state) || state.round >= state.options.rounds) {
    state.winner = roundWinner;
    return;
  }
  state.reveal = true;
  state.ready = [false, false];
}

function nextRound(state: HangmanState, ctx: EngineContext) {
  state.reveal = false;
  state.round += 1;
  state.picker =
    state.options.order === 'random' ? randomSeat(ctx.random) : otherSeat(state.picker);
  state.word = null;
  state.guessed = [];
  state.mistakes = 0;
}

function pick(state: HangmanState, seat: Seat, raw: string): MoveError | null {
  if (state.reveal) return conflict('Press Next round first.');
  if (seat !== state.picker) return conflict('The other player is picking the word.');
  if (state.word) return conflict('The word is already picked.');
  const problem = hangmanWordProblem(raw);
  if (problem) return badMove(problem);
  if (!isWord(raw)) return badMove(`"${raw.toUpperCase()}" isn't in the dictionary.`);
  state.word = raw.toUpperCase();
  return null;
}

function guess(state: HangmanState, seat: Seat, letter: string) {
  if (state.reveal) return conflict('This round is over.');
  if (seat === state.picker) return conflict("It's your word: the other player guesses.");
  if (!state.word) return conflict("The word hasn't been picked yet.");
  if (state.guessed.includes(letter)) return conflict(`You already tried ${letter}.`);
  state.guessed.push(letter);
  if (!state.word.includes(letter)) state.mistakes += 1;
  if (statusOf(state) !== 'guessing') endRound(state);
  return null;
}

function next(state: HangmanState, seat: Seat, ctx: EngineContext): MoveError | null {
  if (!state.reveal) return conflict('The round is still going.');
  if (state.ready[seat]) return conflict('Waiting for the other player.');
  state.ready[seat] = true;
  if (state.ready[0] && state.ready[1]) nextRound(state, ctx);
  return null;
}

export const hangman: GameEngine<HangmanState, HangmanMove, HangmanView> = {
  parseOptions(raw) {
    return parseHangmanOptions(raw);
  },

  create(ctx, options?: unknown) {
    const chosen = (options as HangmanOptions | undefined) ?? DEFAULT_HANGMAN_OPTIONS;
    return {
      options: { ...chosen },
      round: 1,
      score: [0, 0],
      picker: firstPicker(chosen, ctx),
      word: null,
      guessed: [],
      mistakes: 0,
      last: null,
      reveal: false,
      ready: [false, false],
      winner: null,
    };
  },

  parseMove(raw) {
    if (!isRecord(raw)) return null;
    if (raw.type === 'pick' && typeof raw.word === 'string') {
      return { type: 'pick', word: raw.word.trim() };
    }
    if (raw.type === 'next') return { type: 'next' };
    if (raw.type === 'guess' && typeof raw.letter === 'string' && /^[a-z]$/i.test(raw.letter)) {
      return { type: 'guess', letter: raw.letter.toUpperCase() };
    }
    return null;
  },

  move(state, seat, move, ctx) {
    if (state.winner !== null) return conflict('The game is over.');
    if (move.type === 'pick') return pick(state, seat, move.word);
    if (move.type === 'guess') return guess(state, seat, move.letter);
    return next(state, seat, ctx);
  },

  view(state, seat, ctx) {
    const over = state.winner !== null || ctx.over;
    // Once the match ends the last word stays on screen, fully shown.
    const word = state.word ?? (over && state.last ? state.last.word : null);
    const showAll = over || state.reveal || seat === state.picker;
    return {
      options: { ...state.options },
      round: state.round,
      score: [state.score[0], state.score[1]],
      picker: state.picker,
      phase: state.reveal ? 'reveal' : state.word || over ? 'guessing' : 'picking',
      ready: [state.ready[0], state.ready[1]],
      word: word ? [...word].map((letter) => (state.guessed.includes(letter) ? letter : null)) : [],
      secret: showAll ? word : null,
      guessed: [...state.guessed],
      mistakes: state.mistakes,
      lives: word ? hangmanLives(word.length) : 0,
      status: statusOf(state),
      last: state.last ? { ...state.last } : null,
    };
  },

  outcome(state) {
    return state.winner !== null ? { winner: state.winner } : null;
  },
};
