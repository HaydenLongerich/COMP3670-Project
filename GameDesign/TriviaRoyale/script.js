
let questions = [
    {
        category: "TECHNOLOGY",
        question: "What does CPU stand for?",
        answers: [
            "Central Processing Unit",
            "Computer Power Unit",
            "Central Program Utility",
            "Control Processing User"
        ],
        correct: 0
    },
    {
        category: "SCIENCE",
        question: "Which planet is known as the Red Planet?",
        answers: ["Earth", "Mars", "Venus", "Jupiter"],
        correct: 1
    },
    {
        category: "GEOGRAPHY",
        question: "What is the capital of Canada?",
        answers: ["Toronto", "Vancouver", "Ottawa", "Montreal"],
        correct: 2
    },
    {
        category: "SPORTS",
        question: "How many players are on a soccer team on the field?",
        answers: ["9", "10", "11", "12"],
        correct: 2
    },
    {
        category: "HISTORY",
        question: "In which year did World War II end?",
        answers: ["1939", "1942", "1945", "1950"],
        correct: 2
    },
    {
        category: "SCIENCE",
        question: "What gas do plants absorb from the atmosphere?",
        answers: ["Oxygen", "Nitrogen", "Carbon Dioxide", "Hydrogen"],
        correct: 2
    },
    {
        category: "TECHNOLOGY",
        question: "What does HTML stand for?",
        answers: [
            "HyperText Markup Language",
            "High Transfer Machine Language",
            "Hyper Tool Main Link",
            "Home Text Markup List"
        ],
        correct: 0
    },
    {
        category: "SPORTS",
        question: "Which country won the 2022 FIFA World Cup?",
        answers: ["France", "Brazil", "Argentina", "Germany"],
        correct: 2
    },
    {
        category: "GEOGRAPHY",
        question: "Which ocean is the largest?",
        answers: ["Atlantic", "Indian", "Arctic", "Pacific"],
        correct: 3
    },
    {
        category: "GENERAL KNOWLEDGE",
        question: "How many days are in a leap year?",
        answers: ["364", "365", "366", "367"],
        correct: 2
    }
];

let currentQuestion = 0;
let playerScore = 0;
let computerScore = 0;

let timeLeft = 15;
let timerInterval;
let answered = false;
let gameOver = false;

let statusText = document.getElementById("status");

// Start a question
function showQuestion() {
    clearInterval(timerInterval);

    answered = false;
    timeLeft = 15;

    let question = questions[currentQuestion];

    document.getElementById("questionCount").textContent =
        "Question " + (currentQuestion + 1) + " of " + questions.length;

    document.getElementById("category").textContent =
        question.category;

    document.getElementById("questionText").textContent =
        question.question;

    document.getElementById("timer").textContent = timeLeft;

    document.getElementById("timerProgress").style.width = "100%";

    document.getElementById("nextButton").disabled = true;

    statusText.textContent = "Choose your answer";
    statusText.style.color = "#ffdd58";

    let answersDiv = document.getElementById("answers");
    answersDiv.innerHTML = "";

    for (let i = 0; i < question.answers.length; i++) {
        let button = document.createElement("button");
        button.className = "answer-button";

        button.textContent =
            String.fromCharCode(65 + i) + ". " + question.answers[i];

        button.onclick = function() {
            chooseAnswer(i);
        };

        answersDiv.appendChild(button);
    }

    startTimer();
}

// Start countdown
function startTimer() {
    timerInterval = setInterval(function() {
        timeLeft--;

        document.getElementById("timer").textContent = timeLeft;

        document.getElementById("timerProgress").style.width =
            (timeLeft / 15 * 100) + "%";

        if (timeLeft <= 0) {
            clearInterval(timerInterval);

            if (!answered) {
                chooseAnswer(-1);
            }
        }
    }, 1000);
}

// Select answer
function chooseAnswer(index) {
    if (answered || gameOver) {
        return;
    }

    answered = true;
    clearInterval(timerInterval);

    let question = questions[currentQuestion];
    let buttons = document.querySelectorAll(".answer-button");

    for (let i = 0; i < buttons.length; i++) {
        buttons[i].disabled = true;

        if (i == question.correct) {
            buttons[i].classList.add("correct");
        }

        if (i == index && index != question.correct) {
            buttons[i].classList.add("wrong");
        }
    }

    if (index == question.correct) {
        playerScore++;
        statusText.textContent = "Correct Answer!";
        statusText.style.color = "#61ce88";
    } else if (index == -1) {
        statusText.textContent = "Time's Up!";
        statusText.style.color = "#ff6262";
    } else {
        statusText.textContent = "Wrong Answer!";
        statusText.style.color = "#ff6262";
    }

    // Computer answers with 60% accuracy
    if (Math.random() < 0.6) {
        computerScore++;
    }

    document.getElementById("playerScore").textContent =
        playerScore;

    document.getElementById("computerScore").textContent =
        computerScore;

    document.getElementById("nextButton").disabled = false;

    if (currentQuestion == questions.length - 1) {
        document.getElementById("nextButton").textContent =
            "Show Results";
    } else {
        document.getElementById("nextButton").textContent =
            "Next Question";
    }
}

// Move to next question
function nextQuestion() {
    if (!answered) {
        return;
    }

    currentQuestion++;

    if (currentQuestion >= questions.length) {
        showResults();
    } else {
        showQuestion();
    }
}

// Final results
function showResults() {
    gameOver = true;
    clearInterval(timerInterval);

    document.getElementById("questionCount").textContent =
        "Quiz Completed";

    document.getElementById("category").textContent =
        "FINAL RESULTS";

    document.getElementById("timer").textContent = "✓";
    document.getElementById("timerProgress").style.width = "100%";

    let result = "";

    if (playerScore > computerScore) {
        result = "Player 1 Wins! +5 Series Points";
    } else if (computerScore > playerScore) {
        result = "Player 2 Wins!";
    } else {
        result = "It's a Tie!";
    }

    document.getElementById("questionText").textContent = result;

    document.getElementById("answers").innerHTML =
        "<p>Player 1: " + playerScore +
        " / 10 &nbsp;&nbsp; Player 2: " +
        computerScore + " / 10</p>";

    statusText.textContent = "Game Finished!";
    statusText.style.color = "#ffdd58";

    document.getElementById("nextButton").disabled = true;
}

// Restart quiz
function restartQuiz() {
    clearInterval(timerInterval);

    currentQuestion = 0;
    playerScore = 0;
    computerScore = 0;
    answered = false;
    gameOver = false;

    document.getElementById("playerScore").textContent = "0";
    document.getElementById("computerScore").textContent = "0";

    document.getElementById("nextButton").textContent =
        "Next Question";

    showQuestion();
}

// Buttons
document.getElementById("nextButton").onclick = nextQuestion;

document.getElementById("restartButton").onclick = restartQuiz;

document.getElementById("leaveButton").onclick = function() {
    if (confirm("Do you want to leave the game?")) {
        clearInterval(timerInterval);
        window.location.href = "../MainMenu/index.html";
    }
};

restartQuiz();
