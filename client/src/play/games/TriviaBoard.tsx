import { useEffect, useEffectEvent, useState, type ReactNode } from 'react';
import { TABLE_GAMES, TRIVIA_ANSWER_MS, type Seat, type TriviaView } from '@group22/shared';
import type { BoardProps } from '../boards';
import { useRtt } from '../rtt';
import { CheckIcon, CrossIcon } from '../../components/GameIcon';
// Hayden's styles from the Trivia Royale mockup page, so the live board looks the same.
import '../../games/TriviaRoyale.css';
import './trivia.css';
import { initials } from '../../initials';

const LETTERS = ['A', 'B', 'C', 'D'];
const POINTS = TABLE_GAMES.trivia.points;

/**
 * Time left in the current phase, counting down on this computer.
 *
 * The server measured `msLeft` when it sent the update, and the update then spent a while on
 * the way here (processing, queueing, transmission and propagation delay, Lect-1 slides
 * 26-30). One-way delay can't be measured without synced clocks, so we take half of
 * EstimatedRTT (Lect4 slide 33), assuming the trip takes as long both ways. The countdown
 * restarts only when a new update arrives, not each time the RTT estimate moves.
 */
function useCountdown(msLeft: number, seq: number, running: boolean): number {
  const rtt = useRtt();
  const start = Math.max(0, msLeft - (rtt.estimated ?? 0) / 2);
  const [tick, setTick] = useState<{ seq: number; ms: number } | null>(null);
  const startNow = useEffectEvent(() => start);

  useEffect(() => {
    if (!running) return;
    const endAt = performance.now() + startNow();
    const timer = setInterval(() => {
      setTick({ seq, ms: Math.max(0, endAt - performance.now()) });
    }, 100);
    return () => clearInterval(timer);
  }, [seq, running]);

  if (!running) return 0;
  return tick?.seq === seq ? tick.ms : start;
}

type Tone = 'gold' | 'good' | 'bad';

const CARD_CLASS = ['player-one', 'player-two', 'player-three', 'player-four'];

/** One player's card: name, score, and how they're doing on this question. */
function PlayerCard(props: { seat: Seat; label: string; score: number; note: [string, Tone] }) {
  const [note, tone] = props.note;
  return (
    <div className={`player-card ${CARD_CLASS[props.seat] ?? ''}`}>
      <div className="avatar">{initials(props.label)}</div>
      <h2 className="name" title={props.label}>
        {props.label}
      </h2>
      <p>Score</p>
      <div className="score">{props.score}</div>
      <p className={`note ${tone}`}>{note}</p>
    </div>
  );
}

