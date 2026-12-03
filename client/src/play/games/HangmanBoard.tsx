import { useEffect, useState, type FormEvent } from 'react';
import { hangmanLives, hangmanWordProblem, type HangmanView, type Seat } from '@group22/shared';
import type { BoardProps } from '../boards';
// Hayden's styles from the Hangman mockup page, so the live board looks the same.
import '../../games/Hangman.css';
import './hangman.css';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

/**
 * The gallows from the neon mockup. The figure has 8 parts; words allow 5-8 wrong guesses,
 * so each miss shows its share and the last allowed miss always completes the figure.
 */
function Drawing({ mistakes, lives }: { mistakes: number; lives: number }) {
  const parts = [
    <circle key="head" cx="190" cy="93" r="23" />,
    <line key="body" x1="190" y1="116" x2="190" y2="195" />,
    <line key="arm1" x1="190" y1="140" x2="155" y2="175" />,
    <line key="arm2" x1="190" y1="140" x2="225" y2="175" />,
    <line key="leg1" x1="190" y1="195" x2="160" y2="245" />,
    <line key="leg2" x1="190" y1="195" x2="220" y2="245" />,
    <path key="eye1" d="M176 85 l8 8 m0 -8 l-8 8" />,
    <path key="eye2" d="M196 85 l8 8 m0 -8 l-8 8" />,
  ];
  const shown = lives ? Math.round((mistakes * parts.length) / lives) : 0;
  return (
    <div className="drawing-panel">
      <svg viewBox="0 0 250 320" id="hangmanDrawing" aria-label={`${mistakes} wrong guesses`}>
        <line x1="30" y1="295" x2="210" y2="295" className="gallows" />
        <line x1="75" y1="295" x2="75" y2="30" className="gallows" />
        <line x1="75" y1="30" x2="190" y2="30" className="gallows" />
        <line x1="75" y1="70" x2="115" y2="30" className="gallows" />
        <line x1="190" y1="30" x2="190" y2="70" className="rope" />
        {parts.map((part, i) => (
          <g key={i} className={`body-part ${i < shown ? 'visible' : ''}`}>
            {part}
          </g>
        ))}
      </svg>
    </div>
  );
}

/** The picker's form: type a word, see how many misses it allows. */
function PickWord({ them, onPick }: { them: string; onPick: (word: string) => void }) {
  const [word, setWord] = useState('');
  const clean = word.trim();
  const problem = clean ? hangmanWordProblem(clean) : null;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (clean && !problem) onPick(clean);
  };
  return (
    <form className="pick-word" onSubmit={submit}>
      <h2>PICK A WORD</h2>
      <p className="category">{them} will try to guess it. It has to be a real English word.</p>
      <input
        autoFocus
        value={word}
        maxLength={20}
        autoComplete="off"
        spellCheck={false}
        aria-label="Your secret word"
        placeholder="Secret word"
        onChange={(event) => setWord(event.target.value.replace(/[^A-Za-z]/g, ''))}
      />
      <p className={`hint ${problem ? 'bad' : ''}`}>
        {problem ??
          (clean
            ? `${clean.length} letters: ${them} gets ${hangmanLives(clean.length)} wrong guesses.`
            : 'Shorter words allow more wrong guesses (3-4 letters: 8, 9+ letters: 5).')}
      </p>
      <button type="submit" className="gold" disabled={!clean || !!problem}>
        Use this word
      </button>
    </form>
  );
}

function roundLine(view: HangmanView) {
  const { rounds } = view.options;
  return rounds === 1
    ? '1 round'
    : `Round ${view.round} of ${rounds} · first to ${Math.ceil(rounds / 2)}`;
}

