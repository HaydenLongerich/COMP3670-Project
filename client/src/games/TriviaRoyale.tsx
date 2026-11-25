import { useNavigate } from 'react-router';
import './TriviaRoyale.css';

// Visual mockup only (neon design): the first question, before anyone answers.
// No game logic or timer yet.
const SAMPLE = {
  category: 'TECHNOLOGY',
  question: 'What does CPU stand for?',
  answers: [
    'Central Processing Unit',
    'Computer Power Unit',
    'Central Program Utility',
    'Control Processing User',
  ],
};

export default function TriviaRoyale() {
  const navigate = useNavigate();

  return (
    <div className="trivia">
      <h1>
        TRIVIA <span>ROYALE</span>
      </h1>
      <p className="reward">Winner earns +5 series points</p>

      <div className="game-area">
        <div className="player-card player-one">
          <div className="avatar">👤</div>
          <h2>Player 1</h2>
          <p>Score</p>
          <div className="score" id="playerScore">
            0
          </div>
        </div>

        <div className="quiz-panel">
          <p className="question-count" id="questionCount">
            Question 1 of 10
          </p>

          <div className="timer" id="timer">
            15
          </div>

          <div className="timer-bar">
            <div id="timerProgress"></div>
          </div>

          <p className="category" id="category">
            {SAMPLE.category}
          </p>

          <h2 id="questionText">{SAMPLE.question}</h2>

          <div id="answers">
            {SAMPLE.answers.map((answer) => (
              <button key={answer} type="button" className="answer-button">
                {answer}
              </button>
            ))}
          </div>

          <p id="status">Choose your answer</p>

          <button type="button" id="nextButton" disabled>
            Next Question
          </button>
        </div>

        <div className="player-card player-two">
          <div className="avatar">👤</div>
          <h2>Player 2</h2>
          <p>Score</p>
          <div className="score" id="computerScore">
            0
          </div>
        </div>
      </div>

      <div className="bottom-controls">
        <button type="button" id="restartButton">
          Restart Quiz
        </button>
        <button type="button" id="leaveButton" onClick={() => navigate('/games')}>
          Leave Game
        </button>
      </div>
    </div>
  );
}
