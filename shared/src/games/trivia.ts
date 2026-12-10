export const TRIVIA_QUESTIONS = 10;
export const TRIVIA_CHOICES = 4;
export const TRIVIA_ANSWER_MS = 15_000;
export const TRIVIA_REVEAL_MS = 4_000;

export type TriviaPhase = 'question' | 'reveal' | 'done';

export interface TriviaView {
  phase: TriviaPhase;
  number: number;
  total: number;
  category: string;
  question: string;
  answers: string[];
  msLeft: number;
  yourAnswer: number | null;
  answered: boolean[];
  reveal: { correct: number; picks: (number | null)[] } | null;
  scores: number[];
  out: boolean[];
}

export interface TriviaMove {
  choice: number;
}
