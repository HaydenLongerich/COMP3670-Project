let wordLists = {
    Football: [
        "LIVERPOOL",
        "ARSENAL",
        "CHELSEA",
        "STADIUM",
        "STRIKER",
        "DEFENDER",
        "GOALKEEPER",
        "MIDFIELDER",
        "FOOTBALL"
    ],
    Animals: [
        "ELEPHANT",
        "PENGUIN",
        "DOLPHIN",
        "TIGER",
        "GIRAFFE",
        "MONKEY"
    ],
    Technology: [
        "COMPUTER",
        "KEYBOARD",
        "MONITOR",
        "SOFTWARE",
        "INTERNET",
        "PROGRAM"
    ]
};

let currentWord = "";
let currentCategory = "";
let guessedLetters = [];
let mistakes = 0;
let maxMistakes = 6;
let gameOver = false;

let statusText = document.getElementById("status");

//Pick a word
function pickWord() {
    let categories = Object.keys(wordLists);

    currentCategory =
        categories[Math.floor(Math.random() * categories.length)];

    let words = wordLists[currentCategory];

    currentWord =
        words[Math.floor(Math.random() * words.length)];

    document.getElementById("category").textContent =
        currentCategory;
}

function drawWord() {
    let display = document.getElementById("wordDisplay");
    display.innerHTML = "";

    for (let letter of currentWord) {
        let box = document.createElement("div");
        box.className = "letter-box";

        if (guessedLetters.includes(letter) || gameOver) {
            box.textContent = letter;
        }

        display.appendChild(box);
    }
}

function drawKeyboard() {
    let keyboard = document.getElementById("keyboard");
    keyboard.innerHTML = "";

    let alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

    for (let letter of alphabet) {
        let button = document.createElement("button");
        button.className = "key";
        button.textContent = letter;

        if (guessedLetters.includes(letter)) {
            button.disabled = true;

            if (currentWord.includes(letter)) {
                button.classList.add("correct");
            } else {
                button.classList.add("wrong");
            }
        }

        if (gameOver) {
            button.disabled = true;
        }

        button.onclick = function() {
            guessLetter(letter);
        };

        keyboard.appendChild(button);
    }
}

function drawHangman() {
    let parts = document.querySelectorAll(".body-part");

    for (let i = 0; i < parts.length; i++) {
        if (i < mistakes) {
            parts[i].classList.add("visible");
        } else {
            parts[i].classList.remove("visible");
        }
    }

    document.getElementById("attempts").textContent =
        maxMistakes - mistakes;
}

function checkWin() {
    for (let letter of currentWord) {
        if (!guessedLetters.includes(letter)) {
            return false;
        }
    }

    return true;
}

//Handle a guess
function guessLetter(letter) {
    if (gameOver || guessedLetters.includes(letter)) {
        return;
    }

    guessedLetters.push(letter);

    if (currentWord.includes(letter)) {
        statusText.textContent = "Correct guess!";
        statusText.style.color = "#61ce88";
    } else {
        mistakes++;
        statusText.textContent = "Wrong guess!";
        statusText.style.color = "#ff8181";
    }

    if (checkWin()) {
        gameOver = true;
        statusText.textContent =
            "You Win! The word was " + currentWord;
        statusText.style.color = "#61ce88";
    } else if (mistakes >= maxMistakes) {
        gameOver = true;
        statusText.textContent =
            "Game Over! The word was " + currentWord;
        statusText.style.color = "#ff8181";
    }

    drawWord();
    drawKeyboard();
    drawHangman();
}

//start new game
function newGame() {
    pickWord();

    guessedLetters = [];
    mistakes = 0;
    gameOver = false;

    statusText.textContent = "Choose a letter";
    statusText.style.color = "#efc078";

    drawWord();
    drawKeyboard();
    drawHangman();
}

document.addEventListener("keydown", function(event) {
    let letter = event.key.toUpperCase();

    if (/^[A-Z]$/.test(letter)) {
        guessLetter(letter);
    }
});

document.getElementById("newGame").onclick = newGame;

document.getElementById("leave").onclick = function() {
    if (confirm("Do you want to leave the game?")) {
        window.location.href = "../MainMenu/index.html";
    }
};

newGame();
