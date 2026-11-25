import { useEffect } from 'react';
import { HANGMAN_LIVES, type Seat } from '@group22/shared';
import type { BoardProps } from '../boards';
// Hayden's styles from the Hangman mockup page, so the live board looks the same.
import '../../games/Hangman.css';
import './hangman.css';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

/** The gallows from the mockup. One body part shows per wrong guess. */
function Drawing({ mistakes }: { mistakes: number }) {
  const parts = [
    <circle key="head" cx="180" cy="85" r="25" />,
    <line key="body" x1="180" y1="110" x2="180" y2="180" />,
    <line key="arm1" x1="180" y1="125" x2="145" y2="155" />,
    <line key="arm2" x1="180" y1="125" x2="215" y2="155" />,
    <line key="leg1" x1="180" y1="180" x2="145" y2="225" />,
    <line key="leg2" x1="180" y1="180" x2="215" y2="225" />,
  ];
  return (
    <div className="drawing">
      <svg viewBox="0 0 250 280">
        <g stroke="#ad8050" strokeWidth="10" strokeLinecap="round">
          <line x1="20" y1="260" x2="180" y2="260" />
          <line x1="60" y1="260" x2="60" y2="20" />
          <line x1="60" y1="20" x2="180" y2="20" />
          <line x1="60" y1="70" x2="110" y2="20" />
        </g>
        <line x1="180" y1="20" x2="180" y2="60" stroke="#d7bc89" strokeWidth="4" />
        <g stroke="#efc078" strokeWidth="5" strokeLinecap="round" fill="none">
          {parts.map((part, i) => (
            <g key={i} className={`part ${i < mistakes ? 'visible' : ''}`}>
              {part}
            </g>
          ))}
        </g>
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

      <div className="game-container">
        <Drawing mistakes={view.mistakes} />

        <div className="game">
          <p id="category">Category: {view.category}</p>
          <h2 id="word">
            {view.word.map((letter, i) => {
              // Once it's over, letters you never found are shown in red.
              const shown = letter ?? (view.answer ? view.answer[i] : '_');
              return (
                <span key={i} className={letter === null && view.answer ? 'missed' : ''}>
                  {shown}
                </span>
              );
            })}
          </h2>
          <p>
            Attempts remaining: <span id="attempts">{HANGMAN_LIVES - view.mistakes}</span>
          </p>

          <div id="keyboard">
            {LETTERS.map((letter) => {
              const tried = view.guessed.includes(letter);
              const right = tried && view.word.includes(letter);
              return (
                <button
                  key={letter}
                  type="button"
                  className={`letter ${tried ? (right ? 'correct' : 'wrong') : ''}`}
                  disabled={!canGuess || tried}
                  onClick={() => send({ letter })}
                >
                  {letter}
                </button>
              );
            })}
          </div>

          <h3 id="status" className={over ? 'done' : ''}>
            {status}
          </h3>
        </div>
      </div>
    </div>
  );
}
