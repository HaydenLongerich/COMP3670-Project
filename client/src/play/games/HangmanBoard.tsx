import { useEffect } from 'react';
import { HANGMAN_LIVES, type Seat } from '@group22/shared';
import type { BoardProps } from '../boards';
// Hayden's styles from the Hangman mockup page, so the live board looks the same.
import '../../games/Hangman.css';
import './hangman.css';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

/** The gallows from the neon mockup. One body part shows per wrong guess. */
function Drawing({ mistakes }: { mistakes: number }) {
  const parts = [
    <circle key="head" cx="190" cy="93" r="23" />,
    <line key="body" x1="190" y1="116" x2="190" y2="195" />,
    <line key="arm1" x1="190" y1="140" x2="155" y2="175" />,
    <line key="arm2" x1="190" y1="140" x2="225" y2="175" />,
    <line key="leg1" x1="190" y1="195" x2="160" y2="245" />,
    <line key="leg2" x1="190" y1="195" x2="220" y2="245" />,
  ];
  return (
    <div className="drawing-panel">
      <svg viewBox="0 0 250 320" id="hangmanDrawing" aria-label={`${mistakes} wrong guesses`}>
        <line x1="30" y1="295" x2="210" y2="295" className="gallows" />
        <line x1="75" y1="295" x2="75" y2="30" className="gallows" />
        <line x1="75" y1="30" x2="190" y2="30" className="gallows" />
        <line x1="75" y1="70" x2="115" y2="30" className="gallows" />
        <line x1="190" y1="30" x2="190" y2="70" className="rope" />
        {parts.map((part, i) => (
          <g key={i} className={`body-part ${i < mistakes ? 'visible' : ''}`}>
            {part}
          </g>
        ))}
      </svg>
    </div>
  );
}

/** Live Hangman race: same word for both players, first to finish it wins. */
export default function HangmanBoard({ view, table, over, winner, send }: BoardProps<'hangman'>) {
  const you = table.you;
  const them: Seat = view.opponent.seat;
  const name = (seat: Seat) => table.players[seat]?.user.username ?? `Player ${seat + 1}`;
  const canGuess = !over && view.status === 'guessing';
  const length = view.word.length;

  // It's a race, so you can type letters on your keyboard as well as clicking them.
  useEffect(() => {
    if (!canGuess) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA'].includes(target.tagName)) return;
      const letter = event.key.toUpperCase();
      if (/^[A-Z]$/.test(letter) && !view.guessed.includes(letter)) send({ letter });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canGuess, view.guessed, send]);

  let status: string;
  if (over) {
    status =
      winner === you
        ? 'You found it first!'
        : winner === them
          ? `${name(them)} found it first`
          : 'Nobody found it: draw';
  } else if (view.status === 'out') {
    status = `You're out of guesses. ${name(them)} can still win by finishing the word.`;
  } else {
    status = 'Click a letter or type it.';
  }

  // One lane per player. Your lane counts your letters; theirs is the count the server sends.
  const lanes = [you, them].map((seat) => {
    const mine = seat === you;
    return {
      seat,
      who: mine ? 'You' : name(seat),
      found: mine ? view.word.filter((letter) => letter !== null).length : view.opponent.found,
      mistakes: mine ? view.mistakes : view.opponent.mistakes,
      state: mine ? view.status : view.opponent.status,
    };
  });
  const stateLabel = { guessing: '', solved: ' · found it!', out: ' · out of guesses' };

  return (
    <div className="hangman live">
      <div className="race">
        {lanes.map((lane) => (
          <div key={lane.seat} className={`lane seat${lane.seat} ${lane.state}`}>
            <span className="who">{lane.who}</span>
            <div className="track" aria-label={`${lane.who}: ${lane.found} of ${length} letters`}>
              <div style={{ width: `${(100 * lane.found) / length}%` }} />
            </div>
            <span className="count">
              {lane.found}/{length} letters · {lane.mistakes}/{HANGMAN_LIVES} misses
              {stateLabel[lane.state]}
            </span>
          </div>
        ))}
        <p className="muted small">You see how far {name(them)} has got, never their letters.</p>
      </div>

      <div className="game-area">
        <Drawing mistakes={view.mistakes} />

        <div className="word-panel">
          <h2>GUESS THE WORD</h2>
          <p className="category">
            Category: <span id="category">{view.category}</span>
          </p>
          <div id="wordDisplay">
            {view.word.map((letter, i) => {
              // Once it's over, letters you never found are shown in red.
              const shown = letter ?? (view.answer ? view.answer[i] : '');
              return (
                <div
                  key={i}
                  className={`letter-box ${letter === null && view.answer ? 'missed' : ''}`}
                >
                  {shown}
                </div>
              );
            })}
          </div>
          <p className="attempts">
            Attempts Remaining: <span id="attempts">{HANGMAN_LIVES - view.mistakes}</span>
          </p>

          <div id="keyboard">
            {LETTERS.map((letter) => {
              const tried = view.guessed.includes(letter);
              const right = tried && view.word.includes(letter);
              return (
                <button
                  key={letter}
                  type="button"
                  className={`key ${tried ? (right ? 'correct' : 'wrong') : ''}`}
                  disabled={!canGuess || tried}
                  onClick={() => send({ letter })}
                >
                  {letter}
                </button>
              );
            })}
          </div>

          <p id="status" className={over ? 'done' : ''}>
            {status}
          </p>
        </div>
      </div>
    </div>
  );
}
