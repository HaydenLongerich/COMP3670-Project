import {
  TRIVIA_ANSWER_MS,
  TRIVIA_CHOICES,
  TRIVIA_QUESTIONS,
  TRIVIA_REVEAL_MS,
  type TriviaMove,
  type TriviaPhase,
  type TriviaView,
} from '@group22/shared';
import { conflict, isIntIn, isRecord, type GameEngine } from '../engine';

export interface TriviaQuestion {
  category: string;
  question: string;
  answers: [string, string, string, string];
  correct: number;
}

//questions
export const QUESTIONS: TriviaQuestion[] = [
  {
    category: 'Technology',
    question: 'What does CPU stand for?',
    answers: [
      'Central Processing Unit',
      'Computer Power Unit',
      'Central Program Utility',
      'Control Processing User',
    ],
    correct: 0,
  },
  {
    category: 'Science',
    question: 'Which planet is known as the Red Planet?',
    answers: ['Earth', 'Mars', 'Venus', 'Jupiter'],
    correct: 1,
  },
  {
    category: 'Geography',
    question: 'What is the capital of Canada?',
    answers: ['Toronto', 'Vancouver', 'Ottawa', 'Montreal'],
    correct: 2,
  },
  {
    category: 'Sports',
    question: 'How many players are on a soccer team on the field?',
    answers: ['9', '10', '11', '12'],
    correct: 2,
  },
  {
    category: 'History',
    question: 'In which year did World War II end?',
    answers: ['1939', '1942', '1945', '1950'],
    correct: 2,
  },
  {
    category: 'Science',
    question: 'What gas do plants absorb from the atmosphere?',
    answers: ['Oxygen', 'Nitrogen', 'Carbon Dioxide', 'Hydrogen'],
    correct: 2,
  },
  {
    category: 'Technology',
    question: 'What does HTML stand for?',
    answers: [
      'HyperText Markup Language',
      'High Transfer Machine Language',
      'Hyper Tool Main Link',
      'Home Text Markup List',
    ],
    correct: 0,
  },
  {
    category: 'Sports',
    question: 'Which country won the 2022 FIFA World Cup?',
    answers: ['France', 'Brazil', 'Argentina', 'Germany'],
    correct: 2,
  },
  {
    category: 'Geography',
    question: 'Which ocean is the largest?',
    answers: ['Atlantic', 'Indian', 'Arctic', 'Pacific'],
    correct: 3,
  },
  {
    category: 'General Knowledge',
    question: 'How many days are in a leap year?',
    answers: ['364', '365', '366', '367'],
    correct: 2,
  },

  {
    category: 'Technology',
    question: 'What does RAM stand for?',
    answers: [
      'Read Only Memory',
      'Random Access Memory',
      'Rapid Access Module',
      'Run Active Memory',
    ],
    correct: 1,
  },
  {
    category: 'Technology',
    question: 'In binary, what is 1 + 1?',
    answers: ['2', '11', '10', '01'],
    correct: 2,
  },
  {
    category: 'Technology',
    question: 'What does USB stand for?',
    answers: [
      'United System Board',
      'Universal Signal Bridge',
      'Unified Serial Board',
      'Universal Serial Bus',
    ],
    correct: 3,
  },
  {
    category: 'Science',
    question: 'What is the chemical symbol for gold?',
    answers: ['Au', 'Ag', 'Gd', 'Go'],
    correct: 0,
  },
  {
    category: 'Science',
    question: 'What is the largest planet in our solar system?',
    answers: ['Saturn', 'Jupiter', 'Neptune', 'Earth'],
    correct: 1,
  },
  {
    category: 'Science',
    question: 'How many bones are in the adult human body?',
    answers: ['186', '196', '206', '216'],
    correct: 2,
  },
  {
    category: 'Geography',
    question: 'What is the longest river in Africa?',
    answers: ['Congo', 'Niger', 'Zambezi', 'Nile'],
    correct: 3,
  },
  {
    category: 'Geography',
    question: 'Which is the largest Canadian province by area?',
    answers: ['Quebec', 'Ontario', 'British Columbia', 'Alberta'],
    correct: 0,
  },
  {
    category: 'Geography',
    question: 'What is the capital of Australia?',
    answers: ['Sydney', 'Canberra', 'Melbourne', 'Perth'],
    correct: 1,
  },
  {
    category: 'Sports',
    question: 'How many rings are on the Olympic flag?',
    answers: ['4', '5', '6', '7'],
    correct: 1,
  },
  {
    category: 'Sports',
    question: 'In which sport do you score a touchdown?',
    answers: ['Rugby', 'Baseball', 'Basketball', 'American football'],
    correct: 3,
  },
  {
    category: 'Sports',
    question: 'What is the ice surface in hockey called?',
    answers: ['Pitch', 'Court', 'Rink', 'Diamond'],
    correct: 2,
  },
  {
    category: 'History',
    question: 'Who was the first person to walk on the Moon?',
    answers: ['Buzz Aldrin', 'Yuri Gagarin', 'John Glenn', 'Neil Armstrong'],
    correct: 3,
  },
  {
    category: 'History',
    question: 'In which year did Canada become a country (Confederation)?',
    answers: ['1776', '1812', '1867', '1901'],
    correct: 2,
  },
  {
    category: 'History',
    question: 'In which year did the Berlin Wall fall?',
    answers: ['1979', '1985', '1989', '1991'],
    correct: 2,
  },
  {
    category: 'General Knowledge',
    question: 'How many minutes are in a day?',
    answers: ['1,440', '1,200', '2,400', '1,000'],
    correct: 0,
  },
  {
    category: 'General Knowledge',
    question: 'Which colour do you get by mixing blue and yellow paint?',
    answers: ['Purple', 'Orange', 'Brown', 'Green'],
    correct: 3,
  },

  {
    category: 'Networking',
    question: 'Which HTTP status code means "Not Found"?',
    answers: ['200', '301', '404', '505'],
    correct: 2,
  },
  {
    category: 'Networking',
    question: 'Which protocol gives reliable, in-order delivery?',
    answers: ['UDP', 'TCP', 'IP', 'DNS'],
    correct: 1,
  },
  {
    category: 'Networking',
    question: 'What does DNS translate hostnames into?',
    answers: ['MAC addresses', 'Port numbers', 'IP addresses', 'Usernames'],
    correct: 2,
  },
  {
    category: 'Networking',
    question: "What is the typical value of α in TCP's EstimatedRTT formula?",
    answers: ['0.125', '0.25', '0.5', '4'],
    correct: 0,
  },
];

