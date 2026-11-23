import { useNavigate } from 'react-router-dom';
import './Hangman.css';

// Visual mockup only: the start of a round (sample word, nothing guessed). No game logic yet.
const SAMPLE = { word: 'CANADA', category: 'Countries' };
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

export default function Hangman() {
  const navigate = useNavigate();

  return (
    <div className="hangman">
      <h1>
        HANG<span>MAN</span>
      </h1>
      <p className="reward">Winner earns +2 series points</p>

      <div className="game-container">
        <div className="drawing">
          <svg viewBox="0 0 250 280">
            {/* Wooden stand */}
            <g stroke="#ad8050" strokeWidth="10" strokeLinecap="round">
              <line x1="20" y1="260" x2="180" y2="260" />
              <line x1="60" y1="260" x2="60" y2="20" />
              <line x1="60" y1="20" x2="180" y2="20" />
              <line x1="60" y1="70" x2="110" y2="20" />
            </g>

            <line x1="180" y1="20" x2="180" y2="60" stroke="#d7bc89" strokeWidth="4" />

            {/* Character: parts become visible with each wrong guess */}
            <g stroke="#efc078" strokeWidth="5" strokeLinecap="round" fill="none">
              <circle className="part" cx="180" cy="85" r="25" />
              <line className="part" x1="180" y1="110" x2="180" y2="180" />
              <line className="part" x1="180" y1="125" x2="145" y2="155" />
              <line className="part" x1="180" y1="125" x2="215" y2="155" />
              <line className="part" x1="180" y1="180" x2="145" y2="225" />
              <line className="part" x1="180" y1="180" x2="215" y2="225" />
            </g>
          </svg>
        </div>

        <div className="game">
          <h2>Guess the Word</h2>

          <p id="category">Category: {SAMPLE.category}</p>

          <h2 id="word">{'_ '.repeat(SAMPLE.word.length).trim()}</h2>

          <p>
            Attempts Remaining: <span id="attempts">6</span>
          </p>

          <div id="keyboard">
            {LETTERS.map((letter) => (
              <button key={letter} type="button" className="letter">
                {letter}
              </button>
            ))}
          </div>

          <h3 id="status">Choose a letter</h3>
        </div>
      </div>

      <div className="controls">
        <button type="button" id="reset">
          Play Again
        </button>
        <button type="button" id="leave" onClick={() => navigate('/games')}>
          Leave Game
        </button>
      </div>
    </div>
  );
}
