import { useNavigate } from 'react-router';
import './Hangman.css';

// Visual mockup only (neon design): the start of a round (sample word, nothing guessed).
// No game logic yet.
const SAMPLE = { word: 'LIVERPOOL', category: 'Football' };
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

export default function Hangman() {
  const navigate = useNavigate();

  return (
    <div className="hangman">
      <h1>
        HANG<span>MAN</span>
      </h1>
      <p className="reward">Winner earns +2 series points</p>

      <div className="game-area">
        <div className="drawing-panel">
          <svg viewBox="0 0 250 320" id="hangmanDrawing">
            <line x1="30" y1="295" x2="210" y2="295" className="gallows" />
            <line x1="75" y1="295" x2="75" y2="30" className="gallows" />
            <line x1="75" y1="30" x2="190" y2="30" className="gallows" />
            <line x1="75" y1="70" x2="115" y2="30" className="gallows" />
            <line x1="190" y1="30" x2="190" y2="70" className="rope" />

            {/* Body parts become visible with each wrong guess */}
            <circle cx="190" cy="93" r="23" className="body-part" />
            <line x1="190" y1="116" x2="190" y2="195" className="body-part" />
            <line x1="190" y1="140" x2="155" y2="175" className="body-part" />
            <line x1="190" y1="140" x2="225" y2="175" className="body-part" />
            <line x1="190" y1="195" x2="160" y2="245" className="body-part" />
            <line x1="190" y1="195" x2="220" y2="245" className="body-part" />
          </svg>
        </div>

        <div className="word-panel">
          <h2>GUESS THE WORD</h2>

          <p className="category">
            Category: <span id="category">{SAMPLE.category}</span>
          </p>

          <div id="wordDisplay">
            {Array.from(SAMPLE.word, (_, i) => (
              <div key={i} className="letter-box" />
            ))}
          </div>

          <p className="attempts">
            Attempts Remaining: <span id="attempts">6</span>
          </p>

          <div id="keyboard">
            {LETTERS.map((letter) => (
              <button key={letter} type="button" className="key">
                {letter}
              </button>
            ))}
          </div>

          <p id="status">Choose a letter</p>
        </div>
      </div>

      <div className="controls">
        <button type="button" id="newGame">
          ⟳ &nbsp; New Word
        </button>
        <button type="button" id="leave" onClick={() => navigate('/games')}>
          ↪ &nbsp; Leave Game
        </button>
      </div>
    </div>
  );
}
