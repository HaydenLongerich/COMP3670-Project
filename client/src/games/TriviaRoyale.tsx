import { useNavigate } from 'react-router-dom';
import './TriviaRoyale.css';

// Visual mockup only: the first question, before anyone answers. No game logic or timer yet.
const SAMPLE = {
  category: 'Geography',
  question: 'What is the capital of Canada?',
  answers: ['Toronto', 'Ottawa', 'Vancouver', 'Montreal'],
};

export default function TriviaRoyale() {
  const navigate = useNavigate();

  return (
    <div className="trivia">
      <h1>
        TRIVIA <span>ROYALE</span>
      </h1>
      <p className="reward">Winner earns +5 series points</p>

      <div className="game-container">
        <div className="player player-one">
          <div className="avatar">👤</div>
          <h2>Player 1</h2>
          <p>Score</p>
          <h2 id="score1">0</h2>
        </div>

        <div className="trivia-panel">
          <p id="progress">Question 1 of 10</p>

          <div className="timer">
            <h2 id="time">15</h2>
          </div>

          <div className="timer-track">
            <div id="timerBar"></div>
          </div>

          <h3 id="category">{SAMPLE.category}</h3>

          <h2 id="question">{SAMPLE.question}</h2>

          <div id="answers">
            {SAMPLE.answers.map((answer) => (
              <button key={answer} type="button" className="answer">
                {answer}
              </button>
            ))}
          </div>

          <h3 id="status"></h3>

          <button type="button" id="next" disabled>
            Next Question
          </button>
        </div>

        <div className="player player-two">
          <div className="avatar">👤</div>
          <h2>Player 2</h2>
          <p>Score</p>
          <h2 id="score2">0</h2>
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
