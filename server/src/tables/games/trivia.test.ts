import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  TRIVIA_ANSWER_MS,
  TRIVIA_CHOICES,
  TRIVIA_QUESTIONS,
  TRIVIA_REVEAL_MS,
  type Seat,
} from '@group22/shared';
import type { EngineContext } from '../engine';
import { QUESTIONS, pickQuestions, trivia, type TriviaState } from './trivia';

/** A game with a fake clock: tests move `ctx.now` themselves. */
function game(players = 2) {
  const ctx: EngineContext = { now: 1_000_000, random: () => 0 };
  return { ctx, state: trivia.create(ctx, undefined, players) };
}
type Game = ReturnType<typeof game>;

const view = (g: Game, seat: Seat, over = false) => trivia.view(g.state, seat, { ...g.ctx, over });
const answer = (g: Game, seat: Seat, choice: number) =>
  trivia.move(g.state, seat, { choice }, g.ctx);
const right = (state: TriviaState) => state.questions[state.index].correct;
const wrong = (state: TriviaState) => (right(state) + 1) % TRIVIA_CHOICES;

/** Let time pass, running each deadline as it comes, like the table manager's timer does. */
function wait(g: Game, ms: number) {
  const end = g.ctx.now + ms;
  for (;;) {
    const at = trivia.nextDeadline!(g.state);
    if (at === null || at > end) break;
    g.ctx.now = at;
    trivia.onDeadline!(g.state, g.ctx);
  }
  g.ctx.now = end;
}

/** Play one question: each seat answers right, wrong, or not at all (null). */
function round(g: Game, picks: Record<Seat, 'right' | 'wrong' | null>) {
  for (const seat of g.state.out.keys()) {
    const pick = picks[seat] ?? null;
    if (pick === null) continue;
    const refused = answer(g, seat, pick === 'right' ? right(g.state) : wrong(g.state));
    assert.equal(refused, null, `seat ${seat} was refused: ${refused?.error}`);
  }
  // Run the deadlines (time's up, then the end of the reveal) until the next question starts.
  const index = g.state.index;
  while (g.state.index === index && g.state.phase !== 'done') {
    wait(g, trivia.nextDeadline!(g.state)! - g.ctx.now);
  }
}

test('every question has 4 different answers and a right one, with no repeats', () => {
  assert.ok(QUESTIONS.length >= TRIVIA_QUESTIONS);
  assert.equal(new Set(QUESTIONS.map((q) => q.question)).size, QUESTIONS.length);
  for (const q of QUESTIONS) {
    assert.ok(q.category && q.question);
    assert.equal(q.answers.length, TRIVIA_CHOICES);
    assert.equal(new Set(q.answers).size, TRIVIA_CHOICES, q.question);
    assert.ok(Number.isInteger(q.correct) && q.correct >= 0 && q.correct < TRIVIA_CHOICES);
  }
});

test('a game is 10 different questions, picked at random on the server', () => {
  const { state } = game();
  assert.equal(state.questions.length, TRIVIA_QUESTIONS);
  assert.equal(new Set(state.questions).size, TRIVIA_QUESTIONS);
  const first = (random: number) => pickQuestions(() => random)[0].question;
  assert.notEqual(first(0), first(0.99));
});

test('the right answer and the other pick stay hidden until the reveal', () => {
  const g = game();
  assert.equal(answer(g, 0, right(g.state)), null);
  const mine = view(g, 0);
  const theirs = view(g, 1);
  assert.equal(mine.phase, 'question');
  assert.equal(mine.yourAnswer, right(g.state));
  assert.equal(mine.reveal, null);
  assert.equal(theirs.yourAnswer, null);
  assert.deepEqual(theirs.answered, [true, false]); // that they answered, not what
  assert.equal(theirs.reveal, null);
  assert.deepEqual(theirs.scores, [0, 0]);
  // Only the current question is ever sent, never the rest of the game.
  const json = JSON.stringify(theirs);
  for (const q of g.state.questions.slice(1)) assert.ok(!json.includes(q.question));
});

test('when both have answered, the question is revealed at once', () => {
  const g = game();
  answer(g, 0, right(g.state));
  answer(g, 1, wrong(g.state));
  const seen = view(g, 1);
  assert.equal(seen.phase, 'reveal');
  assert.equal(seen.msLeft, TRIVIA_REVEAL_MS);
  assert.deepEqual(seen.reveal, {
    correct: right(g.state),
    picks: [right(g.state), wrong(g.state)],
  });
  assert.deepEqual(seen.scores, [1, 0]);
});

test("when time runs out it's revealed anyway, and no answer counts as wrong", () => {
  const g = game();
  answer(g, 0, right(g.state));
  wait(g, TRIVIA_ANSWER_MS - 1);
  assert.equal(view(g, 0).phase, 'question');
  wait(g, 1);
  const seen = view(g, 0);
  assert.equal(seen.phase, 'reveal');
  assert.deepEqual(seen.reveal, { correct: right(g.state), picks: [right(g.state), null] });
  assert.deepEqual(seen.scores, [1, 0]);
});

test('the time left is counted on the server clock (a refresh picks up where it was)', () => {
  const g = game();
  assert.equal(view(g, 0).msLeft, TRIVIA_ANSWER_MS);
  wait(g, 6_000);
  assert.equal(view(g, 1).msLeft, TRIVIA_ANSWER_MS - 6_000);
});

