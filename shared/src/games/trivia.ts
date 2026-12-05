// Trivia Royale, with Adam's rules (GameDesign/TriviaRoyale/script.js on his game-design
// branch): 10 questions, 15 seconds each, 4 answers, +1 per correct answer, and more correct
// answers wins +5 series points. Everyone (2-4 players) answers the same question at the same time.

/** Questions in one game. */
export const TRIVIA_QUESTIONS = 10;
/** Answers per question (A-D). */
export const TRIVIA_CHOICES = 4;
/** Time to answer each question (Adam's 15-second timer). */
export const TRIVIA_ANSWER_MS = 15_000;
/** How long the right answer shows before the next question starts on its own. */
export const TRIVIA_REVEAL_MS = 4_000;

/**
 * question: both players can answer.
 * reveal: the right answer and both picks are shown, then the next question starts.
 * done: all 10 questions have been revealed.
 */
export type TriviaPhase = 'question' | 'reveal' | 'done';

/**
 * What one player sees. The right answer and the other player's pick stay on the server
 * until the question is revealed, so reading the WebSocket messages can't help.
 */
export interface TriviaView {
  phase: TriviaPhase;
  /** 1 to `total`. */
  number: number;
  total: number;
  category: string;
  question: string;
  answers: string[];
  /**
   * Time left in this phase when the server sent this view: to answer (question) or until
   * the next question (reveal). 0 once the game is done or over.
   */
  msLeft: number;
  /** The answer you picked (0-3), or null if you haven't answered. */
  yourAnswer: number | null;
  /** By seat: who has answered this question. Not what they picked. */
  answered: boolean[];
  /**
   * Only at the reveal, or once the game is over (even by a forfeit): the right answer and
   * everyone's pick by seat (null = no answer in time).
   */
  reveal: { correct: number; picks: (number | null)[] } | null;
  /** Correct answers so far, by seat. Only revealed questions count. */
  scores: number[];
  /** By seat: gave up or left mid-game, so no longer playing. */
  out: boolean[];
}

/** Pick one answer, 0-3 (A-D). One answer per question, and it can't be changed. */
export interface TriviaMove {
  choice: number;
}