/** Live Trivia Royale: the same 10 questions for everyone (2-4 players), 15 seconds each. */
export default function TriviaBoard({ view, table, over, winner, send }: BoardProps<'trivia'>) {
  const you = table.you;
  /** Everyone who started this game, by seat. */
  const seats = view.scores.map((_, seat) => seat);
  const others = seats.filter((seat) => seat !== you);
  const name = (seat: Seat) => table.players[seat]?.user.username ?? `Player ${seat + 1}`;
  /** Still answering this question: in the game and not answered yet. */
  const thinking = others.filter((seat) => !view.out[seat] && !view.answered[seat]);
  const done = view.phase === 'done';
  const asking = !over && view.phase === 'question';
  const revealing = !over && view.phase === 'reveal';
  const left = useCountdown(view.msLeft, table.seq, asking || revealing);
  const seconds = Math.ceil(left / 1000);

  // Your click shows straight away; the server's reply (yourAnswer) confirms it.
  const [sent, setSent] = useState<{ number: number; choice: number } | null>(null);
  const yours = view.yourAnswer ?? (sent?.number === view.number ? sent.choice : null);
  const timeUp = asking && left <= 0;
  const youreOut = view.out[you] === true;
  const canAnswer = asking && yours === null && !timeUp && !youreOut;
  const reveal = view.reveal;

  const choose = (choice: number) => {
    setSent({ number: view.number, choice });
    send({ choice });
  };

  // What each seat picked, once it's revealed.
  const pickOf = (seat: Seat) => (seat === you ? view.yourAnswer : (reveal?.picks[seat] ?? null));

  const result = (): string => {
    if (winner === null) {
      return table.game?.reason === 'abandoned' ? 'Game abandoned' : "It's a Tie!";
    }
    const who = winner === you ? 'You Win' : `${name(winner)} Wins`;
    return `${who}! +${POINTS} Series Points`;
  };

  let status: [string, Tone];
  if (done) status = ['Game Finished!', 'gold'];
  else if (over) status = [result(), 'gold'];
  else if (youreOut) status = ["You're out of this game. Watching the others…", 'bad'];
  else if (reveal) {
    if (view.yourAnswer === null) status = ["Time's Up!", 'bad'];
    else if (view.yourAnswer === reveal.correct) status = ['Correct Answer!', 'good'];
    else status = ['Wrong Answer!', 'bad'];
  } else if (yours !== null) {
    const who = thinking.length === 1 ? name(thinking[0]) : 'the others';
    status = [`Answer locked in. Waiting for ${who}…`, 'gold'];
  } else if (timeUp) status = ["Time's Up!", 'bad'];
  else status = ['Choose your answer', 'gold'];

  const noteFor = (seat: Seat): [string, Tone] => {
    if (view.out[seat]) return ['Out', 'bad'];
    if (done) {
      if (winner === null) return ['Tie', 'gold'];
      return winner === seat ? [`Winner! +${POINTS}`, 'good'] : ['', 'gold'];
    }
    if (reveal) {
      const pick = pickOf(seat);
      if (pick === null) return ['No answer', 'bad'];
      return pick === reveal.correct ? ['Correct', 'good'] : ['Wrong', 'bad'];
    }
    // Before the reveal you only learn *that* they answered, never what.
    const answered = seat === you ? yours !== null : view.answered[seat];
    if (answered) return ['Answered', 'good'];
    return timeUp ? ['No answer', 'bad'] : ['Thinking…', 'gold'];
  };

  // The timer circle: seconds left to answer, then a tick or a cross for your answer.
  let timer: ReactNode = String(seconds);
  let timerTone: Tone = 'gold';
  if (done || over) timer = <CheckIcon size={34} />;
  else if (reveal) {
    const right = view.yourAnswer === reveal.correct;
    timer = right ? <CheckIcon size={34} /> : <CrossIcon size={34} />;
    timerTone = right ? 'good' : 'bad';
  }
  const bar = done ? 100 : asking ? (100 * left) / TRIVIA_ANSWER_MS : 0;

  const card = (seat: Seat) => (
    <PlayerCard
      key={seat}
      seat={seat}
      label={seat === you ? `${name(seat)} (you)` : name(seat)}
      score={view.scores[seat]}
      note={noteFor(seat)}
    />
  );

  // Cards on both sides of the quiz: even seats on the left, odd seats on the right.
  const side = (parity: number) => (
    <div className="trivia-side">{seats.filter((seat) => seat % 2 === parity).map(card)}</div>
  );

  return (
    <div className={`trivia live ${seats.length > 2 ? 'crowd' : ''}`}>
      <div className="game-area">
        {side(0)}

        <div className="quiz-panel">
          <p className="question-count" id="questionCount">
            {done ? 'Quiz Completed' : `Question ${view.number} of ${view.total}`}
          </p>

          <div className={`timer ${timerTone}`} id="timer">
            {timer}
          </div>

          <div className="timer-bar">
            <div id="timerProgress" style={{ width: `${bar}%` }}></div>
          </div>

          <p className="category" id="category">
            {done ? 'FINAL RESULTS' : view.category}
          </p>

          <h2 id="questionText">{done ? result() : view.question}</h2>

          {done ? (
            <div id="answers">
              <p className="quiz-result">
                {seats.map((seat) => (
                  <span key={seat}>
                    {name(seat)}: {view.scores[seat]} / {view.total}
                  </span>
                ))}
              </p>
            </div>
          ) : (
            <Answers
              view={view}
              yours={yours}
              locked={!canAnswer}
              tags={seats.map((seat) => ({ seat, label: seat === you ? 'You' : name(seat) }))}
              onChoose={choose}
            />
          )}

          <p id="status" className={status[1]}>
            {status[0]}
          </p>

          {(asking || revealing) && (
            <div id="nextButton" className={revealing ? 'counting' : 'idle'} aria-live="polite">
              {revealing
                ? `${view.number === view.total ? 'Show Results' : 'Next Question'} in ${seconds}`
                : 'Next Question'}
            </div>
          )}
        </div>

        {side(1)}
      </div>
    </div>
  );
}

interface Tag {
  seat: Seat;
  label: string;
}

/** The four answers. At the reveal: the right one in green, your wrong pick in red. */
function Answers(props: {
  view: TriviaView;
  yours: number | null;
  locked: boolean;
  /** Everyone's name tag, by seat. */
  tags: Tag[];
  onChoose: (choice: number) => void;
}) {
  const { view, yours, locked, tags, onChoose } = props;
  const reveal = view.reveal;
  return (
    <div id="answers" className={yours !== null && !reveal ? 'locked' : ''}>
      {view.answers.map((text, i) => {
        let look = '';
        if (reveal) {
          if (i === reveal.correct) look = 'correct';
          else if (i === view.yourAnswer) look = 'wrong';
        } else if (i === yours) look = 'picked';
        const pickedBy = reveal ? tags.filter((tag) => reveal.picks[tag.seat] === i) : [];
        return (
          <button
            key={i}
            type="button"
            className={`answer-button ${look}`}
            disabled={locked}
            onClick={() => onChoose(i)}
          >
            {LETTERS[i]}. {text}
            {pickedBy.length > 0 && (
              <span className="tags">
                {pickedBy.map((tag) => (
                  <span key={tag.seat} className={`tag seat${tag.seat}`}>
                    {tag.label}
                  </span>
                ))}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