/** Live Hangman: one player picks the word, the other guesses it. */
export default function HangmanBoard({ view, table, over, winner, send }: BoardProps<'hangman'>) {
  const you = table.you;
  const them: Seat = you === 0 ? 1 : 0;
  const name = (seat: Seat) => table.players[seat]?.user.username ?? `Player ${seat + 1}`;
  const picking = view.phase === 'picking';
  const reveal = view.phase === 'reveal' && !over;
  const imReady = view.ready[you];
  const iPick = view.picker === you;
  const canGuess = !over && !picking && !iPick && view.status === 'guessing';

  // You can type letters on your keyboard as well as clicking them.
  useEffect(() => {
    if (!canGuess) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA'].includes(target.tagName)) return;
      const letter = event.key.toUpperCase();
      if (/^[A-Z]$/.test(letter) && !view.guessed.includes(letter)) {
        send({ type: 'guess', letter });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canGuess, view.guessed, send]);

  const inWord = (letter: string) => view.word.includes(letter) || !!view.secret?.includes(letter);
  const hits = view.guessed.filter(inWord);
  const misses = view.guessed.filter((letter) => !inWord(letter));

  let status: string;
  if (over) {
    status =
      winner === you
        ? 'You won the match!'
        : winner === them
          ? `${name(them)} won the match`
          : 'Game over';
  } else if (reveal) {
    status = imReady
      ? `Waiting for ${name(them)} to press Next round...`
      : view.ready[them]
        ? `${name(them)} is ready.`
        : '';
  } else if (picking) {
    status = iPick ? 'Pick the word.' : `${name(them)} is picking a word...`;
  } else if (iPick) {
    status = `${name(them)} is guessing your word.`;
  } else {
    status = 'Click a letter or type it.';
  }

  const last = view.last;
  const lastLine =
    last &&
    (last.solved
      ? `Round ${last.round}: ${last.picker === you ? `${name(them)} guessed your word` : 'You guessed'} ${last.word}.`
      : `Round ${last.round}: ${last.picker === you ? `${name(them)} didn't guess your word` : "You didn't guess"} ${last.word}.`);

  return (
    <div className="hangman live">
      <div className="match-bar">
        <span className="round">{roundLine(view)}</span>
        <span className="score" aria-label="Rounds won">
          <span className="seat-you">You {view.score[you]}</span>
          {' – '}
          <span className="seat-them">
            {view.score[them]} {name(them)}
          </span>
        </span>
        <span className="picker">
          {over || reveal ? '' : iPick ? 'You pick the word' : `${name(them)} picks the word`}
        </span>
      </div>
      {lastLine && !reveal && !(over && view.options.rounds === 1) && (
        <p className="last-round">{lastLine}</p>
      )}

      <div className="game-area">
        <Drawing mistakes={view.mistakes} lives={view.lives} />

        <div className="word-panel">
          {picking && iPick && !over ? (
            <PickWord them={name(them)} onPick={(word) => send({ type: 'pick', word })} />
          ) : picking ? (
            <div className="waiting">
              <h2>WAITING</h2>
              <p className="category">{name(them)} is choosing a word for you to guess.</p>
            </div>
          ) : (
            <>
              {reveal ? (
                <>
                  <h2>ROUND {view.round} OVER</h2>
                  <p className={`round-result ${view.status}`}>
                    {view.status === 'solved'
                      ? iPick
                        ? `${name(them)} guessed your word`
                        : 'You got it!'
                      : iPick
                        ? `${name(them)} didn't get your word`
                        : `Out of guesses. ${name(them)}'s word was:`}
                  </p>
                </>
              ) : (
                <h2>{iPick ? 'YOUR WORD' : 'GUESS THE WORD'}</h2>
              )}
              <p className="category">
                {view.word.length} letters · {view.lives} wrong guesses allowed
              </p>
              <div id="wordDisplay">
                {view.word.map((letter, i) => {
                  // The picker (and everyone at the end) sees letters not found yet, faded.
                  const hidden = letter === null && view.secret ? view.secret[i] : '';
                  return (
                    <div
                      key={i}
                      className={`letter-box ${hidden ? (over || view.status === 'out' ? 'missed' : 'secret') : ''}`}
                    >
                      {letter ?? hidden}
                    </div>
                  );
                })}
              </div>
              <p className="attempts">
                Attempts Remaining: <span id="attempts">{view.lives - view.mistakes}</span>
              </p>

              {view.guessed.length > 0 && (
                <p className="tried">
                  <span className="hits">
                    Found: <b>{hits.join(' ') || '–'}</b>
                  </span>
                  <span className="misses">
                    Wrong: <b>{misses.join(' ') || '–'}</b>
                  </span>
                </p>
              )}

              <div id="keyboard">
                {LETTERS.map((letter) => {
                  const tried = view.guessed.includes(letter);
                  const right = tried && inWord(letter);
                  return (
                    <button
                      key={letter}
                      type="button"
                      className={`key ${tried ? (right ? 'correct' : 'wrong') : ''}`}
                      disabled={!canGuess || tried}
                      onClick={() => send({ type: 'guess', letter })}
                    >
                      {letter}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {reveal && (
            <button
              type="button"
              className="gold next-round"
              disabled={imReady}
              onClick={() => send({ type: 'next' })}
            >
              {imReady ? 'Ready' : 'Next round'}
            </button>
          )}

          <p id="status" className={over ? 'done' : ''}>
            {status}
          </p>
        </div>
      </div>
    </div>
  );
}