type Pick = number | null;

export interface TriviaState {
  questions: TriviaQuestion[];
  index: number;
  phase: TriviaPhase;
  endsAt: number | null;
  picks: Pick[][];
  out: boolean[];
}

export function pickQuestions(random: () => number, count = TRIVIA_QUESTIONS): TriviaQuestion[] {
  const pool = [...QUESTIONS];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(random() * (i + 1)));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

const isRevealed = (state: TriviaState, question: number) =>
  question < state.index || state.phase !== 'question';

function scores(state: TriviaState): number[] {
  const score = state.out.map(() => 0);
  state.picks.forEach((picks, question) => {
    if (!isRevealed(state, question)) return;
    const { correct } = state.questions[question];
    picks.forEach((pick, seat) => {
      if (pick === correct) score[seat] += 1;
    });
  });
  return score;
}

//Question flow
function startQuestion(state: TriviaState, now: number) {
  state.phase = 'question';
  state.endsAt = now + TRIVIA_ANSWER_MS;
  state.picks.push(state.out.map(() => null));
}

function startReveal(state: TriviaState, now: number) {
  state.phase = 'reveal';
  state.endsAt = now + TRIVIA_REVEAL_MS;
}

function allIn(state: TriviaState): boolean {
  const picks = state.picks[state.index];
  return state.out.every((out, seat) => out || picks[seat] !== null);
}

//Trivia engine
export const trivia: GameEngine<TriviaState, TriviaMove, TriviaView> = {
  create(ctx, _options, players = 2) {
    const state: TriviaState = {
      questions: pickQuestions(ctx.random),
      index: 0,
      phase: 'question',
      endsAt: null,
      picks: [],
      out: Array.from({ length: players }, () => false),
    };
    startQuestion(state, ctx.now);
    return state;
  },

  parseMove(raw) {
    if (!isRecord(raw) || !isIntIn(raw.choice, 0, TRIVIA_CHOICES - 1)) return null;
    return { choice: raw.choice };
  },

  move(state, seat, { choice }, ctx) {
    if (state.out[seat] !== false) return { status: 403, error: "You're out of this game." };
    if (state.phase === 'reveal') return conflict('Wait for the next question.');
    if (state.phase === 'done') return conflict('The quiz is over.');
    if (state.endsAt !== null && ctx.now >= state.endsAt) return conflict("Time's up!");
    const picks = state.picks[state.index];
    if (picks[seat] !== null) return conflict('You already answered.');

    picks[seat] = choice;
    if (allIn(state)) startReveal(state, ctx.now);
    return null;
  },

  view(state, seat, ctx) {
    const question = state.questions[state.index];
    const picks = state.picks[state.index];
    const showAnswer = state.phase !== 'question' || ctx.over;
    return {
      phase: state.phase,
      number: state.index + 1,
      total: state.questions.length,
      category: question.category,
      question: question.question,
      answers: [...question.answers],
      msLeft: ctx.over || state.endsAt === null ? 0 : Math.max(0, state.endsAt - ctx.now),
      yourAnswer: picks[seat] ?? null,
      answered: picks.map((pick) => pick !== null),
      reveal: showAnswer ? { correct: question.correct, picks: [...picks] } : null,
      scores: scores(state),
      out: [...state.out],
    };
  },

  outcome(state) {
    if (state.phase !== 'done') return null;
    return { winner: topScorer(state) };
  },

  nextDeadline(state) {
    return state.endsAt;
  },

  onDeadline(state, ctx) {
    if (state.endsAt === null || ctx.now < state.endsAt) return;
    if (state.phase === 'question') {
      startReveal(state, ctx.now);
    } else if (state.index + 1 < state.questions.length) {
      state.index += 1;
      startQuestion(state, ctx.now);
    } else {
      state.phase = 'done';
      state.endsAt = null;
    }
  },

  drop(state, seat, ctx) {
    state.out[seat] = true;
    if (state.phase === 'question' && allIn(state)) startReveal(state, ctx.now);
  },
};

function topScorer(state: TriviaState): number | null {
  const score = scores(state);
  let best: number | null = null;
  let tied = false;
  score.forEach((points, seat) => {
    if (state.out[seat]) return;
    if (best === null || points > score[best]) {
      best = seat;
      tied = false;
    } else if (points === score[best]) {
      tied = true;
    }
  });
  return tied ? null : best;
}
