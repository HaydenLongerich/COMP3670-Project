// Hangman race: both players get the same secret word and guess at the same time.
// - First to uncover the whole word wins.
// - 6 wrong guesses and you're out; the other player can still win by finishing the word.
// - Both out = draw.
// The word never leaves the server until the game is over: each player only gets their
// own letters, and just a count for the opponent (so watching the network can't help).
import {
  HANGMAN_LIVES,
  type HangmanMove,
  type HangmanStatus,
  type HangmanView,
  type Seat,
} from '@group22/shared';
import { conflict, isRecord, otherSeat, type GameEngine } from '../engine';

/**
 * Football, Animals and Technology are Adam's word lists (GameDesign/Hangmen/script.js on his
 * game-design branch), CANADA is the sample from the Game Lounge mockup, and the Networking
 * words come from our lectures.
 */
export const WORDS: { word: string; category: string }[] = [
  { word: 'CANADA', category: 'Countries' },
  { word: 'LIVERPOOL', category: 'Football' },
  { word: 'ARSENAL', category: 'Football' },
  { word: 'CHELSEA', category: 'Football' },
  { word: 'STADIUM', category: 'Football' },
  { word: 'STRIKER', category: 'Football' },
  { word: 'DEFENDER', category: 'Football' },
  { word: 'GOALKEEPER', category: 'Football' },
  { word: 'MIDFIELDER', category: 'Football' },
  { word: 'FOOTBALL', category: 'Football' },
  { word: 'ELEPHANT', category: 'Animals' },
  { word: 'PENGUIN', category: 'Animals' },
  { word: 'DOLPHIN', category: 'Animals' },
  { word: 'TIGER', category: 'Animals' },
  { word: 'GIRAFFE', category: 'Animals' },
  { word: 'MONKEY', category: 'Animals' },
  { word: 'COMPUTER', category: 'Technology' },
  { word: 'KEYBOARD', category: 'Technology' },
  { word: 'MONITOR', category: 'Technology' },
  { word: 'SOFTWARE', category: 'Technology' },
  { word: 'INTERNET', category: 'Technology' },
  { word: 'PROGRAM', category: 'Technology' },
  { word: 'ROUTER', category: 'Networking' },
  { word: 'SOCKET', category: 'Networking' },
  { word: 'PACKET', category: 'Networking' },
  { word: 'PROTOCOL', category: 'Networking' },
  { word: 'ETHERNET', category: 'Networking' },
  { word: 'FIREWALL', category: 'Networking' },
  { word: 'BANDWIDTH', category: 'Networking' },
  { word: 'HANDSHAKE', category: 'Networking' },
  { word: 'WIRESHARK', category: 'Networking' },
  { word: 'DATAGRAM', category: 'Networking' },
];

interface Guesser {
  guessed: string[];
  mistakes: number;
}

export interface HangmanState {
  word: string;
  category: string;
  players: [Guesser, Guesser];
  winner: Seat | null;
}

const found = (state: HangmanState, guesser: Guesser) =>
  [...state.word].filter((letter) => guesser.guessed.includes(letter)).length;

function statusOf(state: HangmanState, seat: Seat): HangmanStatus {
  const guesser = state.players[seat];
  if (found(state, guesser) === state.word.length) return 'solved';
  return guesser.mistakes >= HANGMAN_LIVES ? 'out' : 'guessing';
}

const bothOut = (state: HangmanState) =>
  statusOf(state, 0) === 'out' && statusOf(state, 1) === 'out';
const isOver = (state: HangmanState) => state.winner !== null || bothOut(state);

export const hangman: GameEngine<HangmanState, HangmanMove, HangmanView> = {
  create(ctx) {
    const pick = WORDS[Math.floor(ctx.random() * WORDS.length) % WORDS.length];
    return {
      word: pick.word,
      category: pick.category,
      players: [
        { guessed: [], mistakes: 0 },
        { guessed: [], mistakes: 0 },
      ],
      winner: null,
    };
  },

  parseMove(raw) {
    if (!isRecord(raw) || typeof raw.letter !== 'string' || !/^[a-z]$/i.test(raw.letter)) {
      return null;
    }
    return { letter: raw.letter.toUpperCase() };
  },

  move(state, seat, { letter }) {
    const status = statusOf(state, seat);
    if (status === 'out') return conflict("You're out of guesses.");
    if (status === 'solved') return conflict('You already found the word.');
    const me = state.players[seat];
    if (me.guessed.includes(letter)) return conflict(`You already tried ${letter}.`);

    me.guessed.push(letter);
    if (!state.word.includes(letter)) me.mistakes += 1;
    if (statusOf(state, seat) === 'solved') state.winner = seat; // first to finish wins
    return null;
  },

  view(state, seat, ctx) {
    const me = state.players[seat];
    const them = otherSeat(seat);
    return {
      category: state.category,
      word: [...state.word].map((letter) => (me.guessed.includes(letter) ? letter : null)),
      guessed: [...me.guessed],
      mistakes: me.mistakes,
      status: statusOf(state, seat),
      opponent: {
        seat: them,
        found: found(state, state.players[them]),
        mistakes: state.players[them].mistakes,
        status: statusOf(state, them),
      },
      // Shown at the end, however the game ended (a forfeit too).
      answer: isOver(state) || ctx.over ? state.word : null,
    };
  },

  outcome(state) {
    if (state.winner !== null) return { winner: state.winner };
    return bothOut(state) ? { winner: null } : null;
  },
};