test('after the reveal, the next question starts by itself for both players', () => {
  const g = game();
  answer(g, 0, right(g.state));
  answer(g, 1, right(g.state));
  wait(g, TRIVIA_REVEAL_MS);
  for (const seat of [0, 1] as const) {
    const seen = view(g, seat);
    assert.equal(seen.phase, 'question');
    assert.equal(seen.number, 2);
    assert.equal(seen.msLeft, TRIVIA_ANSWER_MS);
    assert.equal(seen.yourAnswer, null);
    assert.deepEqual(seen.answered, [false, false]);
    assert.equal(seen.reveal, null);
    assert.deepEqual(seen.scores, [1, 1]);
  }
});

test('one answer each, none during the reveal, none after the time is up (409)', () => {
  const g = game();
  answer(g, 0, 0);
  assert.equal(answer(g, 0, 1)?.status, 409); // no changing it
  answer(g, 1, 0);
  assert.equal(answer(g, 0, 2)?.status, 409); // revealed
  wait(g, TRIVIA_REVEAL_MS);
  // Past the deadline, even before the server's timer has run: the server clock decides.
  g.ctx.now += TRIVIA_ANSWER_MS;
  const late = answer(g, 1, 0);
  assert.equal(late?.status, 409);
  assert.equal(late?.error, "Time's up!");
});

test('only a whole number from 0 to 3 is an answer (anything else is a 400)', () => {
  for (const raw of [{ choice: -1 }, { choice: 4 }, { choice: 1.5 }, { choice: '1' }, {}, null]) {
    assert.equal(trivia.parseMove(raw), null, JSON.stringify(raw));
  }
  assert.deepEqual(trivia.parseMove({ choice: 3 }), { choice: 3 });
});

test('an early timer changes nothing', () => {
  const g = game();
  g.ctx.now += TRIVIA_ANSWER_MS - 5;
  trivia.onDeadline!(g.state, g.ctx);
  assert.equal(view(g, 0).phase, 'question');
});

test('after 10 questions, more correct answers wins', () => {
  const g = game();
  for (let i = 0; i < TRIVIA_QUESTIONS; i++) {
    assert.equal(trivia.outcome(g.state), null);
    round(g, i < 6 ? { 0: 'wrong', 1: 'right' } : { 0: 'right', 1: null });
  }
  const seen = view(g, 0);
  assert.equal(seen.phase, 'done');
  assert.equal(seen.msLeft, 0);
  assert.deepEqual(seen.scores, [4, 6]);
  assert.deepEqual(trivia.outcome(g.state), { winner: 1 });
  assert.equal(trivia.nextDeadline!(g.state), null);
  assert.equal(answer(g, 0, 0)?.status, 409);
});

test('the same score is a draw, even if nobody answers anything', () => {
  const both = game();
  for (let i = 0; i < TRIVIA_QUESTIONS; i++) round(both, { 0: 'right', 1: 'right' });
  assert.deepEqual(trivia.outcome(both.state), { winner: null });

  const nobody = game();
  wait(nobody, TRIVIA_QUESTIONS * (TRIVIA_ANSWER_MS + TRIVIA_REVEAL_MS));
  assert.deepEqual(view(nobody, 0).scores, [0, 0]);
  assert.deepEqual(trivia.outcome(nobody.state), { winner: null });
});

test('once the game is over (a forfeit too), the answer is shown and the clock stops', () => {
  const g = game();
  answer(g, 1, wrong(g.state));
  const seen = view(g, 0, true);
  assert.equal(seen.phase, 'question');
  assert.equal(seen.msLeft, 0);
  assert.deepEqual(seen.reveal, { correct: right(g.state), picks: [null, wrong(g.state)] });
});

test('three or four can play: the reveal waits for everyone, and the top score wins', () => {
  const g = game(4);
  assert.equal(view(g, 3).scores.length, 4);
  answer(g, 0, right(g.state));
  answer(g, 1, right(g.state));
  answer(g, 2, wrong(g.state));
  assert.equal(view(g, 0).phase, 'question'); // seat 3 still thinking
  assert.deepEqual(view(g, 3).answered, [true, true, true, false]);
  answer(g, 3, right(g.state));
  assert.equal(view(g, 0).phase, 'reveal');
  wait(g, TRIVIA_REVEAL_MS);

  for (let i = 1; i < TRIVIA_QUESTIONS; i++) {
    round(g, { 0: 'right', 1: i < 5 ? 'right' : 'wrong', 2: 'wrong', 3: 'wrong' });
  }
  assert.deepEqual(view(g, 0).scores, [10, 5, 0, 1]);
  assert.deepEqual(trivia.outcome(g.state), { winner: 0 });
});

test('a tie for the top is a draw, even with others behind', () => {
  const g = game(3);
  for (let i = 0; i < TRIVIA_QUESTIONS; i++) round(g, { 0: 'right', 1: 'right', 2: 'wrong' });
  assert.deepEqual(trivia.outcome(g.state), { winner: null });
});

test('someone who drops out stops holding up the reveal and cannot win', () => {
  const g = game(3);
  answer(g, 0, right(g.state));
  answer(g, 1, right(g.state));
  trivia.drop!(g.state, 2, g.ctx);
  assert.equal(view(g, 0).phase, 'reveal'); // seat 2 won't answer now
  assert.deepEqual(view(g, 0).out, [false, false, true]);
  assert.equal(answer(g, 2, 0)?.status, 403);
  wait(g, TRIVIA_REVEAL_MS);

  for (let i = 1; i < TRIVIA_QUESTIONS; i++) round(g, { 0: 'wrong', 1: 'right' });
  assert.deepEqual(trivia.outcome(g.state), { winner: 1 });
});
